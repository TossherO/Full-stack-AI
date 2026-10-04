import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { createPool } from "../../src/infrastructure/database.js";
import { assertTestDatabase } from "../../src/infrastructure/migrations.js";
import { testConfiguration } from "../helpers.js";
import { loadDataEnvironment } from "../../src/data/infrastructure/runtime.js";
import { ReferenceAiRepository } from "../../src/ai/reference/repository.js";
import { LearnerAiRepository } from "../../src/ai/learner/repository.js";
import {
  createAiProducer,
  createAiWorker,
} from "../../src/ai/infrastructure/queue.js";
import { executeAiTask } from "../../src/ai/worker.js";
import { dispatchAiOnce } from "../../src/ai/dispatcher.js";
import type {
  AiClaim,
  AiRepository,
  ExecutionGrant,
  InternalRun,
} from "../../src/ai/contracts/index.js";
const mode = process.env.AI_IMPLEMENTATION ?? "learner";
/** Python replacement for Node orchestration unit boundary only; real HTTP tested separately. */
class ProtocolFixtureClient {
  readonly runs = new Map<string, InternalRun>();
  starts = 0;
  permits = 0;
  badQuote = false;
  async start(c: AiClaim) {
    this.starts++;
    const s = c.sources[0]!,
      ch = s.chunks[0]!;
    const run: InternalRun = {
      runId: c.grant.runId,
      status: "waiting_call",
      phase: "generate",
      revision: 2,
      pendingCall: {
        callId: randomUUID(),
        inputHash: "b".repeat(64),
        kind: "generation",
        maxOutputTokens: 1024,
      },
      result: {
        operation: "answer",
        answer: "本地fixture答案",
        insufficientEvidence: false,
        citations: [
          {
            sourceVersionId: s.sourceVersionId,
            chunkId: ch.chunkId,
            documentId: s.documentId,
            documentVersion: s.documentVersion,
            start: ch.start,
            end: ch.end,
            quote: this.badQuote ? "伪造引用" : ch.text,
          },
        ],
      },
      error: null,
      usage: { inputTokens: 12, outputTokens: 12 },
      stopped: false,
    };
    this.runs.set(run.runId, run);
    return run;
  }
  async status(id: string) {
    const r = this.runs.get(id);
    if (!r) throw new Error("unknown run");
    return r;
  }
  async lease(g: ExecutionGrant) {
    return this.status(g.runId);
  }
  async permit(
    g: ExecutionGrant,
    _pending: NonNullable<InternalRun["pendingCall"]>,
    _reservation: string,
  ) {
    this.permits++;
    const r = {
      ...(await this.status(g.runId)),
      status: "succeeded" as const,
      phase: "return" as const,
      revision: 4,
      pendingCall: null,
      stopped: true,
    };
    this.runs.set(g.runId, r);
    return r;
  }
  async cancel(c: AiClaim, _epoch: number) {
    const r = {
      ...(await this.status(c.grant.runId)),
      status: "cancelled" as const,
      stopped: true,
    };
    this.runs.set(r.runId, r);
    return r;
  }
}
describe(`${mode} AI worker/outbox + real Redis transport`, () => {
  const owner = randomUUID(),
    tag = `air-${randomUUID().slice(0, 12)}`;
  let pool: Pool, migrator: Pool, repo: AiRepository, queueUrl: string;
  beforeAll(async () => {
    const c = testConfiguration();
    pool = createPool(c.databaseUrl);
    migrator = createPool(c.migrationUrl);
    await assertTestDatabase(migrator);
    await migrator.query(
      "INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3)",
      [owner, tag, "synthetic-unused-hash"],
    );
    repo =
      mode === "reference"
        ? new ReferenceAiRepository(pool, "reference", "test", owner)
        : new LearnerAiRepository(pool, "learner", "test");
    queueUrl = (await loadDataEnvironment("test")).queueUrl;
  });
  afterAll(async () => {
    if (migrator) {
      try {
        await migrator.query("BEGIN");
        await migrator.query("DELETE FROM ai_tasks WHERE owner_id=$1", [owner]);
        await migrator.query("DELETE FROM documents WHERE owner_id=$1", [
          owner,
        ]);
        await migrator.query("DELETE FROM users WHERE id=$1", [owner]);
        await migrator.query("COMMIT");
      } catch (e) {
        await migrator.query("ROLLBACK");
        throw e;
      } finally {
        await migrator.end();
      }
    }
    await pool?.end();
  });
  async function task() {
    const doc = randomUUID();
    await pool.query(
      "INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5)",
      [
        doc,
        owner,
        "队列合成资料",
        "https://example.invalid/queue",
        "消息只含任务id和代次，不传资料正文或凭据。",
      ],
    );
    return repo.createTask(
      owner,
      {
        operation: "answer",
        question: "队列应该传什么？",
        sources: [{ documentId: doc, expectedVersion: 1 }],
      },
      `runtime_${randomUUID()}`,
    );
  }
  it("worker start→pendingCall→atomic permit→unique result, duplicate delivery skipped", async () => {
    const t = await task(),
      client = new ProtocolFixtureClient();
    expect(
      await executeAiTask(
        repo,
        client,
        { taskId: t.taskId, generation: 1 },
        { pollMs: 10 },
      ),
    ).toEqual({ succeeded: true });
    expect(client.starts).toBe(1);
    expect(client.permits).toBe(1);
    expect(
      await executeAiTask(repo, client, { taskId: t.taskId, generation: 1 }),
    ).toEqual({ skipped: true });
    expect(
      (
        await pool.query(
          "SELECT status FROM ai_call_reservations WHERE task_id=$1",
          [t.taskId],
        )
      ).rows[0].status,
    ).toBe("used");
  });
  it("invalid model citation fails safely after reserved call, no half result", async () => {
    const t = await task(),
      client = new ProtocolFixtureClient();
    client.badQuote = true;
    expect(
      await executeAiTask(
        repo,
        client,
        { taskId: t.taskId, generation: 1 },
        { pollMs: 10 },
      ),
    ).toEqual({ failed: true });
    expect((await repo.getTask(owner, t.taskId))?.status).toBe("failed");
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
          [t.taskId],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(
      (
        await pool.query(
          "SELECT status FROM ai_call_reservations WHERE task_id=$1",
          [t.taskId],
        )
      ).rows[0].status,
    ).toBe("unknown");
  });
  it("user cancel before pending permit requests matching execution ACK, no model reservation", async () => {
    const t = await task(),
      client = new ProtocolFixtureClient();
    await executeAiTask(
      repo,
      client,
      { taskId: t.taskId, generation: 1 },
      {
        pollMs: 10,
        barrier: async (stage) => {
          if (stage === "started") await repo.cancelTask(owner, t.taskId);
        },
      },
    );
    expect((await repo.getTask(owner, t.taskId))?.status).toBe("cancelled");
    expect((await repo.getTask(owner, t.taskId))?.stopReason).toBe("ack");
    expect(client.permits).toBe(0);
  });
  it("dispatch outage retains PG outbox, retry same generation stable jobId", async () => {
    const t = await task();
    const first = await dispatchAiOnce(repo, async () => {
      throw new Error("synthetic queue outage");
    });
    expect(first.sent).toBe(0);
    expect(
      (
        await pool.query("SELECT dispatch_state FROM ai_tasks WHERE id=$1", [
          t.taskId,
        ])
      ).rows[0].dispatch_state,
    ).toBe("pending");
    await pool.query(
      "UPDATE ai_tasks SET dispatch_due=clock_timestamp() WHERE id=$1",
      [t.taskId],
    );
    let jobId = "";
    expect(
      (
        await dispatchAiOnce(repo, async (c) => {
          jobId = c.jobId;
        })
      ).sent,
    ).toBe(1);
    expect(jobId).toBe(`ai-${t.taskId}-g1`);
  });
  it("real Redis two consumers/10 distinct duplicate deliveries execute one business task", async () => {
    const t = await task(),
      name = `test-ai-${randomUUID()}`,
      producer = await createAiProducer(queueUrl, "test", "reference", name),
      client = new ProtocolFixtureClient();
    let consumed = 0;
    const worker = await createAiWorker(
      queueUrl,
      "test",
      "reference",
      async (job) => {
        try {
          return await executeAiTask(repo, client, job.data, { pollMs: 10 });
        } finally {
          consumed++;
        }
      },
      { name, concurrency: 2 },
    );
    try {
      void worker.worker.run();
      await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          producer.queue.add(
            "ai-task",
            { taskId: t.taskId, generation: 1 },
            { jobId: `duplicate-${t.taskId}-${i}` },
          ),
        ),
      );
      const until = Date.now() + 10000;
      while (consumed < 10 && Date.now() < until)
        await new Promise((r) => setTimeout(r, 30));
      expect(consumed).toBe(10);
      expect(client.starts).toBe(1);
      expect((await repo.getTask(owner, t.taskId))?.status).toBe("succeeded");
      expect(
        (
          await pool.query(
            "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
            [t.taskId],
          )
        ).rows[0].n,
      ).toBe(1);
    } finally {
      await worker.close();
      if (producer.queue.name !== name || !name.startsWith("test-ai-"))
        throw new Error("queue scope mismatch");
      await producer.queue.obliterate({ force: true });
      await producer.close();
    }
  });
  it("20 rounds of 20 concurrent reservations each obey task3 and owner80 bounded allowance", async () => {
    for (let round = 0; round < 20; round++) {
      const t = await task(),
        claim = (await repo.claimTask(t.taskId, 1, 15000))!;
      const outcomes = await Promise.allSettled(
        Array.from({ length: 20 }, () =>
          repo.reserveCall(claim, {
            callId: randomUUID(),
            inputHash: "c".repeat(64),
            kind: "generation",
            maxOutputTokens: 1024,
          }),
        ),
      );
      expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(3);
      expect(outcomes.filter((o) => o.status === "rejected")).toHaveLength(17);
      await repo.fail(claim, "SYNTHETIC_BUDGET_TEST");
    }
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_call_reservations c JOIN ai_tasks t ON t.id=c.task_id WHERE t.owner_id=$1",
          [owner],
        )
      ).rows[0].n,
    ).toBe(63);
  });
  it("owner80 cap survives20 different tasks reserving concurrently; unknown reservations remain counted", async () => {
    const claims: AiClaim[] = [];
    for (let n = 0; n < 20; n++) {
      const t = await task();
      claims.push((await repo.claimTask(t.taskId, 1, 15000))!);
    }
    const outcomes = await Promise.allSettled(
      claims.map((c) =>
        repo.reserveCall(c, {
          callId: randomUUID(),
          inputHash: "d".repeat(64),
          kind: "generation",
          maxOutputTokens: 1024,
        }),
      ),
    );
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(17);
    expect(outcomes.filter((o) => o.status === "rejected")).toHaveLength(3);
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_call_reservations c JOIN ai_tasks t ON t.id=c.task_id WHERE t.owner_id=$1",
          [owner],
        )
      ).rows[0].n,
    ).toBe(80);
  });
});
