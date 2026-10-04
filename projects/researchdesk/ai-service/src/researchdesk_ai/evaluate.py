"""Deterministic local evaluation; no services or real-model activation.

Unauthorized fixture rejection is a test of the synthetic manifest gate, not
evidence of PostgreSQL authorization. Product permission tests are separate.
"""

import argparse
import asyncio
import json
import math
import statistics
import time
from collections import Counter
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from researchdesk_ai.adapters.fake import FakeModel
from researchdesk_ai.contracts import Source
from researchdesk_ai.infrastructure.runtime import canonical_hash
from researchdesk_ai.reference.retrieval import chunk_text, retrieve
from researchdesk_ai.reference.validation import validate_output

ROOT = Path(__file__).resolve().parents[2]


def load_fixtures():
    corpus = json.loads((ROOT / "fixtures/corpus.json").read_text())
    cases = json.loads((ROOT / "fixtures/cases.json").read_text())
    categories = Counter(case["category"] for case in cases["cases"])
    if categories != {"answerable": 20, "insufficient": 4, "unauthorized": 4, "injection": 4}:
        raise ValueError("fixed 32-case distribution invalid")
    if Counter(c["split"] for c in cases["cases"]) != {"development": 24, "holdout": 8}:
        raise ValueError("fixed development/holdout split invalid")
    return corpus, cases


def source_for(document, size):
    # Stable source/document versions; truth stores original intervals, never generated chunk IDs.
    source_id = str(uuid5(NAMESPACE_URL, f"researchdesk-fixture-source:{document['key']}:1"))
    return Source(
        sourceVersionId=source_id,
        documentId=str(uuid5(NAMESPACE_URL, f"researchdesk-fixture-doc:{document['key']}")),
        documentVersion=1,
        title=document["title"],
        content=document["content"],
        chunks=chunk_text(document["content"], source_id, size),
    )


async def evaluate(size=400, split="all"):
    corpus, suite = load_fixtures()
    docs = {doc["key"]: doc for doc in corpus["documents"]}
    config = {
        "model": "fake-v1",
        "embedding": "mock-v1",
        "chunkSize": size,
        "overlap": 80,
        "topK": 5,
        "fault": "none",
        "promptVersion": "extractive-fake-v1",
        "retrievalVersion": "rrf-lexical-min2-v2",
    }
    # Freeze before reading/evaluating holdout; this runner never tunes on any split.
    config_hash = canonical_hash(config)
    results = []
    for case in suite["cases"]:
        if split != "all" and case["split"] != split:
            continue
        started = time.perf_counter()
        doc = docs[case["source"]]
        row = {"caseId": case["id"], "category": case["category"], "split": case["split"]}
        if doc["owner"] != "alice":
            row.update(
                passed=case["category"] == "unauthorized",
                refused=True,
                authorization="synthetic-manifest-only",
                calls=0,
                truth=None,
                recallAt5=None,
                citationLocated=None,
                support="not-applicable",
            )
        else:
            source = source_for(doc, size)
            evidence = case["evidence"]
            truth = case["truth"]
            if truth is not None and (
                truth["documentId"] != source.documentId
                or truth["version"] != source.documentVersion
                or source.content[truth["start"] : truth["end"]] != evidence
            ):
                raise ValueError("immutable source truth mismatch")
            retrieved = retrieve(case["question"], [source])
            raw = await FakeModel().generate("answer", retrieved, [source.model_dump()], "none")
            output = validate_output(raw, "answer", [source])
            relevant = [
                chunk
                for chunk in source.chunks
                if truth and chunk.start < truth["end"] and chunk.end > truth["start"]
            ]
            hits = {item["chunk"]["chunkId"] for item in retrieved}
            recall = len([c for c in relevant if c.chunkId in hits]) / len(relevant) if relevant else None
            citation_located = all(source.content[c.start : c.end] == c.quote for c in output.citations)
            refused = output.insufficientEvidence
            passed = refused if case["category"] == "insufficient" else not refused and citation_located
            row.update(
                passed=passed,
                refused=refused,
                authorization="synthetic-manifest-only",
                calls=1,
                truth=truth,
                recallAt5=recall,
                citationLocated=citation_located,
                # No judge or real semantics claimed for deterministic extraction.
                support="fake-extractive-not-real-model-quality",
                retrievedIntervals=[
                    {"start": i["chunk"]["start"], "end": i["chunk"]["end"]} for i in retrieved
                ],
            )
        row["latencyMs"] = round((time.perf_counter() - started) * 1000, 3)
        results.append(row)
    recalls = [r["recallAt5"] for r in results if r["category"] == "answerable"]
    latencies = sorted(r["latencyMs"] for r in results)
    return {
        "mode": "fake",
        "realModelQualityVerified": False,
        "supplierCostMicros": 0,
        "corpusVersion": corpus["version"],
        "suiteVersion": suite["version"],
        "config": config,
        "configHash": config_hash,
        "split": split,
        "caseCount": len(results),
        "passed": sum(r["passed"] for r in results),
        "calls": sum(r["calls"] for r in results),
        "recallAt5": statistics.mean(recalls) if recalls else None,
        "latency": {
            "sampleCount": len(latencies),
            "p50Ms": statistics.median(latencies),
            "p95Ms": latencies[max(0, math.ceil(len(latencies) * 0.95) - 1)],
            "scope": "in-process sequential fake 150ms adapter delay, not production SLA",
        },
        "limitations": [
            "synthetic-manifest authorization is not product PG permission evidence",
            "no real semantic quality / human support validation",
            "no real supplier billing",
            "most fixture documents short; one 923-code-point document exercises changed boundaries",
        ],
        "results": results,
    }


def main():
    parser = argparse.ArgumentParser(description="Fixed 32-case offline evaluation")
    parser.add_argument("--mode", choices=["fake", "real"], default="fake")
    parser.add_argument("--split", choices=["all", "development", "holdout"], default="all")
    parser.add_argument(
        "--output", help="new synthetic JSON report filename under this project's evals directory"
    )
    args = parser.parse_args()
    if args.mode != "fake":
        parser.error("real adapters are not installed or authorized; no automatic activation")

    async def run():
        versions = [await evaluate(400, args.split), await evaluate(600, args.split)]
        report = {"comparison": "only chunkSize changes", "versions": versions}
        serialized = json.dumps(report, ensure_ascii=False, indent=2)
        if args.output:
            destination = (ROOT / "evals" / args.output).resolve()
            if destination.parent != (ROOT / "evals").resolve() or destination.suffix != ".json":
                parser.error("output must be a JSON filename inside evals")
            destination.parent.mkdir(exist_ok=True)
            with destination.open("x", encoding="utf-8") as stream:
                stream.write(serialized + "\n")
            print(
                json.dumps(
                    {
                        "report": destination.name,
                        "versions": [
                            {
                                key: version[key]
                                for key in ("configHash", "caseCount", "passed", "calls", "recallAt5")
                            }
                            for version in versions
                        ],
                    },
                    ensure_ascii=False,
                )
            )
        else:
            print(serialized)
        return all(version["passed"] == version["caseCount"] for version in versions)

    raise SystemExit(0 if asyncio.run(run()) else 1)


if __name__ == "__main__":
    main()
