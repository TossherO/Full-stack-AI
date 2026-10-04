"""Read actual installed AsyncPostgresSaver; never setup/resume/update a checkpoint.

Only private DSNs from the parent environment; task/thread IDs via stdin. No
credentials, prompts, source text, or serialized checkpoint values on stdout.
"""

import asyncio
import base64
import hashlib
import json
import os
import re
import sys
from dataclasses import asdict, is_dataclass
from datetime import date, datetime
from uuid import UUID

import psycopg
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from psycopg.rows import dict_row


def safe_value(value):
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, bytes):
        return {"bytes": base64.b64encode(value).decode("ascii")}
    if isinstance(value, (datetime, date, UUID)):
        return str(value)
    if is_dataclass(value):
        return safe_value(asdict(value))
    if isinstance(value, dict):
        return {str(key): safe_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [safe_value(item) for item in value]
    raise ValueError("unexpected checkpoint value type")


def digest(value):
    return hashlib.sha256(
        json.dumps(
            safe_value(value), ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode()
    ).hexdigest()


async def inspect(dsn, specification):
    mode = specification["implementation"]
    schema = f"ai_checkpoint_{mode}"
    options = f"-c search_path={schema},pg_catalog -c default_transaction_read_only=on -c statement_timeout=5000 -c timezone=UTC"
    async with await psycopg.AsyncConnection.connect(
        dsn, autocommit=True, row_factory=dict_row, prepare_threshold=0, options=options
    ) as connection:
        saver = AsyncPostgresSaver(
            connection,
            serde=JsonPlusSerializer(
                pickle_fallback=False,
                allowed_json_modules=None,
                allowed_msgpack_modules=None,
            ),
        )
        records = []
        for thread in specification["threads"]:
            value = await saver.aget_tuple({"configurable": {"thread_id": thread}})
            if value is None:
                raise ValueError("expected persisted checkpoint absent")
            interrupts = [
                write for write in value.pending_writes if write[1] == "__interrupt__"
            ]
            if thread in specification["waitingThreads"] and not interrupts:
                raise ValueError(
                    "waiting approval interrupt was not readable by real saver"
                )
            records.append(
                {
                    "thread": thread,
                    "checkpointId": value.checkpoint["id"],
                    "tupleHash": digest(
                        {
                            "checkpoint": value.checkpoint,
                            "metadata": value.metadata,
                            "writes": value.pending_writes,
                            "parent": value.parent_config,
                        }
                    ),
                    "interruptCount": len(interrupts),
                }
            )
        async with connection.cursor() as cursor:
            await cursor.execute(
                "SELECT call_id,reservation_id,run_id,task_id,input_hash,started_at FROM ai_call_consumptions WHERE task_id=ANY(%s::uuid[]) ORDER BY call_id",
                (specification["taskIds"],),
            )
            consumption = await cursor.fetchall()
        return {
            "records": records,
            "consumptionHash": digest(consumption),
            "consumptionCount": len(consumption),
        }


async def main():
    specification = json.loads(sys.stdin.read(128 * 1024))
    if specification.get("implementation") not in {"learner", "reference"}:
        raise ValueError("invalid mode")
    threads = specification.get("threads", [])
    if not 3 <= len(threads) <= 16 or any(
        not re.fullmatch(r"rd:test:(learner|reference):ai:[a-f0-9-]{36}", thread)
        for thread in threads
    ):
        raise ValueError("invalid thread scope")
    if any(str(UUID(task)) != task for task in specification["taskIds"]):
        raise ValueError("invalid task UUID")
    source = await inspect(os.environ["OPS_SOURCE_CHECKPOINT_DSN"], specification)
    restored = await inspect(os.environ["OPS_RESTORE_READER_DSN"], specification)
    if source != restored:
        raise ValueError("real saver / consumption state differs")
    print(
        json.dumps(
            {
                "actualPostgresSaver": True,
                "checkpointTuplesEqual": True,
                "threadsRead": len(source["records"]),
                "waitingInterruptsRead": sum(
                    r["interruptCount"]
                    for r in source["records"]
                    if r["thread"] in specification["waitingThreads"]
                ),
                "consumptionCount": source["consumptionCount"],
                "consumptionsEqual": True,
                "automaticResumeAttempted": False,
            }
        )
    )


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception:  # noqa: BLE001 - CLI boundary must not expose private checkpoint/DSN exceptions.
        print(
            "OPS restore checkpoint inspection failed; private values were not printed.",
            file=sys.stderr,
        )
        raise SystemExit(1)
