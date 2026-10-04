import time
from uuid import uuid4

import pytest

from researchdesk_ai.infrastructure.auth import AuthenticationError, RequestAuthenticator, signature
from researchdesk_ai.infrastructure.checkpoint import ExecutionRevoked, GuardedCursor


def test_signature_body_target_and_replay():
    secret = "a" * 64
    auth = RequestAuthenticator("test", "reference", secret)
    nonce = str(uuid4())
    stamp = str(int(time.time() * 1000))
    body = b'{"allowed":true}'
    headers = {
        "x-ai-timestamp": stamp,
        "x-ai-nonce": nonce,
        "x-ai-target": "test",
        "x-ai-implementation": "reference",
        "x-ai-signature": signature(secret, stamp, nonce, "POST", "/internal/v1/runs/start", body),
    }
    auth.check(headers, "POST", "/internal/v1/runs/start", body)
    with pytest.raises(AuthenticationError):
        auth.check(headers, "POST", "/internal/v1/runs/start", body)
    with pytest.raises(AuthenticationError):
        RequestAuthenticator("test", "reference", secret).check(
            headers, "POST", "/internal/v1/runs/start", b"{}"
        )
    with pytest.raises(AuthenticationError):
        RequestAuthenticator("dev", "reference", secret).check(
            headers, "POST", "/internal/v1/runs/start", body
        )


def test_expired_request_signature():
    secret, nonce = "a" * 64, str(uuid4())
    stamp = str(int(time.time() * 1000) - 31000)
    headers = {
        "x-ai-timestamp": stamp,
        "x-ai-nonce": nonce,
        "x-ai-target": "test",
        "x-ai-implementation": "reference",
        "x-ai-signature": signature(secret, stamp, nonce, "GET", "/x", b""),
    }
    with pytest.raises(AuthenticationError):
        RequestAuthenticator("test", "reference", secret).check(headers, "GET", "/x", b"")


@pytest.mark.parametrize("kind", ["checkpoint", "partial-write"])
async def test_actual_sql_boundary_revocation(kind):
    writes, stopped = [], False

    class Cursor:
        async def execute(self, query, params, **kwargs):
            writes.append((query, params))

    def check():
        if stopped:
            raise ExecutionRevoked()

    async def barrier(query):
        nonlocal stopped
        stopped = True

    cursor = GuardedCursor(Cursor(), check, barrier)
    query = (
        "INSERT INTO checkpoints VALUES (%s)"
        if kind == "checkpoint"
        else "INSERT INTO checkpoint_writes VALUES (%s)"
    )
    with pytest.raises(ExecutionRevoked):
        await cursor.execute(query, (1,))
    assert not writes


async def test_each_executemany_row_guarded():
    writes = []

    class Cursor:
        async def execute(self, query, params, **kwargs):
            writes.append(params)

    def check():
        if len(writes) == 1:
            raise ExecutionRevoked()

    cursor = GuardedCursor(Cursor(), check)
    with pytest.raises(ExecutionRevoked):
        await cursor.executemany("INSERT INTO checkpoint_writes VALUES (%s)", [(1,), (2,)])
    assert writes == [(1,)]
