"""Bounded CPU benchmark: exact same rank/output, only per-call source serialization cache changes."""

import argparse
import json
import math
import statistics
import sys
import time
from uuid import NAMESPACE_URL, uuid5

from researchdesk_ai.contracts import Source
from researchdesk_ai.evaluate import ROOT
from researchdesk_ai.infrastructure.runtime import canonical_hash
from researchdesk_ai.reference.retrieval import chunk_text, ranked_candidates, retrieve


def uncached_retrieve(question, sources, top_k=5):
    return [
        {"source": s.model_dump(), "chunk": c.model_dump(), "lexicalMatches": count}
        for count, _, _, s, c in ranked_candidates(question, sources)[:top_k]
    ]


def inputs():
    documents = []
    # Public original repetitive fixture; no user/document/private text is loaded.
    for i in range(5):
        content = (
            (
                f"合成研究记录{i}：中文检索使用授权候选。版本快照保留原文，向量距离精确计算。"
                "取消任务不返回迟到答案，审批票据绑定固定资料，预算调用必须原子预留。\n"
            )
            * 150
        )[:8000]
        source_id = str(uuid5(NAMESPACE_URL, f"retrieval-benchmark-source:{i}"))
        documents.append(
            Source(
                sourceVersionId=source_id,
                documentId=str(uuid5(NAMESPACE_URL, f"retrieval-benchmark-document:{i}")),
                documentVersion=1,
                title=f"合成研究记录{i}",
                content=content,
                chunks=chunk_text(content, source_id, 400),
            )
        )
    assert len(documents) == 5 and all(len(s.content) <= 8000 for s in documents)
    assert sum(len(s.chunks) for s in documents) <= 128
    assert sum(len(c.text) for s in documents for c in s.chunks) <= 64000
    return "中文检索的版本快照和向量距离如何计算？", documents


def stats(samples):
    ordered = sorted(samples)
    return {
        "sampleCount": len(samples),
        "medianMs": statistics.median(samples),
        "p95Ms": ordered[math.ceil(len(samples) * 0.95) - 1],
    }


def benchmark(iterations=150):
    if not 100 <= iterations <= 200:
        raise ValueError("bounded 100-200 iterations required")
    question, sources = inputs()
    before, after = uncached_retrieve(question, sources), retrieve(question, sources)
    assert before == after
    assert canonical_hash(before) == canonical_hash(after)
    for _ in range(10):
        uncached_retrieve(question, sources)
        retrieve(question, sources)
    measured = {"before": [], "after": []}
    funcs = {"before": uncached_retrieve, "after": retrieve}
    for i in range(iterations):
        order = ("before", "after") if i % 2 == 0 else ("after", "before")
        outputs = {}
        for name in order:
            start = time.perf_counter_ns()
            outputs[name] = funcs[name](question, sources)
            measured[name].append((time.perf_counter_ns() - start) / 1_000_000)
        assert outputs["before"] == outputs["after"]
    baseline, optimized = stats(measured["before"]), stats(measured["after"])
    return {
        "mode": "fake-independent-cpu-benchmark",
        "modelCalls": 0,
        "supplierCostMicros": 0,
        "python": sys.version.split()[0],
        "optimization": "only hit-source model_dump per-call reuse",
        "rankRules": "rrf-lexical-min2-v2 identical both branches",
        "outputDeepEquality": True,
        "outputHash": canonical_hash(before),
        "singleConcurrency": True,
        "warmupPairs": 10,
        "iterationPairs": iterations,
        "ordering": "alternating before/after to reduce order bias",
        "input": {
            "sourceCount": len(sources),
            "codePoints": sum(len(s.content) for s in sources),
            "candidateChunks": sum(len(s.chunks) for s in sources),
            "topK": 5,
            "outputHitSources": len({r["source"]["sourceVersionId"] for r in before}),
        },
        "before": baseline,
        "after": optimized,
        "medianImprovementPercent": 100
        * (baseline["medianMs"] - optimized["medianMs"])
        / baseline["medianMs"],
        "observedMedianImprovement": optimized["medianMs"] < baseline["medianMs"],
        "limitations": [
            "local WSL CPU timing under concurrent repository work",
            "no real model, fake adapter delay, HTTP, PG, Redis, or production SLA measured",
            "no global/private-text cache; one retrieval call owns its serialization dictionary",
            "single synthetic workload, not general throughput or semantic quality evidence",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description="Bounded retrieval source serialization CPU benchmark")
    parser.add_argument("--iterations", type=int, default=150)
    parser.add_argument("--output", required=True, help="new JSON filename under evals")
    args = parser.parse_args()
    destination = (ROOT / "evals" / args.output).resolve()
    if destination.parent != (ROOT / "evals").resolve() or destination.suffix != ".json":
        parser.error("report must be a new JSON filename under evals")
    report = benchmark(args.iterations)
    destination.parent.mkdir(exist_ok=True)
    with destination.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(
        json.dumps(
            {
                "report": destination.name,
                "before": report["before"],
                "after": report["after"],
                "medianImprovementPercent": report["medianImprovementPercent"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
