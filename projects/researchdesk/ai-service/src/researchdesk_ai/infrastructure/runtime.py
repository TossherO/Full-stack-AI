import asyncio
import hashlib
import json
import logging
import time
from datetime import datetime
from uuid import uuid4

from langgraph.types import Command
from psycopg import AsyncConnection
from psycopg.rows import dict_row

from researchdesk_ai.adapters.fake import FakeModel, FakeModelError
from researchdesk_ai.contracts import (
    Grant,
    PendingCall,
    PermitRequest,
    RunStatus,
    SafeError,
    StartRequest,
    Usage,
)
from researchdesk_ai.infrastructure.checkpoint import (
    ExecutionRevoked,
    GuardedPostgresSaver,
    acquire_thread,
    release_thread,
)
from researchdesk_ai.infrastructure.config import Settings
from researchdesk_ai.infrastructure.trace import record_trace


def timestamp(value: str) -> float:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def canonical_hash(value) -> str:
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
    ).hexdigest()


class RunError(Exception):
    def __init__(self, code: str, status: int = 409):
        self.code, self.status = code, status


class Runtime:
    def __init__(self, settings: Settings, request: StartRequest, conn):
        self.settings, self.request, self.conn = settings, request, conn
        self.grant = request.grant
        self.stopped_event = asyncio.Event()
        self.started_event = asyncio.Event()
        self.cancel_event = asyncio.Event()
        self.permit_event = asyncio.Event()
        self.cancelled = False
        self.closed = False
        self.started_monotonic = time.monotonic()
        self.run_task = None
        self.trace_failed = False
        self.cleanup_args_awaited = 0
        self.saver = GuardedPostgresSaver(conn, self.check)
        self.status = RunStatus(
            runId=self.grant.runId,
            status="running",
            phase="retrieve",
            revision=1,
            pendingCall=None,
            result=None,
            error=None,
            usage=None,
            stopped=False,
        )
        if settings.implementation == "reference":
            from researchdesk_ai.reference.graph import build_graph
            from researchdesk_ai.reference.retrieval import retrieve
            from researchdesk_ai.reference.validation import validate_output
        else:
            from researchdesk_ai.learner.core import build_graph, retrieve, validate_output
        self.build_graph, self.retrieve, self.validate_output = build_graph, retrieve, validate_output

    def check(self):
        if self.cancelled or self.closed or self.conn.closed:
            raise ExecutionRevoked()
        now = time.time()
        if now >= timestamp(self.grant.expiresAt) or now >= timestamp(self.grant.deadlineAt):
            raise ExecutionRevoked()
        if time.monotonic() - self.started_monotonic >= 120:
            raise ExecutionRevoked()

    def update(self, **values):
        self.status = RunStatus.model_validate(
            {**self.status.model_dump(), **values, "revision": self.status.revision + 1}
        )
        trace = {
            "taskId": self.grant.taskId,
            "runId": self.grant.runId,
            "traceId": self.grant.runId,
            "target": self.settings.target,
            "implementation": self.settings.implementation,
            "generation": self.grant.generation,
            "model": "fake-v1",
            "embedding": "mock-v1",
            "configHash": canonical_hash(self.request.config.model_dump()),
            "phase": self.status.phase,
            "status": self.status.status,
            "revision": self.status.revision,
            "elapsedMs": round((time.monotonic() - self.started_monotonic) * 1000, 3),
            "errorCode": self.status.error.code if self.status.error else None,
            "usage": self.status.usage.model_dump() if self.status.usage else None,
            "usageKind": "fake-character-pseudo-units",
            "supplierCostMicros": 0,
            "stopped": self.status.stopped,
        }
        if not self.trace_failed:
            try:
                record_trace(self.settings.trace_file, trace)
            except (OSError, ValueError):
                self.trace_failed = True
                logging.getLogger(__name__).warning("TRACE_UNAVAILABLE: local private trace not writable")

    async def set_phase(self, phase):
        self.check()
        self.update(phase=phase)
        await asyncio.sleep(self.settings.phase_delay_seconds)
        self.check()

    def same_binding(self, grant: Grant):
        keys = (
            "taskId",
            "runId",
            "threadId",
            "generation",
            "fence",
            "cancelEpoch",
            "inputHash",
            "operation",
            "target",
            "implementation",
            "deadlineAt",
        )
        return all(getattr(grant, key) == getattr(self.grant, key) for key in keys)

    def renew(self, grant: Grant):
        self.check()
        validate_grant(grant, self.settings)
        if not self.same_binding(grant) or timestamp(grant.expiresAt) < timestamp(self.grant.expiresAt):
            raise RunError("STALE_GRANT")
        self.grant = grant
        return self.status

    async def permit(self, permit: PermitRequest):
        self.check()
        validate_grant(permit.grant, self.settings)
        pending = self.status.pendingCall
        if (
            not self.same_binding(permit.grant)
            or pending is None
            or permit.callId != pending.callId
            or permit.inputHash != pending.inputHash
            or permit.kind != pending.kind
            or permit.maxOutputTokens != pending.maxOutputTokens
        ):
            raise RunError("INVALID_CALL_PERMIT")
        async with self.saver._cursor() as cursor:
            await cursor.execute(
                "INSERT INTO ai_call_consumptions "
                "(call_id,reservation_id,run_id,task_id,input_hash) VALUES (%s,%s,%s,%s,%s) "
                "ON CONFLICT DO NOTHING RETURNING call_id",
                (permit.callId, permit.reservationId, self.grant.runId, self.grant.taskId, permit.inputHash),
            )
            consumed = await cursor.fetchone()
            if consumed is None:
                await cursor.execute(
                    "SELECT reservation_id,run_id,task_id,input_hash "
                    "FROM ai_call_consumptions WHERE call_id=%s",
                    (permit.callId,),
                )
                prior = await cursor.fetchone()
                if (
                    prior is None
                    or str(prior["reservation_id"]) != permit.reservationId
                    or str(prior["run_id"]) != self.grant.runId
                    or str(prior["task_id"]) != self.grant.taskId
                    or prior["input_hash"] != permit.inputHash
                ):
                    raise RunError("CALL_PERMIT_CONFLICT")
        if consumed is None:
            # Never reissue an external call after a consumed permit, even after a lost response.
            if self.permit_event.is_set():
                return self.status
            raise RunError("CALL_PERMIT_ALREADY_CONSUMED")
        self.permit_event.set()
        return self.status

    async def generate(self, retrieved):
        payload = {
            "operation": self.grant.operation,
            "retrieved": retrieved,
            "model": self.request.config.model,
            "fault": self.request.config.fault,
        }
        call_id = str(uuid4())
        self.permit_event.clear()
        self.update(
            status="waiting_call", pendingCall=PendingCall(callId=call_id, inputHash=canonical_hash(payload))
        )
        while not self.permit_event.is_set():
            self.check()
            try:
                await asyncio.wait_for(self.permit_event.wait(), timeout=0.2)
            except TimeoutError:
                pass
        self.check()
        self.update(status="running", pendingCall=None)
        # Only fake is installed. Even if a key exists in another process, no real adapter is available.
        raw = await asyncio.wait_for(
            FakeModel().generate(
                self.grant.operation,
                retrieved,
                [s.model_dump() for s in self.request.sources],
                self.request.config.fault,
            ),
            timeout=30,
        )
        self.check()
        self.update(
            usage=Usage(inputTokens=len(json.dumps(payload, ensure_ascii=False)), outputTokens=len(raw))
        )
        # fake usage is deterministic pseudo-units, explicitly not provider tokenizer tokens.
        return raw

    async def watchdog(self):
        while not self.stopped_event.is_set():
            await asyncio.sleep(0.1)
            try:
                self.check()
            except ExecutionRevoked:
                if (
                    self.run_task
                    and not self.run_task.done()
                    and not self.closed
                    and not self.run_task.cancelling()
                ):
                    self.run_task.cancel()
                return

    async def run(self):
        self.started_event.set()
        watcher = asyncio.create_task(self.watchdog())
        try:
            graph = self.build_graph(self, self.saver)
            config = {
                "configurable": {"thread_id": self.grant.threadId, "checkpoint_ns": ""},
                "recursion_limit": 16,
            }
            snapshot = await graph.aget_state(config)
            if snapshot.values and snapshot.values.get("inputHash") != self.grant.inputHash:
                raise RunError("CHECKPOINT_INPUT_CONFLICT")
            if snapshot.tasks and any(t.interrupts for t in snapshot.tasks):
                if self.request.resume is None:
                    self.update(status="waiting_approval", phase="approval", result=snapshot.values["output"])
                    return
                argument = Command(resume=self.request.resume.model_dump())
            elif snapshot.values:
                if self.request.resume is not None:
                    raise RunError("APPROVAL_NOT_WAITING")
                if not snapshot.next:
                    self.update(status="succeeded", phase="return", result=snapshot.values["output"])
                    return
                argument = None
            else:
                if self.request.resume is not None:
                    raise RunError("CHECKPOINT_NOT_FOUND")
                argument = {"inputHash": self.grant.inputHash}
            result = await graph.ainvoke(argument, config=config, durability="sync")
            self.check()
            if result.get("__interrupt__"):
                self.update(status="waiting_approval", phase="approval", result=result["output"])
            else:
                self.update(status="succeeded", phase="return", result=result["output"])
        except asyncio.CancelledError as cancelled:
            self.closed = True
            self.saver.start_closing()
            # Fixed LangGraph 1.2.12 propagates async-stack cleanup tasks in CancelledError.args.
            # Await these before reusing/closing the lock connection; plain catching would detach cleanup.
            cleanup = [item for item in cancelled.args if isinstance(item, asyncio.Future)]
            self.cleanup_args_awaited = len(cleanup)
            if cleanup:
                pending_cleanup = asyncio.gather(*cleanup, return_exceptions=True)
                try:
                    await asyncio.wait_for(asyncio.shield(pending_cleanup), timeout=3)
                except TimeoutError:
                    # No positive ACK while cleanup is unresolved. SQL itself has a bounded statement timeout.
                    self.update(
                        status="failed",
                        pendingCall=None,
                        error=SafeError(
                            code="CHECKPOINT_DRAIN_WAITING", message="持久状态仍在清退，暂不能确认停止。"
                        ),
                    )
                    await asyncio.wait_for(
                        asyncio.shield(pending_cleanup),
                        timeout=max(0.1, 120 - (time.monotonic() - self.started_monotonic)),
                    )
            self.update(
                status="cancelled" if self.cancelled else "failed",
                pendingCall=None,
                error=None
                if self.cancelled
                else SafeError(code="EXECUTION_LEASE_EXPIRED", message="执行资格或时限已失效。"),
            )
        except ExecutionRevoked:
            self.update(
                status="cancelled" if self.cancelled else "failed",
                pendingCall=None,
                error=None
                if self.cancelled
                else SafeError(code="EXECUTION_REVOKED", message="执行资格已失效。"),
            )
        except NotImplementedError:
            self.update(
                status="failed",
                pendingCall=None,
                error=SafeError(code="LEARNER_TODO", message="请先实现对应学员练习，或显式启动 reference。"),
            )
        except (FakeModelError, RunError) as error:
            self.update(
                status="failed",
                pendingCall=None,
                error=SafeError(code=error.code, message="执行失败；请查看脱敏故障类别。"),
            )
        except Exception:
            # Never return input, raw model output, SQL, credential, or stack trace.
            self.update(
                status="failed",
                pendingCall=None,
                error=SafeError(code="INVALID_MODEL_OUTPUT", message="模型结构、引用或执行状态校验未通过。"),
            )
        finally:
            self.closed = True
            self.saver.start_closing()
            watcher.cancel()
            await asyncio.gather(watcher, return_exceptions=True)
            try:
                await self.saver.drain(timeout=3)
            except TimeoutError:
                # Keep the advisory lock until actual cleanup, not merely until a local timer elapsed.
                await self.saver.drain(timeout=max(1, 120 - (time.monotonic() - self.started_monotonic)))
            # Any saver write has finished before graph.ainvoke returns (durability sync).
            # Taking the same lock also waits for any in-flight permit/other saver write.
            async with self.saver.lock:
                try:
                    await release_thread(self.conn, self.grant.threadId)
                except Exception:
                    # A lost lock connection is not replaced. Closing it releases any surviving session lock.
                    pass
                finally:
                    await self.conn.close()
            self.update(stopped=True)
            self.stopped_event.set()


