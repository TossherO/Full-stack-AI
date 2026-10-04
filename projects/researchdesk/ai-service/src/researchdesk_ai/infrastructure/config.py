import os
import stat
from dataclasses import dataclass, field

from researchdesk_ai.infrastructure.roots import workspace_root


@dataclass(frozen=True)
class Settings:
    target: str
    implementation: str
    secret: str = field(repr=False)
    checkpoint_dsn: str = field(repr=False)
    concurrency: int = 1
    phase_delay_seconds: float = 0.35
    trace_file: str | None = None

    @classmethod
    def from_workspace(cls, target, mode):
        if target not in {"dev", "test"} or mode not in {"learner", "reference"}:
            raise ValueError("explicit AI target / implementation required")
        workspace = workspace_root(target, mode)
        path = workspace / "environments/ai" / f".env.{target}"
        cursor = path
        while cursor != workspace:
            if cursor.is_symlink():
                raise ValueError("symlinked AI configuration refused")
            cursor = cursor.parent
        info = path.stat()
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid != os.getuid()
            or stat.S_IMODE(info.st_mode) != 0o600
        ):
            raise ValueError("private project configuration required")
        values = {}
        for line in path.read_text().splitlines():
            if not line or line.startswith("#"):
                continue
            key, value = line.split("=", 1)
            if key in values:
                raise ValueError("duplicate configuration key")
            values[key] = value
        if values.get("AI_ENV") != target or values.get("AI_PROJECT") != "fullstack-ai/researchdesk/ai/v1":
            raise ValueError("project target marker mismatch")
        secret = values.get(f"AI_INTERNAL_SECRET_{mode.upper()}", "")
        if len(secret) != 64 or any(char not in "0123456789abcdef" for char in secret):
            raise ValueError("scoped signing credential missing")
        dsn = values.get(f"AI_CHECKPOINT_DSN_{mode.upper()}", "")
        if not dsn:
            raise ValueError("scoped runtime credential missing")
        trace = str(workspace / ".local/ai/traces" / f"{target}-{mode}.jsonl")
        return cls(target, mode, secret, dsn, trace_file=trace)

    @classmethod
    def from_environment(cls):
        target = os.environ.get("AI_ENV", "test")
        mode = os.environ.get("AI_IMPLEMENTATION", "learner")
        if target not in {"dev", "test"} or mode not in {"learner", "reference"}:
            raise ValueError("explicit AI target / implementation required")
        if "RESEARCHDESK_RELEASE_ID" in os.environ or "RESEARCHDESK_WORKSPACE_ROOT" in os.environ:
            return cls.from_workspace(target, mode)
        if os.environ.get("AI_PROJECT") != "fullstack-ai/researchdesk/ai/v1":
            raise ValueError("AI project marker missing")
        secret = os.environ.get(f"AI_INTERNAL_SECRET_{mode.upper()}", "")
        if len(secret) != 64 or any(ch not in "0123456789abcdef" for ch in secret):
            raise ValueError("mode-specific AI signing credential missing")
        dsn = os.environ.get(f"AI_CHECKPOINT_DSN_{mode.upper()}", "")
        if not dsn:
            raise ValueError("checkpoint runtime credential missing")
        concurrency = int(os.environ.get("AI_CONCURRENCY", "1"))
        if not 1 <= concurrency <= 2:
            raise ValueError("AI concurrency must be one or two")
        repo = workspace_root(target, mode)
        trace = str(repo / ".local/ai/traces" / f"{target}-{mode}.jsonl")
        return cls(target, mode, secret, dsn, concurrency, trace_file=trace)
