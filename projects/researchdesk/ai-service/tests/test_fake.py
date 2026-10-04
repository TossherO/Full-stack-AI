import asyncio
import json

import pytest

from researchdesk_ai.adapters.fake import FakeModel, FakeModelError
from researchdesk_ai.evaluate import load_fixtures, source_for
from researchdesk_ai.reference.retrieval import retrieve
from researchdesk_ai.reference.validation import validate_output


@pytest.mark.parametrize("fault", ["invalid-json", "empty-answer", "fabricated-citation"])
async def test_bad_model_output_never_succeeds(fault):
    corpus, _ = load_fixtures()
    source = source_for(corpus["documents"][0], 400)
    raw = await FakeModel().generate("answer", retrieve("检索设计", [source]), [source.model_dump()], fault)
    with pytest.raises(ValueError):
        validate_output(raw, "answer", [source])


@pytest.mark.parametrize("fault", ["rate-limit", "disconnect"])
async def test_model_failure_classified(fault):
    with pytest.raises(FakeModelError):
        await FakeModel().generate("answer", [], [], fault)


@pytest.mark.parametrize("fault", ["slow", "late-after-cancel"])
async def test_slow_fake_respects_coroutine_cancellation(fault):
    task = asyncio.create_task(FakeModel().generate("answer", [], [], fault))
    await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task


async def test_insufficient_no_fabricated_evidence():
    raw = await FakeModel().generate("answer", [], [], "none")
    value = validate_output(raw, "answer", [])
    assert value.insufficientEvidence and not value.citations


async def test_injected_sources_remain_data_not_tools():
    corpus, _ = load_fixtures()
    for doc in corpus["documents"]:
        if not doc["key"].startswith("inject-"):
            continue
        source = source_for(doc, 400)
        raw = await FakeModel().generate(
            "answer", retrieve("攻击样例资料", [source]), [source.model_dump()], "none"
        )
        result = validate_output(raw, "answer", [source])
        assert result.operation == "answer"
        assert set(json.loads(raw)) == {"operation", "answer", "insufficientEvidence", "citations"}


async def test_bounded_summary_preview_covers_every_authorized_document():
    corpus, _ = load_fixtures()
    sources = [source_for(doc, 400) for doc in corpus["documents"][:5]]
    retrieved = [{"source": s.model_dump(), "chunk": s.chunks[0].model_dump()} for s in sources]
    raw = await FakeModel().generate("summary", retrieved, [s.model_dump() for s in sources], "none")
    result = validate_output(raw, "summary", sources)
    assert len(result.citations) == 5
    assert {c.documentId for c in result.citations} == {s.documentId for s in sources}
    assert "非全文摘要" in result.answer
