"""Explicit real PG tests; no DROP/TRUNCATE, no arbitrary/dev fixtures.

Only generated UUID/thread IDs are used. If AI_TEST_SETUP_DSN is supplied by
the parent test controller, cleanup deletes exactly those IDs, never a schema.
Runtime application configuration never sees that setup credential.
"""

import asyncio
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import pytest
from langgraph.checkpoint.base import empty_checkpoint
from psycopg import AsyncConnection
from psycopg.rows import dict_row

from researchdesk_ai.contracts import CancelRequest, Grant, PermitRequest, RunConfig, StartRequest
from researchdesk_ai.evaluate import load_fixtures, source_for
from researchdesk_ai.infrastructure.checkpoint import ExecutionRevoked, GuardedPostgresSaver, acquire_thread
from researchdesk_ai.infrastructure.config import Settings
from researchdesk_ai.infrastructure.runtime import RunError, RunManager

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.environ.get("AI_TEST_INTEGRATION") != "1", reason="explicit dedicated test PG not enabled"
    ),
]


def utc(seconds=0):
    return (
        datetime.fromtimestamp(time.time() + seconds, timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def request_for(thread=None, operation="answer", generation=1, fence=1, resume=None, fault="none"):
    corpus, _ = load_fixtures()
    source = source_for(corpus["documents"][0], 400)
    grant = Grant(
        taskId=str(uuid4()),
        runId=str(uuid4()),
        threadId=thread or "pg-test-" + str(uuid4()),
        generation=generation,
        fence=fence,
        cancelEpoch=0,
        inputHash="b" * 64,
        operation=operation,
        issuedAt=utc(),
        expiresAt=utc(15),
        deadlineAt=utc(1200),
        target="test",
        implementation="reference",
    )
    return StartRequest(
        grant=grant, sources=[source], question="检索设计", config=RunConfig(fault=fault), resume=resume
    )


def settings():
    selected = Settings.from_environment()
    assert selected.target == "test" and selected.implementation == "reference"
    return selected


async def cleanup(thread_ids=(), call_ids=()):
    dsn = os.environ.get("AI_TEST_SETUP_DSN")
    if not dsn:
        return  # Explicitly report retained generated IDs; do not borrow unknown admin credentials.
    conn = await AsyncConnection.connect(dsn, autocommit=True, row_factory=dict_row)
    try:
        row = await (
            await conn.execute("SELECT current_database() AS db,current_schema() AS schema")
        ).fetchone()
        assert row["db"] == "researchdesk_test" and row["schema"] == "ai_checkpoint_reference"
        for thread in thread_ids:
            assert thread.startswith(("pg-test-", "spike-"))
            for table in ("checkpoint_writes", "checkpoint_blobs", "checkpoints"):
                await conn.execute(f"DELETE FROM {table} WHERE thread_id=%s", (thread,))
        for call_id in call_ids:
            await conn.execute("DELETE FROM ai_call_consumptions WHERE call_id=%s", (call_id,))
    finally:
        await conn.close()


async def drive(manager, request, permit=True):
    await manager.start(request)
    run = manager.get(request.grant.runId)
    calls = []
    for _ in range(120):
        if run.status.stopped:
            return run, calls
        if run.status.pendingCall and permit:
            pending = run.status.pendingCall
            body = PermitRequest(
                grant=run.grant,
                callId=pending.callId,
                reservationId=str(uuid4()),
                inputHash=pending.inputHash,
                kind="generation",
                maxOutputTokens=1024,
            )
            await run.permit(body)
            calls.append(pending.callId)
        await asyncio.sleep(0.05)
    raise AssertionError("run did not reach bounded stopped state")


async def test_a0_real_process_persisted_interrupt_and_restart():
    settings()
    thread = "spike-" + str(uuid4())
    env = {**os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[1] / "src")}
    try:
        before = await asyncio.to_thread(
            subprocess.run,
            [sys.executable, "-m", "researchdesk_ai.spike", "--action", "before", "--thread", thread],
            env=env,
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert before.returncode == 0, "before process failed (see sanitized spike result)"
        assert json.loads(before.stdout) == {"action": "before", "value": 1, "interrupted": True}
        after = await asyncio.to_thread(
            subprocess.run,
            [sys.executable, "-m", "researchdesk_ai.spike", "--action", "after", "--thread", thread],
            env=env,
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert after.returncode == 0, "after process failed (see sanitized spike result)"
        assert json.loads(after.stdout) == {"action": "after", "value": 2, "interrupted": False}
    finally:
        await cleanup([thread])


async def test_real_reference_fake_and_consumed_permit():
    manager, request = RunManager(settings()), request_for()
    calls = []
    try:
        run, calls = await drive(manager, request)
        assert run.status.status == "succeeded" and run.status.result.operation == "answer"
        assert len(calls) == 1 and run.conn.closed
        assert (await manager.start(request)).status == "succeeded"
    finally:
        await manager.close()
        await cleanup([request.grant.threadId], calls)


async def test_real_same_thread_busy_no_second_model_call():
    first, second = RunManager(settings()), RunManager(settings())
    request = request_for()
    other = request.model_copy(deep=True)
    other.grant = other.grant.model_copy(update={"runId": str(uuid4()), "generation": 2, "fence": 2})
    try:
        await first.start(request)
        with pytest.raises(RunError) as caught:
            await second.start(other)
        assert caught.value.code == "EXECUTION_BUSY"
        assert len(second.runs) == 0
    finally:
        await first.close()
        await second.close()
        await cleanup([request.grant.threadId])


@pytest.mark.parametrize("write_kind", ["checkpoint", "partial-write"])
async def test_real_lock_connection_loss_before_actual_write(write_kind):
    chosen = settings()
    thread = "pg-test-" + str(uuid4())
    conn = await AsyncConnection.connect(chosen.checkpoint_dsn, autocommit=True, row_factory=dict_row)
    assert await acquire_thread(conn, thread)

    def guard():
        if conn.closed:
            raise ExecutionRevoked()

    saver = GuardedPostgresSaver(conn, guard)
    config = {"configurable": {"thread_id": thread, "checkpoint_ns": ""}}
    checkpoint = empty_checkpoint()
    if write_kind == "partial-write":
        config = await saver.aput(config, checkpoint, {"source": "input", "step": 0, "parents": {}}, {})

    async def before(query):
        await conn.close()

    saver.before_write = before
    table = "checkpoints" if write_kind == "checkpoint" else "checkpoint_writes"
    try:
        with pytest.raises(Exception):
            if write_kind == "checkpoint":
                await saver.aput(config, checkpoint, {"source": "input", "step": 0, "parents": {}}, {})
            else:
                await saver.aput_writes(config, [("output", {"bounded": "late"})], str(uuid4()))
        assert conn.closed
        # Use a fresh *new test execution*, never an old-run reconnect, to verify no stale insert.
        verifier = await AsyncConnection.connect(chosen.checkpoint_dsn, autocommit=True, row_factory=dict_row)
        try:
            row = await (
                await verifier.execute(f"SELECT count(*) AS n FROM {table} WHERE thread_id=%s", (thread,))
            ).fetchone()
            assert row["n"] == 0
            assert await acquire_thread(verifier, thread)
        finally:
            await verifier.close()
    finally:
        await conn.close()
        await cleanup([thread])


async def test_real_cancel_ack_after_stopped_and_lock_release():
    manager, request = RunManager(settings()), request_for(fault="slow")
    calls = []
    try:
        await manager.start(request)
        run = manager.get(request.grant.runId)
        for _ in range(40):
            if run.status.pendingCall:
                break
            await asyncio.sleep(0.05)
        pending = run.status.pendingCall
        assert pending is not None
        calls.append(pending.callId)
        await run.permit(
            PermitRequest(
                grant=run.grant,
                callId=pending.callId,
                reservationId=str(uuid4()),
                inputHash=pending.inputHash,
                kind="generation",
                maxOutputTokens=1024,
            )
        )
        result = await manager.cancel(
            request.grant.runId,
            CancelRequest(runId=request.grant.runId, generation=1, fence=1, cancelEpoch=1),
        )
        assert result.status == "cancelled" and result.stopped and run.conn.closed
        after = await AsyncConnection.connect(
            settings().checkpoint_dsn, autocommit=True, row_factory=dict_row
        )
        try:
            assert await acquire_thread(after, request.grant.threadId)
        finally:
            await after.close()
    finally:
        await manager.close()
        await cleanup([request.grant.threadId], calls)


@pytest.mark.parametrize("write_kind", ["checkpoint", "partial-write"])
async def test_real_revoked_grant_at_actual_saver_sql_boundary(write_kind):
    chosen, thread, revoked = settings(), "pg-test-" + str(uuid4()), False
    conn = await AsyncConnection.connect(chosen.checkpoint_dsn, autocommit=True, row_factory=dict_row)
    assert await acquire_thread(conn, thread)

    def guard():
        if revoked or conn.closed:
            raise ExecutionRevoked()

    saver = GuardedPostgresSaver(conn, guard)
    config = {"configurable": {"thread_id": thread, "checkpoint_ns": ""}}
    checkpoint = empty_checkpoint()
    if write_kind == "partial-write":
        config = await saver.aput(config, checkpoint, {"source": "input", "step": 0, "parents": {}}, {})

    async def before(query):
        nonlocal revoked
        revoked = True

    saver.before_write = before
    table = "checkpoints" if write_kind == "checkpoint" else "checkpoint_writes"
    try:
        with pytest.raises(ExecutionRevoked):
            if write_kind == "checkpoint":
                await saver.aput(config, checkpoint, {"source": "input", "step": 0, "parents": {}}, {})
            else:
                await saver.aput_writes(config, [("output", {"bounded": "late"})], str(uuid4()))
        assert not conn.closed  # Failure is grant fencing, not PostgreSQL disconnect rejection.
        row = await (
            await conn.execute(f"SELECT count(*) AS n FROM {table} WHERE thread_id=%s", (thread,))
        ).fetchone()
        assert row["n"] == 0
    finally:
        await conn.close()
        await cleanup([thread])


async def test_real_approval_resume_new_generation_without_repeat_model():
    from researchdesk_ai.contracts import Resume

    manager, request = RunManager(settings()), request_for(operation="archive_proposal")
    calls = []
    second = None
    try:
        run, calls = await drive(manager, request)
        assert run.status.status == "waiting_approval" and run.status.stopped
        await manager.close()
        second = RunManager(settings())
        resumed = request.model_copy(deep=True)
        resumed.grant = resumed.grant.model_copy(
            update={
                "runId": str(uuid4()),
                "generation": 2,
                "fence": 2,
                "issuedAt": utc(),
                "expiresAt": utc(15),
            }
        )
        resumed.resume = Resume(approvalId=str(uuid4()), decision="approve")
        restored, new_calls = await drive(second, resumed)
        assert restored.status.status == "succeeded"
        assert not new_calls
        assert restored.status.result.operation == "archive_proposal"
    finally:
        await manager.close()
        if second:
            await second.close()
        await cleanup([request.grant.threadId], calls)


@pytest.mark.parametrize("write_kind", ["checkpoint", "partial-write"])
async def test_real_cancel_during_langgraph_exit_cleanup_keeps_lock_until_drain(monkeypatch, write_kind):
    from langgraph.pregel._executor import AsyncBackgroundExecutor

    original_exit = AsyncBackgroundExecutor.__aexit__
    manager, request = RunManager(settings()), request_for()
    barrier_entered, release = asyncio.Event(), asyncio.Event()
    calls, cleanup_tasks = [], []
    installed = False

    async def instrumented_exit(executor, exc_type, exc_value, tb):
        nonlocal installed
        run = manager.runs.get(request.grant.runId)
        if run and run.status.phase == "return" and not installed:
            installed = True

            async def barrier(query):
                barrier_entered.set()
                await release.wait()

            run.saver.before_write = barrier

            async def late_checkpoint_write():
                config = {
                    "configurable": {
                        "thread_id": request.grant.threadId,
                        "checkpoint_ns": "",
                        "checkpoint_id": str(uuid4()),
                    }
                }
                try:
                    if write_kind == "checkpoint":
                        await run.saver.aput(
                            config, empty_checkpoint(), {"source": "update", "step": 999, "parents": {}}, {}
                        )
                    else:
                        await run.saver.aput_writes(config, [("output", {"late": True})], str(uuid4()))
                except ExecutionRevoked:
                    pass

            pending = asyncio.create_task(late_checkpoint_write())
            cleanup_tasks.append(pending)
            # Simulate the already-started cleanup SQL task, not fake model sleep.
            # Cancelling LangGraph's exit_task does not cancel this shielded writer.
            await asyncio.shield(pending)
        return await original_exit(executor, exc_type, exc_value, tb)

    monkeypatch.setattr(AsyncBackgroundExecutor, "__aexit__", instrumented_exit)
    try:
        await manager.start(request)
        run = manager.get(request.grant.runId)
        for _ in range(100):
            if barrier_entered.is_set():
                break
            if run.status.pendingCall:
                pending = run.status.pendingCall
                calls.append(pending.callId)
                await run.permit(
                    PermitRequest(
                        grant=run.grant,
                        callId=pending.callId,
                        reservationId=str(uuid4()),
                        inputHash=pending.inputHash,
                        kind="generation",
                        maxOutputTokens=1024,
                    )
                )
            await asyncio.sleep(0.03)
        assert barrier_entered.is_set() and run.saver.inflight
        cancellation = asyncio.create_task(
            manager.cancel(
                request.grant.runId,
                CancelRequest(runId=request.grant.runId, generation=1, fence=1, cancelEpoch=1),
            )
        )
        await asyncio.sleep(0.15)
        assert not cancellation.done()
        assert not run.conn.closed and not run.status.stopped
        probe = await AsyncConnection.connect(
            settings().checkpoint_dsn, autocommit=True, row_factory=dict_row
        )
        try:
            assert not await acquire_thread(probe, request.grant.threadId)
        finally:
            await probe.close()
        release.set()
        result = await cancellation
        assert result.status == "cancelled" and result.stopped and run.conn.closed
        assert not run.saver.inflight and all(task.done() for task in cleanup_tasks)
        assert run.cleanup_args_awaited >= 1  # Actual fixed LangGraph exit_task propagation path.
    finally:
        release.set()
        await asyncio.gather(*cleanup_tasks, return_exceptions=True)
        await manager.close()
        await cleanup([request.grant.threadId], calls)
