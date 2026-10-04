"""Strict independent network contracts. Python does not trust TypeScript types."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, field_validator, model_validator


class StrictDTO(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


Identifier = Annotated[str, Field(min_length=1, max_length=160)]
UuidString = Annotated[str, Field(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")]
Digest = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
Operation = Literal["answer", "summary", "archive_proposal"]
Fault = Literal[
    "none",
    "invalid-json",
    "empty-answer",
    "fabricated-citation",
    "slow",
    "rate-limit",
    "disconnect",
    "late-after-cancel",
]


class Grant(StrictDTO):
    taskId: UuidString
    runId: UuidString
    threadId: Identifier
    generation: Annotated[int, Field(ge=1, le=100)]
    fence: Annotated[int, Field(ge=1, le=9007199254740991)]
    cancelEpoch: Annotated[int, Field(ge=0)]
    inputHash: Digest
    operation: Operation
    issuedAt: str
    expiresAt: str
    deadlineAt: str
    target: Literal["dev", "test"]
    implementation: Literal["learner", "reference"]

    @field_validator("taskId", "runId")
    @classmethod
    def uuid_string(cls, value: str) -> str:
        if str(UUID(value)) != value:
            raise ValueError("canonical UUID required")
        return value

    @field_validator("issuedAt", "expiresAt", "deadlineAt")
    @classmethod
    def utc_date(cls, value: str) -> str:
        date = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if not value.endswith("Z") or date.utcoffset().total_seconds() != 0:
            raise ValueError("UTC date required")
        return value


class Chunk(StrictDTO):
    chunkId: UuidString
    start: Annotated[int, Field(ge=0)]
    end: Annotated[int, Field(ge=1)]
    text: Annotated[str, Field(min_length=1, max_length=8000)]
    embedding: Annotated[list[FiniteFloat], Field(min_length=32, max_length=32)]


class Source(StrictDTO):
    sourceVersionId: UuidString
    documentId: UuidString
    documentVersion: Annotated[int, Field(ge=1, le=2147483647)]
    title: Annotated[str, Field(min_length=1, max_length=200)]
    content: Annotated[str, Field(min_length=1, max_length=8000)]
    chunks: Annotated[list[Chunk], Field(min_length=1, max_length=128)]

    @model_validator(mode="after")
    def valid_coordinates(self):
        for chunk in self.chunks:
            if chunk.end > len(self.content) or self.content[chunk.start : chunk.end] != chunk.text:
                raise ValueError("chunk must match immutable Unicode code-point source interval")
        if len({c.chunkId for c in self.chunks}) != len(self.chunks):
            raise ValueError("duplicate chunk ID")
        return self


class RunConfig(StrictDTO):
    model: Literal["fake-v1"] = "fake-v1"
    embedding: Literal["mock-v1"] = "mock-v1"
    chunkSize: Literal[400, 600] = 400
    overlap: Literal[80] = 80
    topK: Literal[5] = 5
    fault: Fault = "none"


class Resume(StrictDTO):
    approvalId: UuidString
    decision: Literal["approve"]


class StartRequest(StrictDTO):
    grant: Grant
    sources: Annotated[list[Source], Field(min_length=0, max_length=5)]
    question: Annotated[str, Field(min_length=1, max_length=1000)]
    config: RunConfig
    resume: Resume | None = None

    @model_validator(mode="after")
    def bound_candidates(self):
        chunks = [chunk for source in self.sources for chunk in source.chunks]
        if len(chunks) > 128 or sum(len(c.text) for c in chunks) > 64000:
            raise ValueError("candidate context too large")
        if len({s.sourceVersionId for s in self.sources}) != len(self.sources):
            raise ValueError("duplicate source ID")
        if len({c.chunkId for c in chunks}) != len(chunks):
            raise ValueError("duplicate candidate ID")
        return self


class Citation(StrictDTO):
    sourceVersionId: UuidString
    chunkId: UuidString
    documentId: UuidString
    documentVersion: Annotated[int, Field(ge=1)]
    start: Annotated[int, Field(ge=0)]
    end: Annotated[int, Field(ge=1)]
    quote: Annotated[str, Field(min_length=1, max_length=600)]


class TextResult(StrictDTO):
    operation: Literal["answer", "summary"]
    answer: Annotated[str, Field(min_length=1, max_length=4000)]
    insufficientEvidence: bool
    citations: Annotated[list[Citation], Field(max_length=8)]


class ArchiveTarget(StrictDTO):
    documentId: UuidString
    expectedVersion: Annotated[int, Field(ge=1)]


class ArchiveResult(StrictDTO):
    operation: Literal["archive_proposal"]
    targets: Annotated[list[ArchiveTarget], Field(min_length=1, max_length=5)]
    rationale: Annotated[str, Field(min_length=1, max_length=1000)]


Result = Annotated[TextResult | ArchiveResult, Field(discriminator="operation")]


class PendingCall(StrictDTO):
    callId: UuidString
    inputHash: Digest
    kind: Literal["generation"] = "generation"
    maxOutputTokens: Literal[1024] = 1024


class SafeError(StrictDTO):
    code: Annotated[str, Field(min_length=1, max_length=80)]
    message: Annotated[str, Field(min_length=1, max_length=200)]


class Usage(StrictDTO):
    inputTokens: Annotated[int, Field(ge=0)]
    outputTokens: Annotated[int, Field(ge=0)]


class RunStatus(StrictDTO):
    runId: UuidString
    status: Literal["running", "waiting_call", "waiting_approval", "succeeded", "failed", "cancelled"]
    phase: Literal["retrieve", "generate", "validate", "approval", "return"]
    revision: Annotated[int, Field(ge=1)]
    pendingCall: PendingCall | None
    result: Result | None
    error: SafeError | None
    usage: Usage | None
    stopped: bool


class LeaseRequest(StrictDTO):
    grant: Grant


class CancelRequest(StrictDTO):
    runId: UuidString
    generation: Annotated[int, Field(ge=1)]
    fence: Annotated[int, Field(ge=1)]
    cancelEpoch: Annotated[int, Field(ge=0)]


class PermitRequest(StrictDTO):
    grant: Grant
    callId: UuidString
    reservationId: UuidString
    inputHash: Digest
    kind: Literal["generation"]
    maxOutputTokens: Literal[1024]
