import importlib
import json
import math
from uuid import uuid4

import pytest
from pydantic import ValidationError

from researchdesk_ai.contracts import RunConfig, Source
from researchdesk_ai.evaluate import ROOT, load_fixtures
from researchdesk_ai.infrastructure.auth import signature
from researchdesk_ai.reference.retrieval import chunk_text, mock_embedding


def sample_source(content="研究摘要使用不可变引用。😀\r\n保留原文坐标。"):
    source_id = str(uuid4())
    return Source(
        sourceVersionId=source_id,
        documentId=str(uuid4()),
        documentVersion=1,
        title="合成资料",
        content=content,
        chunks=chunk_text(content, source_id),
    )


def test_import_has_no_environment_or_service_side_effect(monkeypatch):
    monkeypatch.delenv("AI_PROJECT", raising=False)
    assert importlib.import_module("researchdesk_ai.app").create_app() is not None


def test_fixed_32_case_distribution_and_source_truth():
    corpus, suite = load_fixtures()
    docs = {d["key"]: d for d in corpus["documents"]}
    assert len(suite["cases"]) == 32
    for case in suite["cases"]:
        if case["evidence"] is not None:
            assert case["evidence"] in docs[case["source"]]["content"]
            truth = case["truth"]
            assert docs[case["source"]]["content"][truth["start"] : truth["end"]] == case["evidence"]
            assert truth["version"] == 1


@pytest.mark.parametrize(
    "field,value", [("chunkSize", True), ("topK", "5"), ("model", "real"), ("unknown", "secret")]
)
def test_config_strict(field, value):
    data = {
        "model": "fake-v1",
        "embedding": "mock-v1",
        "chunkSize": 400,
        "overlap": 80,
        "topK": 5,
        "fault": "none",
        field: value,
    }
    with pytest.raises(ValidationError):
        RunConfig.model_validate(data)


def test_unicode_coordinates_unchanged():
    content = "中😀\r\n" * 190
    chunks = chunk_text(content, str(uuid4()), 400)
    assert len(content) == 760
    assert [c.start for c in chunks] == [0, 320, 640]
    assert all(content[c.start : c.end] == c.text for c in chunks)


def test_candidate_offsets_reject_mismatch():
    data = sample_source().model_dump()
    data["chunks"][0]["end"] -= 1
    with pytest.raises(ValidationError):
        Source.model_validate(data)


def test_mock_embedding_normalized_and_zero():
    assert mock_embedding("") == [0.0] * 32
    assert mock_embedding("中") == [0.0] * 32
    assert mock_embedding("ABC\r\n DEF") == mock_embedding("abc def")
    assert math.isclose(sum(x * x for x in mock_embedding("中文向量测试")), 1.0)


def test_node_generated_cross_language_protocol_fixture():
    fixture = json.loads((ROOT / "fixtures/protocol-v1.json").read_text())
    interval = fixture["unicode"]
    assert len(interval["content"]) == interval["codePointLength"]
    assert interval["content"][interval["start"] : interval["end"]] == interval["quote"]
    assert mock_embedding(fixture["embedding"]["text"]) == fixture["embedding"]["vector"]
    signed = fixture["signature"]
    assert (
        signature(
            signed["secret"],
            signed["timestamp"],
            signed["nonce"],
            signed["method"],
            signed["path"],
            signed["body"].encode(),
        )
        == signed["expected"]
    )


def test_retrieve_current_core(core):
    source = sample_source()
    hits = core.retrieve("研究摘要", [source])
    assert hits and hits[0]["source"]["sourceVersionId"] == source.sourceVersionId


def test_validate_current_core(core):
    source = sample_source()
    chunk = source.chunks[0]
    raw = json.dumps(
        {
            "operation": "answer",
            "answer": "研究摘要",
            "insufficientEvidence": False,
            "citations": [
                {
                    "sourceVersionId": source.sourceVersionId,
                    "chunkId": chunk.chunkId,
                    "documentId": source.documentId,
                    "documentVersion": 1,
                    "start": 0,
                    "end": 4,
                    "quote": source.content[:4],
                }
            ],
        }
    )
    assert core.validate_output(raw, "answer", [source]).answer == "研究摘要"


def test_bounded_graph_core_constructs_explicit_nodes(core):
    # Construction only, no MemorySaver and no persistence/recovery assertion.
    compiled = core.build_graph(None, None)
    assert set(compiled.get_graph().nodes) == {
        "__start__",
        "retrieve",
        "generate",
        "validate",
        "approval",
        "return",
        "__end__",
    }


@pytest.mark.parametrize("attack", ["wrong-owner", "wrong-offset", "wrong-quote", "unknown-field"])
def test_output_injection_current_core(core, attack):
    source = sample_source()
    chunk = source.chunks[0]
    data = {
        "operation": "answer",
        "answer": "研究摘要",
        "insufficientEvidence": False,
        "citations": [
            {
                "sourceVersionId": source.sourceVersionId,
                "chunkId": chunk.chunkId,
                "documentId": source.documentId,
                "documentVersion": 1,
                "start": 0,
                "end": 4,
                "quote": source.content[:4],
            }
        ],
    }
    if attack == "wrong-owner":
        data["citations"][0]["sourceVersionId"] = str(uuid4())
    elif attack == "wrong-offset":
        data["citations"][0]["end"] = 999
    elif attack == "wrong-quote":
        data["citations"][0]["quote"] = "伪造原文"
    else:
        data["tool"] = "execute_shell"
    # A learner TODO is not a correctly implemented rejection.
    with pytest.raises((ValueError, ValidationError)):
        core.validate_output(json.dumps(data), "answer", [source])
