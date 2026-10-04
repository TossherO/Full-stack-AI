import hashlib
import hmac
import time
from uuid import UUID


class AuthenticationError(Exception):
    pass


def signature(secret: str, timestamp: str, nonce: str, method: str, path: str, body: bytes) -> str:
    canonical = "\n".join([timestamp, nonce, method.upper(), path, hashlib.sha256(body).hexdigest()])
    return hmac.new(secret.encode(), canonical.encode(), hashlib.sha256).hexdigest()


class RequestAuthenticator:
    """Per-process replay cache: credential holders must sign a fresh HTTP retry."""

    def __init__(self, target: str, mode: str, secret: str):
        self.target, self.mode, self.secret = target, mode, secret
        self.seen: dict[str, int] = {}

    def check(self, headers, method: str, path: str, body: bytes, now_ms: int | None = None):
        now = now_ms if now_ms is not None else int(time.time() * 1000)
        timestamp, nonce = headers.get("x-ai-timestamp", ""), headers.get("x-ai-nonce", "")
        try:
            sent = int(timestamp)
            if str(UUID(nonce)) != nonce:
                raise ValueError()
        except (ValueError, TypeError, OverflowError) as error:
            raise AuthenticationError() from error
        if headers.get("x-ai-target") != self.target or headers.get("x-ai-implementation") != self.mode:
            raise AuthenticationError()
        if abs(now - sent) > 30000:
            raise AuthenticationError()
        expected = signature(self.secret, timestamp, nonce, method, path, body)
        if not hmac.compare_digest(expected, headers.get("x-ai-signature", "")):
            raise AuthenticationError()
        self.seen = {key: expiry for key, expiry in self.seen.items() if expiry > now}
        if nonce in self.seen or len(self.seen) >= 2048:
            raise AuthenticationError()
        self.seen[nonce] = now + 60000
