"""A0 process boundary spike. Explicit test-only, no cleanup or model calls."""

import argparse
import asyncio
import json
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from psycopg import AsyncConnection
from psycopg.rows import dict_row

from researchdesk_ai.infrastructure.checkpoint import GuardedPostgresSaver, acquire_thread
from researchdesk_ai.infrastructure.config import Settings


class SpikeState(TypedDict):
    value: int


async def run(action, thread):
    settings = Settings.from_environment()
    if settings.target != "test" or settings.implementation != "reference" or not thread.startswith("spike-"):
        raise ValueError("spike only supports explicit test/reference generated threads")
    conn = await AsyncConnection.connect(
        settings.checkpoint_dsn, autocommit=True, prepare_threshold=0, row_factory=dict_row, connect_timeout=3
    )

    def guard():
        if conn.closed:
            raise RuntimeError("connection lost")

    try:
        if not await acquire_thread(conn, thread):
            raise RuntimeError("execution busy")
        saver = GuardedPostgresSaver(conn, guard)

        async def increment(state):
            return {"value": state["value"] + 1}

        async def await_approval(state):
            interrupt({"value": state["value"], "purpose": "A0"})
            return {"value": state["value"] + 1}

        graph = StateGraph(SpikeState)
        graph.add_node("increment", increment)
        graph.add_node("approval", await_approval)
        graph.add_edge(START, "increment")
        graph.add_edge("increment", "approval")
        graph.add_edge("approval", END)
        compiled = graph.compile(checkpointer=saver)
        config = {"configurable": {"thread_id": thread, "checkpoint_ns": ""}}
        if action == "before":
            output = await compiled.ainvoke({"value": 0}, config, durability="sync")
        else:
            snapshot = await compiled.aget_state(config)
            if snapshot.values.get("value") != 1 or not snapshot.tasks:
                raise RuntimeError("persisted interrupt missing")
            output = await compiled.ainvoke(Command(resume={"approved": True}), config, durability="sync")
        print(
            json.dumps(
                {"action": action, "value": output["value"], "interrupted": bool(output.get("__interrupt__"))}
            )
        )
    finally:
        await conn.close()


def main():
    parser = argparse.ArgumentParser(description="Test-only guarded PostgreSQL process restart spike")
    parser.add_argument("--action", choices=["before", "after"], required=True)
    parser.add_argument("--thread", required=True)
    args = parser.parse_args()
    try:
        asyncio.run(run(args.action, args.thread))
    except Exception:
        print(json.dumps({"error": "A0_SPIKE_FAILED"}))
        raise SystemExit(1)


if __name__ == "__main__":
    main()
