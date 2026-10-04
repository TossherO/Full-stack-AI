import asyncio
import json


class FakeModelError(Exception):
    def __init__(self, code: str):
        self.code = code


class FakeModel:
    version = "fake-v1"

    async def generate(self, operation: str, retrieved: list[dict], sources: list[dict], fault: str) -> str:
        if fault in {"slow", "late-after-cancel"}:
            await asyncio.sleep(8)
        else:
            await asyncio.sleep(0.15)
        if fault == "rate-limit":
            raise FakeModelError("MODEL_RATE_LIMIT")
        if fault == "disconnect":
            raise FakeModelError("MODEL_UNAVAILABLE")
        if fault == "invalid-json":
            return "{not-json"
        if operation == "archive_proposal":
            return json.dumps(
                {
                    "operation": operation,
                    "targets": [
                        {"documentId": s["documentId"], "expectedVersion": s["documentVersion"]}
                        for s in sources
                    ],
                    "rationale": "离线整理建议：仅从 AI 检索范围归档，原文不删除。",
                },
                ensure_ascii=False,
            )
        citations = []
        if retrieved:
            for item in retrieved[: 5 if operation == "summary" else 1]:
                source, chunk = item["source"], item["chunk"]
                end = min(chunk["end"], chunk["start"] + 300)
                citations.append(
                    {
                        "sourceVersionId": source["sourceVersionId"],
                        "chunkId": chunk["chunkId"],
                        "documentId": source["documentId"],
                        "documentVersion": source["documentVersion"],
                        "start": chunk["start"],
                        "end": end,
                        "quote": source["content"][chunk["start"] : end],
                    }
                )
        value = {
            "operation": operation,
            "answer": (
                (
                    "离线摘要预览：每份资料仅摘录开头，非全文摘要/语义推理。\n"
                    if operation == "summary"
                    else "离线摘录（不是语义推理）：\n"
                )
                + "\n".join(c["quote"] for c in citations)
                if citations
                else "现有授权资料中证据不足，无法作答。"
            ),
            "insufficientEvidence": not citations,
            "citations": citations,
        }
        if fault == "empty-answer":
            value["answer"] = ""
        if fault == "fabricated-citation":
            value["citations"] = [
                {
                    "sourceVersionId": "00000000-0000-4000-8000-000000000099",
                    "chunkId": "00000000-0000-4000-8000-000000000098",
                    "documentId": "00000000-0000-4000-8000-000000000097",
                    "documentVersion": 1,
                    "start": 0,
                    "end": 2,
                    "quote": "伪造",
                }
            ]
            value["insufficientEvidence"] = False
        return json.dumps(value, ensure_ascii=False)
