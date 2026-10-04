from pydantic import TypeAdapter

from researchdesk_ai.contracts import ArchiveResult, Result, Source, TextResult

RESULT_ADAPTER = TypeAdapter(Result)


def validate_output(raw: str, operation: str, sources: list[Source]) -> TextResult | ArchiveResult:
    value = RESULT_ADAPTER.validate_json(raw, strict=True)
    if value.operation != operation:
        raise ValueError("operation mismatch")
    authorized = {source.sourceVersionId: source for source in sources}
    if isinstance(value, ArchiveResult):
        expected = {(s.documentId, s.documentVersion) for s in sources}
        targets = [(t.documentId, t.expectedVersion) for t in value.targets]
        if len(set(targets)) != len(targets) or any(t not in expected for t in targets):
            raise ValueError("archive target not in authorized snapshot")
        return value
    if not value.answer.strip():
        raise ValueError("empty answer")
    if value.insufficientEvidence and value.citations:
        raise ValueError("insufficient answer must not claim citations")
    if not value.insufficientEvidence and not value.citations:
        raise ValueError("evidence required")
    for citation in value.citations:
        source = authorized.get(citation.sourceVersionId)
        if source is None or (source.documentId, source.documentVersion) != (
            citation.documentId,
            citation.documentVersion,
        ):
            raise ValueError("unauthorized citation")
        chunk = next((c for c in source.chunks if c.chunkId == citation.chunkId), None)
        if chunk is None or not chunk.start <= citation.start < citation.end <= chunk.end:
            raise ValueError("citation outside allowed chunk")
        if source.content[citation.start : citation.end] != citation.quote:
            raise ValueError("citation quote mismatch")
    return value