def validate_grant(grant: Grant, settings: Settings):
    now = time.time()
    if (
        grant.target != settings.target
        or grant.implementation != settings.implementation
        or timestamp(grant.issuedAt) > now + 5
        or timestamp(grant.issuedAt) < now - 30
        or timestamp(grant.expiresAt) <= now
        or timestamp(grant.expiresAt) > timestamp(grant.issuedAt) + 16
        or timestamp(grant.deadlineAt) <= now
    ):
        raise RunError("INVALID_EXECUTION_GRANT", 401)


class RunManager:
    def __init__(self, settings):
        self.settings = settings
        self.runs: dict[str, Runtime] = {}
        self.lock = asyncio.Lock()
        self.closing = False

    async def start(self, request: StartRequest):
        validate_grant(request.grant, self.settings)
        async with self.lock:
            existing = self.runs.get(request.grant.runId)
            if existing:
                expected = {
                    "sources": [s.model_dump() for s in existing.request.sources],
                    "question": existing.request.question,
                    "config": existing.request.config.model_dump(),
                    "resume": existing.request.resume.model_dump() if existing.request.resume else None,
                }
                incoming = {
                    "sources": [s.model_dump() for s in request.sources],
                    "question": request.question,
                    "config": request.config.model_dump(),
                    "resume": request.resume.model_dump() if request.resume else None,
                }
                if not existing.same_binding(request.grant) or canonical_hash(expected) != canonical_hash(
                    incoming
                ):
                    raise RunError("RUN_INPUT_CONFLICT")
                return existing.status
            if (
                self.closing
                or sum(not r.status.stopped for r in self.runs.values()) >= self.settings.concurrency
            ):
                raise RunError("EXECUTION_BUSY", 503)
            # Bound memory independently of active execution count; discard only oldest stopped handles.
            if len(self.runs) >= 128:
                oldest = next((key for key, run in self.runs.items() if run.status.stopped), None)
                if oldest is None:
                    raise RunError("EXECUTION_BUSY", 503)
                del self.runs[oldest]
            conn = await AsyncConnection.connect(
                self.settings.checkpoint_dsn,
                autocommit=True,
                prepare_threshold=0,
                row_factory=dict_row,
                connect_timeout=3,
            )
            try:
                identity = await (
                    await conn.execute(
                        "SELECT current_user AS role, current_schema() AS schema, "
                        "current_database() AS database"
                    )
                ).fetchone()
                await conn.execute("SET statement_timeout = 2500")
                await conn.execute("SET lock_timeout = 1500")
                await conn.execute("SET idle_in_transaction_session_timeout = 5000")
                if (
                    identity["role"]
                    != f"researchdesk_{self.settings.target}_ai_{self.settings.implementation}"
                    or identity["schema"] != f"ai_checkpoint_{self.settings.implementation}"
                    or identity["database"] != f"researchdesk_{self.settings.target}"
                ):
                    raise RunError("CHECKPOINT_IDENTITY_MISMATCH", 503)
                if not await acquire_thread(conn, request.grant.threadId):
                    raise RunError("EXECUTION_BUSY", 409)
                runtime = Runtime(self.settings, request, conn)
            except BaseException:
                await conn.close()
                raise
            self.runs[request.grant.runId] = runtime
            runtime.run_task = asyncio.create_task(runtime.run())
            await runtime.started_event.wait()
            return runtime.status

    def get(self, run_id):
        runtime = self.runs.get(run_id)
        if runtime is None:
            raise RunError("RUN_NOT_FOUND", 404)
        return runtime

    async def cancel(self, run_id, request):
        runtime = self.get(run_id)
        if (
            request.runId != run_id
            or request.generation != runtime.grant.generation
            or request.fence != runtime.grant.fence
            or request.cancelEpoch < runtime.grant.cancelEpoch
        ):
            raise RunError("STALE_CANCEL")
        if runtime.status.stopped:
            # Python completion is not business commit. Node may have won the cancel/complete race.
            runtime.cancelled = True
            runtime.update(status="cancelled", result=None, pendingCall=None, error=None)
            return runtime.status
        if not runtime.cancelled:
            runtime.cancelled = True
            runtime.cancel_event.set()
            if not runtime.closed:
                runtime.run_task.cancel()
        # ACK must follow actual run/write cleanup and lock release, not just task.cancel().
        await asyncio.wait_for(runtime.stopped_event.wait(), timeout=4)
        if runtime.status.status != "cancelled":
            runtime.update(status="cancelled", result=None, pendingCall=None, error=None)
        return runtime.status

    async def close(self):
        self.closing = True
        active = [run for run in self.runs.values() if not run.status.stopped]
        for run in active:
            run.cancelled = True
            if run.run_task and not run.closed and not run.run_task.cancelling():
                run.run_task.cancel()
        await asyncio.gather(*(run.run_task for run in active if run.run_task), return_exceptions=True)
