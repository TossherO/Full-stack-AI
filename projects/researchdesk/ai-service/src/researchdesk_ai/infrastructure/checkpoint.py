"""Small fixed-version safety wrapper, not a forked checkpoint engine.

All advisory lock, checkpoint, partial-write and call-ledger SQL uses ONE
AsyncConnection. There is no connection pool, reconnect, or pipeline. Checks
run after acquiring the saver lock and immediately before every SQL dispatch.
Cancellation acknowledgment is issued only after the run and writes stop.
"""

import asyncio
from contextlib import asynccontextmanager
from typing import Callable

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from psycopg.rows import dict_row


class ExecutionRevoked(Exception):
    pass


class GuardedCursor:
    def __init__(self, cursor, check: Callable[[], None], before_write=None):
        self.cursor, self.check, self.before_write = cursor, check, before_write

    @staticmethod
    def is_write(query) -> bool:
        text = str(query).lstrip().upper()
        return text.startswith(("INSERT", "UPDATE", "DELETE", "WITH", "CREATE", "ALTER", "DROP"))

    async def execute(self, query, params=None, **kwargs):
        if self.is_write(query) and self.before_write is not None:
            # Test barrier is before, not after, the final execution qualification check.
            await self.before_write(str(query))
        self.check()
        await self.cursor.execute(query, params, **kwargs)
        return self

    async def executemany(self, query, params_seq, **kwargs):
        # Avoid executemany/pipeline queuing stale writes behind the last grant check.
        for params in params_seq:
            await self.execute(query, params, **kwargs)
        return self

    def __getattr__(self, name):
        return getattr(self.cursor, name)

    def __aiter__(self):
        return self.cursor.__aiter__()


class GuardedPostgresSaver(AsyncPostgresSaver):
    def __init__(self, conn, check: Callable[[], None], before_write=None):
        # JsonPlus never falls back to pickle. State is primitives/JSON dictionaries.
        super().__init__(
            conn,
            serde=JsonPlusSerializer(
                pickle_fallback=False, allowed_json_modules=None, allowed_msgpack_modules=None
            ),
        )
        self.check = check
        self.before_write = before_write
        self.closing = False
        self.inflight: set[asyncio.Task] = set()

    def start_closing(self):
        self.closing = True

    async def drain(self, timeout=3):
        tasks = [task for task in self.inflight if task is not asyncio.current_task()]
        if not tasks:
            return
        waiting = asyncio.gather(*tasks, return_exceptions=True)
        # Shield SQL cleanup from a second shutdown/cancel request. A timeout is not a stop ACK.
        await asyncio.wait_for(asyncio.shield(waiting), timeout=timeout)

    @asynccontextmanager
    async def _cursor(self, *, pipeline: bool = False):
        if self.closing:
            raise ExecutionRevoked()
        task = asyncio.current_task()
        self.inflight.add(task)
        try:
            async with self.lock:
                if self.closing:
                    raise ExecutionRevoked()
                self.check()
                # Keep multi-statement checkpoint writes atomic without a pipeline.
                async with (
                    self.conn.transaction(),
                    self.conn.cursor(binary=True, row_factory=dict_row) as cursor,
                ):
                    yield GuardedCursor(cursor, self.check, self.before_write)
                    self.check()  # Includes transaction commit boundary, not only SQL submission.
        finally:
            self.inflight.discard(task)

    async def setup(self):
        raise PermissionError("runtime cannot set up checkpoint schema")

    async def adelete_thread(self, thread_id):
        raise PermissionError("runtime cannot delete persisted checkpoint history")


async def acquire_thread(conn, thread_id: str) -> bool:
    async with conn.cursor() as cursor:
        await cursor.execute("SELECT pg_try_advisory_lock(hashtextextended(%s, 0)) AS acquired", (thread_id,))
        row = await cursor.fetchone()
        return bool(row["acquired"])


async def release_thread(conn, thread_id: str):
    if not conn.closed:
        async with conn.cursor() as cursor:
            await cursor.execute("SELECT pg_advisory_unlock(hashtextextended(%s, 0))", (thread_id,))
