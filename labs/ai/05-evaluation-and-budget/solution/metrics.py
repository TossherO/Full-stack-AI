"""Explicit A5 answer; not imported by learner code."""


def recall_at_k(relevant_ids, retrieved_ids, k=5):
    if isinstance(k, bool) or not isinstance(k, int) or k < 1:
        raise ValueError("k must be a positive integer")
    relevant = set(relevant_ids)
    return len(relevant.intersection(list(retrieved_ids)[:k])) / len(relevant) if relevant else None


def cost_summary(rows):
    known = 0
    unknown = 0
    for row in rows:
        cost = row.get("costMicros")
        if cost is None or row.get("costStatus") == "unknown":
            unknown += 1
        elif isinstance(cost, bool) or not isinstance(cost, int) or cost < 0:
            raise ValueError("invalid cost")
        else:
            known += cost
    return {"knownCostMicros": known, "unknownCalls": unknown,
            "totalCostMicros": known if unknown == 0 else None}
