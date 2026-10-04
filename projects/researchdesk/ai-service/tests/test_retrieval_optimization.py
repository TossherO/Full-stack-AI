from researchdesk_ai.benchmark_retrieval import inputs, uncached_retrieve
from researchdesk_ai.reference.retrieval import retrieve


def test_optimized_retrieval_deep_output_identical():
    question, sources = inputs()
    assert retrieve(question, sources) == uncached_retrieve(question, sources)
    assert sum(len(s.chunks) for s in sources) == 125


def test_serialization_cache_not_shared_across_requests_or_input():
    question, sources = inputs()
    first = retrieve(question, sources)
    original = sources[0].content
    first[0]["source"]["content"] = "tampered-output-only"
    second = retrieve(question, sources)
    assert all(row["source"]["content"] != "tampered-output-only" for row in second)
    assert sources[0].content == original
