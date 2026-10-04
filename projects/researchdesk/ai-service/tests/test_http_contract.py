import time
from uuid import uuid4

import httpx

from researchdesk_ai.app import create_app
from researchdesk_ai.infrastructure.auth import signature
from researchdesk_ai.infrastructure.config import Settings


def signed(method, path, body=b"", *, target="test", mode="reference"):
    stamp, nonce = str(int(time.time() * 1000)), str(uuid4())
    return {
        "x-ai-target": target,
        "x-ai-implementation": mode,
        "x-ai-timestamp": stamp,
        "x-ai-nonce": nonce,
        "x-ai-signature": signature("a" * 64, stamp, nonce, method, path, body),
        "content-type": "application/json",
    }


async def test_health_missing_auth_bad_dto_and_body_limit():
    app = create_app(Settings("test", "reference", "a" * 64, "not-used"))
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            health = await client.get("/health")
            assert health.status_code == 200 and health.json()["realEnabled"] is False
            unauthorized = await client.post("/internal/v1/runs/start", json={})
            assert unauthorized.status_code == 401
            path, body = "/internal/v1/runs/start", b'{"unknown":"no-secret-echo"}'
            malformed = await client.post(path, content=body, headers=signed("POST", path, body))
            assert malformed.status_code == 422
            assert "no-secret-echo" not in malformed.text
            oversize = await client.post(
                path, content=b"x" * 524289, headers=signed("POST", path, b"x" * 524289)
            )
            assert oversize.status_code == 413


async def test_wrong_mode_replay_and_not_found_do_not_leak():
    app = create_app(Settings("test", "reference", "a" * 64, "not-used"))
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            path = "/internal/v1/runs/" + str(uuid4())
            wrong = await client.get(path, headers=signed("GET", path, mode="learner"))
            assert wrong.status_code == 401
            headers = signed("GET", path)
            missing = await client.get(path, headers=headers)
            assert missing.status_code == 404
            replay = await client.get(path, headers=headers)
            assert replay.status_code == 401
