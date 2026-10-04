import hashlib
import math
import re
from uuid import NAMESPACE_URL, uuid5

from researchdesk_ai.contracts import Chunk, Source


def ngrams(text: str) -> set[str]:
    normalized = re.sub(r"[ \t\r\n\f\v]+", " ", text.lower()).strip()
    return {normalized[i : i + 2] for i in range(max(0, len(normalized) - 1))}


def mock_embedding(text: str) -> list[float]:
    vector = [0.0] * 32
    for token in sorted(ngrams(text)):
        digest = hashlib.sha256(token.encode()).digest()
        vector[digest[0] % 32] += 1.0 if digest[1] & 1 else -1.0
    norm = math.sqrt(sum(x * x for x in vector))
    return [x / norm for x in vector] if norm else vector


def chunk_text(content: str, source_id: str, size: int = 400, overlap: int = 80) -> list[Chunk]:
    if size not in {400, 600} or overlap != 80:
        raise ValueError("unsupported fixed strategy")
    result = []
    start = 0
    while start < len(content):
        end = min(start + size, len(content))
        text = content[start:end]
        result.append(
            Chunk(
                chunkId=str(uuid5(NAMESPACE_URL, f"{source_id}:{size}:{overlap}:{start}:{end}")),
                start=start,
                end=end,
                text=text,
                embedding=mock_embedding(text),
            )
        )
        if end == len(content):
            break
        start = end - overlap
    return result


def ranked_candidates(question: str, sources: list[Source]):
    """Shared exact ranking, also used by the before/after serialization benchmark."""
    terms, query = ngrams(question), mock_embedding(question)
    candidates = []
    for source in sources:
        for chunk in source.chunks:
            matches = len(terms & ngrams(chunk.text))
            semantic = sum(a * b for a, b in zip(query, chunk.embedding, strict=True))
            candidates.append((matches, semantic, chunk.chunkId, source, chunk))
    lexical = sorted(candidates, key=lambda c: (-c[0], c[2]))
    vector = sorted(candidates, key=lambda c: (-c[1], c[2]))
    lexical_ranks = {c[2]: i + 1 for i, c in enumerate(lexical)}
    vector_ranks = {c[2]: i + 1 for i, c in enumerate(vector)}
    # Conservative lexical evidence gate v2: one generic bigram (e.g. "多少"/"坐标") is not enough.
    # Chosen using n01/n02 development failures, not holdout tuning. Still not semantic sufficiency.
    return sorted(
        (c for c in candidates if c[0] >= 2),
        key=lambda c: (-(1 / (60 + lexical_ranks[c[2]]) + 1 / (60 + vector_ranks[c[2]])), c[2]),
    )


def retrieve(question: str, sources: list[Source], top_k: int = 5) -> list[dict]:
    """Only Node-authorized candidates. Cache hit-source dumps within THIS call, never globally."""
    ranked = ranked_candidates(question, sources)
    dumped_sources = {}
    results = []
    for count, _, _, source, chunk in ranked[:top_k]:
        if source.sourceVersionId not in dumped_sources:
            dumped_sources[source.sourceVersionId] = source.model_dump()
        results.append(
            {
                "source": dumped_sources[source.sourceVersionId],
                "chunk": chunk.model_dump(),
                "lexicalMatches": count,
            }
        )
    return results
