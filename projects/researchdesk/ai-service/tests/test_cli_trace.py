import json
import os

import pytest

from researchdesk_ai.infrastructure.config import Settings
from researchdesk_ai.infrastructure.trace import record_trace


def test_settings_repr_never_contains_credentials():
    settings = Settings("test", "reference", "secret-do-not-echo", "dsn-do-not-echo")
    assert "secret-do-not-echo" not in repr(settings)
    assert "dsn-do-not-echo" not in repr(settings)


def test_cli_defaults_to_learner_without_starting_actual_server(monkeypatch):
    import researchdesk_ai.cli as cli

    selected = []
    monkeypatch.setattr("sys.argv", ["ai", "--target", "test", "--port", "18002"])
    monkeypatch.setattr(
        cli,
        "read_runtime",
        lambda target, mode: selected.append((target, mode)) or Settings(target, mode, "a" * 64, "unused"),
    )
    monkeypatch.setattr(cli.uvicorn, "run", lambda *args, **kwargs: None)
    cli.main()
    assert selected == [("test", "learner")]


def test_cli_refuses_target_port_mismatch(monkeypatch):
    import researchdesk_ai.cli as cli

    monkeypatch.setattr("sys.argv", ["ai", "--target", "dev", "--port", "18002"])
    with pytest.raises(SystemExit) as caught:
        cli.main()
    assert caught.value.code == 2


def test_private_trace_file_no_model_text(tmp_path):
    directory = tmp_path / "private"
    path = directory / "trace.jsonl"
    record_trace(str(path), {"taskId": "synthetic", "phase": "retrieve", "elapsedMs": 1})
    assert os.stat(directory).st_mode & 0o777 == 0o700
    assert os.stat(path).st_mode & 0o777 == 0o600
    assert json.loads(path.read_text()) == {"taskId": "synthetic", "phase": "retrieve", "elapsedMs": 1}


def test_trace_refuses_insecure_parent_and_symlink(tmp_path):
    directory = tmp_path / "insecure"
    directory.mkdir(mode=0o755)
    with pytest.raises(PermissionError):
        record_trace(str(directory / "trace.jsonl"), {})
    private = tmp_path / "private"
    private.mkdir(mode=0o700)
    target = tmp_path / "do-not-overwrite.txt"
    target.write_text("retained")
    (private / "trace.jsonl").symlink_to(target)
    with pytest.raises(OSError):
        record_trace(str(private / "trace.jsonl"), {})
    assert target.read_text() == "retained"
