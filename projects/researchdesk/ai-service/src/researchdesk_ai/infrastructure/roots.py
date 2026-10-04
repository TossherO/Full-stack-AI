"""Public release metadata selects code; protected workspace markers select state."""

import json
import os
import re
import stat
from pathlib import Path

OPS_PROJECT = "fullstack-ai/researchdesk/ops/v1"
RELEASE_PROJECT = "fullstack-ai/researchdesk/ops/release/v1"


def checked_path(path: Path, directory=False, private_mode=None):
    info = path.lstat()
    correct_type = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode)
    if (
        path.resolve() != path
        or not correct_type
        or info.st_uid != os.getuid()
        or stat.S_IMODE(info.st_mode) & 0o022
        or (private_mode is not None and stat.S_IMODE(info.st_mode) != private_mode)
    ):
        raise ValueError("unsafe runtime root or marker")


def runtime_roots(artifact_root=None, environment=None):
    artifact = artifact_root or Path(__file__).resolve().parents[6]
    environment = os.environ if environment is None else environment
    release_id = environment.get("RESEARCHDESK_RELEASE_ID")
    configured = environment.get("RESEARCHDESK_WORKSPACE_ROOT")
    if release_id is None and configured is None:
        if (artifact / "manifest.json").exists():
            raise ValueError("RESEARCHDESK_ROOT_REJECTED: release artifact requires explicit workspace root")
        return artifact, artifact, None
    try:
        if (
            not release_id
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", release_id)
            or not configured
        ):
            raise ValueError()
        workspace = Path(configured)
        if not workspace.is_absolute() or str(workspace) != configured or workspace == artifact:
            raise ValueError()
        checked_path(artifact, directory=True)
        checked_path(workspace, directory=True)
        manifest_path = artifact / "manifest.json"
        checked_path(manifest_path)
        manifest = json.loads(manifest_path.read_text())
        if (
            manifest.get("project") != RELEASE_PROJECT
            or manifest.get("releaseId") != release_id
            or manifest.get("target") not in {"dev", "test"}
            or manifest.get("mode") not in {"learner", "reference"}
        ):
            raise ValueError()
        for root in [artifact, workspace]:
            checked_path(root / ".nvmrc")
        if (artifact / ".nvmrc").read_text().strip() != (workspace / ".nvmrc").read_text().strip():
            raise ValueError()
        checked_path(workspace / "README.md")
        checked_path(workspace / ".local", directory=True, private_mode=0o700)
        checked_path(workspace / ".local/ops", directory=True, private_mode=0o700)
        marker = workspace / ".local/ops/.project"
        checked_path(marker, private_mode=0o600)
        if marker.read_text().strip() != OPS_PROJECT:
            raise ValueError()
        return artifact, workspace, manifest
    except (OSError, ValueError, TypeError, AttributeError):
        raise ValueError("RESEARCHDESK_ROOT_REJECTED: release roots or project markers invalid") from None


def workspace_root(target=None, mode=None):
    _, workspace, manifest = runtime_roots()
    if manifest and (
        (target is not None and manifest["target"] != target)
        or (mode is not None and manifest["mode"] != mode)
    ):
        raise ValueError("RESEARCHDESK_RELEASE_PROFILE_REJECTED")
    return workspace
