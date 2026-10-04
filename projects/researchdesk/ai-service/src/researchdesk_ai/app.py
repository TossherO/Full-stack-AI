"""Loopback-only internal service. Import has no environment or startup side effects."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from researchdesk_ai.contracts import CancelRequest, LeaseRequest, PermitRequest, RunStatus, StartRequest
from researchdesk_ai.infrastructure.auth import AuthenticationError, RequestAuthenticator
from researchdesk_ai.infrastructure.config import Settings
from researchdesk_ai.infrastructure.runtime import RunError, RunManager


def error_response(code, status=400):
    return JSONResponse(
        {"error": {"code": code, "message": "内部请求未通过安全或结构校验。", "requestId": "internal"}},
        status_code=status,
    )


def create_app(settings: Settings | None = None):
    @asynccontextmanager
    async def lifespan(app):
        selected = settings or Settings.from_environment()
        app.state.settings = selected
        app.state.auth = RequestAuthenticator(selected.target, selected.implementation, selected.secret)
        app.state.manager = RunManager(selected)
        try:
            yield
        finally:
            await app.state.manager.close()

    app = FastAPI(
        title="ResearchDesk AI internal fake service",
        version="1.0.0",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.middleware("http")
    async def secure_internal(request: Request, call_next):
        if request.url.path == "/health" and request.method == "GET":
            return await call_next(request)
        if not request.url.path.startswith("/internal/v1/"):
            return error_response("NOT_FOUND", 404)
        if request.url.query:
            return error_response("INVALID_REQUEST")
        if request.headers.get("content-length"):
            try:
                if int(request.headers["content-length"]) > 524288:
                    return error_response("PAYLOAD_TOO_LARGE", 413)
            except ValueError:
                return error_response("INVALID_REQUEST")
        chunks, size = [], 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > 524288:
                return error_response("PAYLOAD_TOO_LARGE", 413)
            chunks.append(chunk)
        body = b"".join(chunks)
        request._body = body
        try:
            request.app.state.auth.check(request.headers, request.method, request.url.path, body)
        except AuthenticationError:
            return error_response("INTERNAL_AUTH_REQUIRED", 401)
        return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, error):
        return error_response("INVALID_REQUEST", 422)

    @app.exception_handler(RunError)
    async def run_error(request, error):
        return error_response(error.code, error.status)

    @app.exception_handler(Exception)
    async def unknown_error(request, error):
        return error_response("INTERNAL_UNAVAILABLE", 503)

    @app.get("/health")
    async def health(request: Request):
        s = request.app.state.settings
        return {
            "project": "fullstack-ai/researchdesk/ai/v1",
            "target": s.target,
            "implementation": s.implementation,
            "model": "fake-v1",
            "realEnabled": False,
        }

    @app.post("/internal/v1/runs/start", response_model=RunStatus)
    async def start(body: StartRequest, request: Request):
        return await request.app.state.manager.start(body)

    @app.get("/internal/v1/runs/{run_id}", response_model=RunStatus)
    async def status(run_id: str, request: Request):
        return request.app.state.manager.get(run_id).status

    @app.post("/internal/v1/runs/{run_id}/lease", response_model=RunStatus)
    async def lease(run_id: str, body: LeaseRequest, request: Request):
        if body.grant.runId != run_id:
            raise RunError("STALE_GRANT")
        runtime = request.app.state.manager.get(run_id)
        if not runtime.same_binding(body.grant):
            raise RunError("STALE_GRANT")
        if runtime.status.stopped or runtime.closed:
            # The graph may be complete while its checkpoint cleanup still holds the lock.
            # Report progress, never revive execution or fail a valid finished run during renewal.
            return runtime.status
        return runtime.renew(body.grant)

    @app.post("/internal/v1/runs/{run_id}/cancel", response_model=RunStatus)
    async def cancel(run_id: str, body: CancelRequest, request: Request):
        return await request.app.state.manager.cancel(run_id, body)

    @app.post("/internal/v1/runs/{run_id}/calls/{call_id}/permit", response_model=RunStatus)
    async def permit(run_id: str, call_id: str, body: PermitRequest, request: Request):
        if body.grant.runId != run_id or body.callId != call_id:
            raise RunError("INVALID_CALL_PERMIT")
        return await request.app.state.manager.get(run_id).permit(body)

    return app
