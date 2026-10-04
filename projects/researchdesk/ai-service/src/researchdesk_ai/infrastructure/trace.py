import json
import os
import stat
from pathlib import Path


def record_trace(path: str | None, event: dict):
    if path is None:
        return
    destination = Path(path)
    destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if destination.parent.is_symlink() or stat.S_IMODE(destination.parent.stat().st_mode) != 0o700:
        raise PermissionError("private trace directory required")
    fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_APPEND | os.O_NOFOLLOW, 0o600)
    try:
        info = os.fstat(fd)
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid != os.getuid()
            or stat.S_IMODE(info.st_mode) != 0o600
        ):
            raise PermissionError("private trace regular file required")
        raw = (json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
        if len(raw) > 4096:
            raise ValueError("trace line too large")
        if info.st_size + len(raw) > 16 * 1024 * 1024:
            raise OSError("trace quota exhausted; existing trace retained")
        os.write(fd, raw)
    finally:
        os.close(fd)
