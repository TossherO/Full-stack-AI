from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt


class GraphState(TypedDict, total=False):
    inputHash: str
    retrieved: list[dict]
    raw: str
    output: dict
    approval: dict


def build_graph(runtime, saver):
    """One bounded graph. Runtime callbacks carry current execution, never persisted credentials."""

    async def retrieve(state):
        runtime.check()
        await runtime.set_phase("retrieve")
        retrieved = runtime.retrieve(
            runtime.request.question, runtime.request.sources, runtime.request.config.topK
        )
        if runtime.request.grant.operation == "summary":
            # Cover every authorized document, not the first five global chunks.
            # This is a bounded per-document extractive preview, never a full-text semantic summary.
            retrieved = [
                {"source": s.model_dump(), "chunk": s.chunks[0].model_dump(), "lexicalMatches": 0}
                for s in runtime.request.sources
            ]
        return {"retrieved": retrieved, "inputHash": runtime.request.grant.inputHash}

    async def generate(state):
        runtime.check()
        await runtime.set_phase("generate")
        raw = await runtime.generate(state.get("retrieved", []))
        return {"raw": raw}

    async def validate(state):
        runtime.check()
        await runtime.set_phase("validate")
        output = runtime.validate_output(
            state["raw"], runtime.request.grant.operation, runtime.request.sources
        )
        return {"output": output.model_dump()}

    async def approval(state):
        runtime.check()
        await runtime.set_phase("approval")
        if runtime.request.grant.operation == "archive_proposal":
            # No mutation before or after interrupt. Node alone validates/executes the action.
            decision = interrupt({"kind": "archive_ai_documents", "output": state["output"]})
            if not isinstance(decision, dict) or decision.get("decision") != "approve":
                raise ValueError("approval resume required")
            return {"approval": decision}
        return {}

    async def finish(state):
        runtime.check()
        await runtime.set_phase("return")
        return {}

    graph = StateGraph(GraphState)
    for name, node in (
        ("retrieve", retrieve),
        ("generate", generate),
        ("validate", validate),
        ("approval", approval),
        ("return", finish),
    ):
        graph.add_node(name, node)
    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "generate")
    graph.add_edge("generate", "validate")
    graph.add_edge("validate", "approval")
    graph.add_edge("approval", "return")
    graph.add_edge("return", END)
    return graph.compile(checkpointer=saver)
