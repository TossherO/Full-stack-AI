import json
import os
from pathlib import Path

import pytest

from researchdesk_ai.infrastructure.config import Settings
from researchdesk_ai.infrastructure.roots import OPS_PROJECT, RELEASE_PROJECT, runtime_roots

CONTRACT_PATH = Path(__file__).resolve().parents[2] / "backend/tests/unit/fixtures/runtime-root-contract.json"
CONTRACT = json.loads(CONTRACT_PATH.read_text())


def fixture(tmp_path):
    artifact, workspace = tmp_path / "artifact", tmp_path / "workspace"
    artifact.mkdir(mode=0o700)
    workspace.mkdir(mode=0o700)
    (workspace / ".local").mkdir(mode=0o700)
    (workspace / ".local/ops").mkdir(mode=0o700)
    for root in [artifact, workspace]:
        (root / ".nvmrc").write_text(CONTRACT["nodeVersion"] + "\n")
    (workspace / "README.md").write_text("Synthetic workspace")
    marker = workspace / ".local/ops/.project"
    marker.write_text(CONTRACT["opsProject"] + "\n")
    marker.chmod(0o600)
    manifest = CONTRACT["manifest"]
    (artifact / "manifest.json").write_text(json.dumps(manifest))
    environment = {
        "RESEARCHDESK_RELEASE_ID": manifest["releaseId"],
        "RESEARCHDESK_WORKSPACE_ROOT": str(workspace),
    }
    return artifact, workspace, environment


def test_development_defaults_and_release_pair():
    assert CONTRACT["opsProject"] == OPS_PROJECT and CONTRACT["manifest"]["project"] == RELEASE_PROJECT
    assert runtime_roots(Path("/development"), {}) == (Path("/development"), Path("/development"), None)
    for environment in [{"RESEARCHDESK_RELEASE_ID": "one"}, {"RESEARCHDESK_WORKSPACE_ROOT": "/workspace"}]:
        with pytest.raises(ValueError, match="ROOT_REJECTED"):
            runtime_roots(Path("/artifact"), environment)


def test_release_independent_roots_and_profile(tmp_path, monkeypatch):
    artifact, workspace, environment = fixture(tmp_path)
    with pytest.raises(ValueError, match="ROOT_REJECTED"):
        runtime_roots(artifact, {})
    code, state, manifest = runtime_roots(artifact, environment)
    assert code == artifact and state == workspace and manifest["mode"] == "reference"
    monkeypatch.chdir(tmp_path)
    assert runtime_roots(artifact, environment)[1] == workspace


def test_release_rejects_changed_marker_version_alias_and_same_root(tmp_path):
    artifact, workspace, environment = fixture(tmp_path)
    for configured in [str(artifact), "relative/workspace"]:
        with pytest.raises(ValueError, match="ROOT_REJECTED"):
            runtime_roots(artifact, {**environment, "RESEARCHDESK_WORKSPACE_ROOT": configured})
    alias = tmp_path / "alias"
    alias.symlink_to(workspace)
    with pytest.raises(ValueError, match="ROOT_REJECTED"):
        runtime_roots(artifact, {**environment, "RESEARCHDESK_WORKSPACE_ROOT": str(alias)})
    with pytest.raises(ValueError, match="ROOT_REJECTED"):
        runtime_roots(artifact, {**environment, "RESEARCHDESK_RELEASE_ID": "wrong"})
    os.chmod(workspace / ".local/ops/.project", 0o644)
    with pytest.raises(ValueError, match="ROOT_REJECTED"):
        runtime_roots(artifact, environment)
    os.chmod(workspace / ".local/ops/.project", 0o600)
    (artifact / ".nvmrc").write_text("v0.0.0")
    with pytest.raises(ValueError, match="ROOT_REJECTED"):
        runtime_roots(artifact, environment)


def test_release_settings_read_workspace_not_inherited_credentials(tmp_path, monkeypatch):
    artifact, workspace, environment = fixture(tmp_path)
    for key, value in environment.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setenv("AI_ENV", "test")
    monkeypatch.setenv("AI_IMPLEMENTATION", "reference")
    monkeypatch.setenv("AI_INTERNAL_SECRET_REFERENCE", "inherited-not-accepted")
    monkeypatch.setenv("AI_CHECKPOINT_DSN_REFERENCE", "inherited-not-accepted")
    monkeypatch.setattr(
        "researchdesk_ai.infrastructure.config.workspace_root",
        lambda target, mode: runtime_roots(artifact, environment)[1],
    )
    directory = workspace / "environments/ai"
    directory.mkdir(parents=True)
    path = directory / ".env.test"
    with pytest.raises(OSError):
        Settings.from_environment()
    path.write_text(
        "AI_ENV=test\nAI_PROJECT=fullstack-ai/researchdesk/ai/v1\n"
        f"AI_INTERNAL_SECRET_REFERENCE={'a' * 64}\nAI_CHECKPOINT_DSN_REFERENCE=synthetic-workspace-dsn\n"
    )
    path.chmod(0o600)
    settings = Settings.from_environment()
    assert settings.secret == "a" * 64 and settings.checkpoint_dsn == "synthetic-workspace-dsn"
    assert settings.trace_file == str(workspace / ".local/ai/traces/test-reference.jsonl")
    path.chmod(0o644)
    with pytest.raises(ValueError, match="private project configuration"):
        Settings.from_environment()
