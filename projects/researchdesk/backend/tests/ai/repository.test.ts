import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { createPool } from "../../src/infrastructure/database.js";
import { assertTestDatabase } from "../../src/infrastructure/migrations.js";
import { testConfiguration } from "../helpers.js";
import {
  ReferenceAiRepository,
  mockEmbedding,
} from "../../src/ai/reference/repository.js";
import { LearnerAiRepository } from "../../src/ai/learner/repository.js";
import { defaultConfig } from "../../src/ai/contracts/index.js";
import type {
  AiRepository,
  AiClaim,
  InternalRun,
  AiTaskInput,
  AiModelOutput,
} from "../../src/ai/contracts/index.js";
const mode = process.env.AI_IMPLEMENTATION ?? "learner";
if (!["learner", "reference"].includes(mode))
  throw new Error("AI_IMPLEMENTATION仅允许learner/reference");
describe(`${mode} AI real PG (random fixtures, no course reset)`, () => {
  let pool: Pool, migration: Pool, repo: AiRepository;
  const alice = randomUUID(),
    bob = randomUUID(),
    prefix = `ai-${randomUUID().slice(0, 12)}`;
  const taskIds: string[] = [];
  beforeAll(async () => {
    const cfg = testConfiguration();
    pool = createPool(cfg.databaseUrl);
    migration = createPool(cfg.migrationUrl);
    await assertTestDatabase(migration);
    expect(
      (await pool.query("SELECT to_regclass('public.ai_tasks') AS t")).rows[0]
        .t,
    ).not.toBeNull();
    await migration.query(
      "INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)",
      [alice, `${prefix}-a`, "synthetic-unused-hash", bob, `${prefix}-b`],
    );
    repo =
      mode === "reference"
        ? new ReferenceAiRepository(pool, "reference", "test", alice)
        : new LearnerAiRepository(pool, "learner", "test");
  });
  afterAll(async () => {
    if (migration) {
      try {
        await migration.query("BEGIN");
        await migration.query(
          "DELETE FROM ai_document_flags WHERE owner_id=ANY($1::uuid[])",
          [[alice, bob]],
        );
        await migration.query(
          "UPDATE ai_tasks SET resume_approval_id=NULL WHERE owner_id=ANY($1::uuid[])",
          [[alice, bob]],
        );
        await migration.query(
          "DELETE FROM ai_approvals WHERE owner_id=ANY($1::uuid[])",
          [[alice, bob]],
        );
        await migration.query(
          "DELETE FROM ai_tasks WHERE owner_id=ANY($1::uuid[])",
          [[alice, bob]],
        );
        await migration.query(
          "DELETE FROM documents WHERE owner_id=ANY($1::uuid[])",
          [[alice, bob]],
        );
        await migration.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [
          [alice, bob],
        ]);
        await migration.query("COMMIT");
      } catch (e) {
        await migration.query("ROLLBACK");
        throw e;
      } finally {
        await migration.end();
      }
    }
    if (pool) await pool.end();
  });
  const key = () => `ai_test_${randomUUID()}`;
  async function input(
    operation: AiTaskInput["operation"] = "answer",
    owner = alice,
  ): Promise<AiTaskInput> {
    const id = randomUUID();
    await pool.query(
      "INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5)",
      [
        id,
        owner,
        "中文合成资料",
        "https://example.invalid/ai",
        "甲😀\r\n研究结论：检索需要权限过滤和版本快照。资料只用于本地离线测试。",
      ],
    );
    return {
      operation,
      question: "检索需要什么？",
      sources: [{ documentId: id, expectedVersion: 1 }],
      config: defaultConfig,
    };
  }
  async function task(operation: AiTaskInput["operation"] = "answer") {
    const i = await input(operation),
      a = await repo.createTask(alice, i, key());
    taskIds.push(a.taskId);
    return { input: i, id: a.taskId };
  }
  async function claim(operation: AiTaskInput["operation"] = "answer") {
    const t = await task(operation),
      c = (await repo.claimTask(t.id, 1, 15000))!;
    expect(c).not.toBeNull();
    return c;
  }
  function output(c: AiClaim): AiModelOutput {
    if (c.grant.operation === "archive_proposal")
      return {
        operation: "archive_proposal",
        targets: c.sources.map((s) => ({
          documentId: s.documentId,
          expectedVersion: s.documentVersion,
        })),
        rationale: "仅从AI资料库逻辑归档，不删除资料。",
      };
    const s = c.sources[0]!,
      ch = s.chunks[0]!;
    return {
      operation: c.grant.operation,
      answer: "检索需要权限过滤和版本快照。",
      insufficientEvidence: false,
      citations: [
        {
          sourceVersionId: s.sourceVersionId,
          chunkId: ch.chunkId,
          documentId: s.documentId,
          documentVersion: s.documentVersion,
          start: ch.start,
          end: ch.end,
          quote: ch.text,
        },
      ],
    };
  }
  function run(
    c: AiClaim,
    status: InternalRun["status"] = "succeeded",
  ): InternalRun {
    return {
      runId: c.grant.runId,
      status,
      phase: status === "waiting_approval" ? "approval" : "return",
      revision: 4,
      pendingCall: null,
      result: output(c),
      error: null,
      usage: { inputTokens: 12, outputTokens: 20 },
      stopped: true,
    };
  }
  it("app can AI DML but not users/DDL and test target checked", async () => {
    await expect(
      pool.query("UPDATE users SET username=username WHERE id=$1", [alice]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      pool.query("CREATE TABLE public.ai_forbidden_ddl(x int)"),
    ).rejects.toMatchObject({ code: "42501" });
    expect(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM ai_tasks WHERE owner_id=$1",
          [alice],
        )
      ).rows[0].n,
    ).toBe(0);
  });
  it("10 same-key submissions atomic deduplicate; different input409/foreign404", async () => {
    const i = await input(),
      k = key(),
      all = await Promise.all(
        Array.from({ length: 10 }, () => repo.createTask(alice, i, k)),
      );
    expect(new Set(all.map((a) => a.taskId)).size).toBe(1);
    await expect(
      repo.createTask(alice, { ...i, question: "不同问题" }, k),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    await expect(repo.createTask(bob, i, key())).rejects.toMatchObject({
      status: 404,
    });
    expect(await repo.getTask(bob, all[0]!.taskId)).toBeNull();
  });
  it("immutable snapshots/input/checkpoint identifiers and old Document DTO unchanged", async () => {
    const c = await claim();
    await expect(
      pool.query(
        "UPDATE ai_source_versions SET content='changed' WHERE id=$1",
        [c.sources[0]!.sourceVersionId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      pool.query("UPDATE ai_tasks SET question='changed' WHERE id=$1", [
        c.grant.taskId,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
    expect(c.grant.threadId).toContain(
      `rd:test:reference:ai:${c.grant.taskId}`,
    );
    await expect(
      pool.query("UPDATE ai_chunks SET text=text WHERE source_version_id=$1", [
        c.sources[0]!.sourceVersionId,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });
  it("10 deliveries claim at most one and result/status commit once", async () => {
    const t = await task(),
      claims = await Promise.all(
        Array.from({ length: 10 }, () => repo.claimTask(t.id, 1, 15000)),
      ),
      live = claims.filter((v): v is AiClaim => v !== null);
    expect(live).toHaveLength(1);
    const c = live[0]!;
    expect(await repo.complete(c, run(c))).toBe(true);
    expect(await repo.complete(c, run(c))).toBe(false);
    expect((await repo.getTask(alice, t.id))?.status).toBe("succeeded");
    expect((await repo.getResult(alice, t.id))?.output.operation).toBe(
      "answer",
    );
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
          [t.id],
        )
      ).rows[0].n,
    ).toBe(1);
    expect(await repo.getResult(bob, t.id)).toBeNull();
  });
  it("SSE DTO stages/revisions progress without internal IDs", async () => {
    const c = await claim(),
      before = (await repo.getTask(alice, c.grant.taskId))!;
    expect(
      await repo.recordProgress(c, {
        ...run(c),
        status: "running",
        phase: "generate",
        stopped: false,
      }),
    ).toBe(true);
    const after = (await repo.getTask(alice, c.grant.taskId))!;
    expect(after.phase).toBe("generate");
    expect(after.revision).toBeGreaterThan(before.revision);
    expect("threadId" in after).toBe(false);
    expect("fence" in after).toBe(false);
  });
  it("lease loss new generation prevents old renew/progress/complete", async () => {
    const c = await claim();
    await pool.query(
      "UPDATE ai_tasks SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [c.grant.taskId],
    );
    await repo.recover();
    const t = (await repo.getTask(alice, c.grant.taskId))!,
      next = (await repo.claimTask(t.id, t.generation, 15000))!;
    expect(next.grant.fence).toBeGreaterThan(c.grant.fence);
    expect(await repo.renew(c, 15000)).toBeNull();
    expect(await repo.complete(c, run(c))).toBe(false);
    expect(await repo.recordProgress(c, run(c))).toBe(false);
    expect(await repo.complete(next, run(next))).toBe(true);
  });
  it("cancel commits first: late complete denied; repeated cancel and matching ACK", async () => {
    const c = await claim(),
      a = await repo.cancelTask(alice, c.grant.taskId),
      b = await repo.cancelTask(alice, c.grant.taskId);
    expect(a?.status).toBe("cancel_requested");
    expect(b?.cancelEpoch).toBe(a?.cancelEpoch);
    expect(await repo.complete(c, run(c))).toBe(false);
    expect(
      await repo.reserveCall(c, {
        callId: randomUUID(),
        inputHash: "a".repeat(64),
        kind: "generation",
        maxOutputTokens: 1024,
      }),
    ).toBeNull();
    expect(await repo.confirmCancelled(c, "ack")).toBe(true);
    expect((await repo.getTask(alice, c.grant.taskId))?.stopReason).toBe("ack");
    expect(await repo.cancelTask(bob, c.grant.taskId)).toBeNull();
  });
  it("complete commits first: cancel returns completed, never removes result", async () => {
    const c = await claim();
    await repo.complete(c, run(c));
    expect((await repo.cancelTask(alice, c.grant.taskId))?.status).toBe(
      "succeeded",
    );
    expect((await repo.getResult(alice, c.grant.taskId))?.taskId).toBe(
      c.grant.taskId,
    );
  });
  it("queued no executor cancellation immediate; offline executor bounded fencing", async () => {
    const t = await task();
    expect((await repo.cancelTask(alice, t.id))?.status).toBe("cancelled");
    const c = await claim();
    await repo.cancelTask(alice, c.grant.taskId);
    await pool.query(
      "UPDATE ai_tasks SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
      [c.grant.taskId],
    );
    await repo.recover();
    expect((await repo.getTask(alice, c.grant.taskId))?.stopReason).toBe(
      "deadline_fenced",
    );
    expect(await repo.complete(c, run(c))).toBe(false);
  });
  it("invalid quote/foreign source/bad answer roll back result and remain running", async () => {
    const c = await claim(),
      base = run(c),
      out = base.result!;
    if (out.operation === "archive_proposal")
      throw new Error("wrong operation");
    for (const altered of [
      { ...out, citations: [{ ...out.citations[0]!, quote: "伪造" }] },
      {
        ...out,
        citations: [{ ...out.citations[0]!, sourceVersionId: randomUUID() }],
      },
      { ...out, answer: "" },
    ])
      await expect(
        repo.complete(c, { ...base, result: altered }),
      ).rejects.toMatchObject({ status: 409 });
    expect((await repo.getTask(alice, c.grant.taskId))?.status).toBe("running");
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
          [c.grant.taskId],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(await repo.complete(c, base)).toBe(true);
  });
  it("source versions readable after update but old-input business complete rejects fresh version", async () => {
    const c = await claim();
    await pool.query("UPDATE documents SET title='更新' WHERE id=$1", [
      c.sources[0]!.documentId,
    ]);
    expect(
      (await repo.getSource(alice, c.sources[0]!.sourceVersionId))
        ?.currentVersion,
    ).toBe(2);
    expect(
      (await repo.getSource(alice, c.sources[0]!.sourceVersionId))
        ?.documentVersion,
    ).toBe(1);
    expect(await repo.getSource(bob, c.sources[0]!.sourceVersionId)).toBeNull();
    await expect(repo.complete(c, run(c))).rejects.toMatchObject({
      code: "SOURCE_VERSION_CHANGED",
    });
  });
  it("call permits atomic 20-way contention max3; duplicate idempotent, unknown retained", async () => {
    const c = await claim(),
      all = await Promise.allSettled(
        Array.from({ length: 20 }, () =>
          repo.reserveCall(c, {
            callId: randomUUID(),
            inputHash: "b".repeat(64),
            kind: "generation",
            maxOutputTokens: 1024,
          }),
        ),
      );
    expect(all.filter((x) => x.status === "fulfilled")).toHaveLength(3);
    expect(all.filter((x) => x.status === "rejected")).toHaveLength(17);
    const old = (
        await pool.query(
          "SELECT * FROM ai_call_reservations WHERE task_id=$1 LIMIT 1",
          [c.grant.taskId],
        )
      ).rows[0],
      again = await repo.reserveCall(c, {
        callId: old.call_id,
        inputHash: old.input_hash,
        kind: "generation",
        maxOutputTokens: 1024,
      });
    expect(again?.reservationId).toBe(old.id);
    await repo.fail(c, "MODEL_RESPONSE_LOST");
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_call_reservations WHERE task_id=$1 AND status='unknown'",
          [c.grant.taskId],
        )
      ).rows[0].n,
    ).toBe(3);
  });
  it("approval waits without lease, approve creates durable new generation, archive/result atomic once", async () => {
    const c = await claim("archive_proposal");
    expect(await repo.waitApproval(c, run(c, "waiting_approval"))).toBe(true);
    const a = (await repo.getApproval(alice, c.grant.taskId))!,
      before = (await repo.getTask(alice, c.grant.taskId))!;
    expect(before.status).toBe("waiting_approval");
    expect(
      (
        await pool.query("SELECT lease_until FROM ai_tasks WHERE id=$1", [
          before.id,
        ])
      ).rows[0].lease_until,
    ).toBeNull();
    const approved = (await repo.decideApproval(alice, before.id, {
      approvalId: a.id,
      expectedRevision: a.revision,
      decision: "approve",
    }))!;
    expect(approved.generation).toBe(2);
    expect(approved.status).toBe("queued");
    expect(
      await repo.decideApproval(alice, before.id, {
        approvalId: a.id,
        expectedRevision: a.revision,
        decision: "approve",
      }),
    ).toEqual(approved);
    await expect(
      repo.decideApproval(alice, before.id, {
        approvalId: a.id,
        expectedRevision: a.revision,
        decision: "reject",
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_DECISION_CONFLICT" });
    const next = (await repo.claimTask(before.id, 2, 15000))!;
    expect(next.grant.threadId).toBe(c.grant.threadId);
    expect(next.resume?.approvalId).toBe(a.id);
    expect(await repo.complete(next, run(next))).toBe(true);
    expect(await repo.complete(next, run(next))).toBe(false);
    expect((await repo.getApproval(alice, before.id))?.executed).toBe(true);
    expect(
      (
        await pool.query(
          "SELECT archived,revision FROM ai_document_flags WHERE document_id=$1",
          [c.sources[0]!.documentId],
        )
      ).rows[0],
    ).toEqual({ archived: true, revision: 1 });
    await expect(
      repo.createTask(
        alice,
        {
          operation: "answer",
          question: "归档后",
          sources: [
            { documentId: c.sources[0]!.documentId, expectedVersion: 1 },
          ],
        },
        key(),
      ),
    ).rejects.toMatchObject({ code: "SOURCE_VERSION_CHANGED" });
    expect(
      (await repo.getSource(alice, c.sources[0]!.sourceVersionId))
        ?.archivedFromAi,
    ).toBe(true);
  });
  it("approval rejects foreign/revision/changed target/expired/cancelled, reject mutates no flags", async () => {
    const c = await claim("archive_proposal");
    await repo.waitApproval(c, run(c, "waiting_approval"));
    const a = (await repo.getApproval(alice, c.grant.taskId))!;
    expect(
      await repo.decideApproval(bob, c.grant.taskId, {
        approvalId: a.id,
        expectedRevision: 1,
        decision: "approve",
      }),
    ).toBeNull();
    await expect(
      repo.decideApproval(alice, c.grant.taskId, {
        approvalId: a.id,
        expectedRevision: 2,
        decision: "approve",
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_REVISION_CONFLICT" });
    const rejected = await repo.decideApproval(alice, c.grant.taskId, {
      approvalId: a.id,
      expectedRevision: 1,
      decision: "reject",
    });
    expect(rejected?.stopReason).toBe("APPROVAL_REJECTED");
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_document_flags WHERE document_id=$1",
          [c.sources[0]!.documentId],
        )
      ).rows[0].n,
    ).toBe(0);
    const changed = await claim("archive_proposal");
    await repo.waitApproval(changed, run(changed, "waiting_approval"));
    const ca = (await repo.getApproval(alice, changed.grant.taskId))!;
    await pool.query(
      "UPDATE documents SET content=content||'更新' WHERE id=$1",
      [changed.sources[0]!.documentId],
    );
    await expect(
      repo.decideApproval(alice, changed.grant.taskId, {
        approvalId: ca.id,
        expectedRevision: 1,
        decision: "approve",
      }),
    ).rejects.toMatchObject({ code: "SOURCE_VERSION_CHANGED" });
    const expired = await claim("archive_proposal");
    await repo.waitApproval(expired, run(expired, "waiting_approval"));
    const ea = (await repo.getApproval(alice, expired.grant.taskId))!;
    await pool.query(
      "UPDATE ai_approvals SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",
      [ea.id],
    );
    await expect(
      repo.decideApproval(alice, expired.grant.taskId, {
        approvalId: ea.id,
        expectedRevision: 1,
        decision: "approve",
      }),
    ).rejects.toMatchObject({ code: "APPROVAL_EXPIRED" });
    await repo.recover();
    expect((await repo.getTask(alice, expired.grant.taskId))?.status).toBe(
      "failed",
    );
  });
  it("outbox token stale rejected, stable jobId, queued sent-without-execution recovered", async () => {
    const t = await task(),
      all = await repo.claimDispatch(4, 15000);
    let d = all.find((v) => v.taskId === t.id);
    while (!d) {
      for (const c of all) await repo.markDispatched(c);
      const next = await repo.claimDispatch(4, 15000);
      if (!next.length) throw new Error("task absent");
      d = next.find((v) => v.taskId === t.id);
      all.splice(0, all.length, ...next);
    }
    expect(d.jobId).toBe(`ai-${t.id}-g1`);
    expect(
      await repo.markDispatched({ ...d, dispatchToken: randomUUID() }),
    ).toBe(false);
    expect(await repo.markDispatched(d)).toBe(true);
    await pool.query(
      "UPDATE ai_tasks SET updated_at=clock_timestamp()-interval '61 seconds' WHERE id=$1",
      [t.id],
    );
    await repo.recover();
    expect((await repo.getTask(alice, t.id))?.generation).toBe(2);
    await repo.recover();
    expect((await repo.getTask(alice, t.id))?.generation).toBe(2);
  });
  it("true pgvector exact cast prefilters owner/version/flags and PostgreSQL persists float8 array", async () => {
    if (mode !== "reference") {
      await repo.getTask(alice, randomUUID());
      return;
    }
    const c = await claim(),
      ref = repo as ReferenceAiRepository,
      rank = await ref.exactVectorCandidates(c, mockEmbedding(c.question));
    expect(rank).toHaveLength(1);
    expect(rank[0].id).toBe(c.sources[0]!.chunks[0]!.chunkId);
    expect(Number.isFinite(Number(rank[0].distance))).toBe(true);
    const type = (
      await pool.query(
        "SELECT pg_typeof(embedding)::text AS t FROM ai_chunks WHERE id=$1",
        [rank[0].id],
      )
    ).rows[0].t;
    expect(type).toBe("double precision[]");
    expect(
      (
        await pool.query(
          "SELECT extversion FROM pg_extension WHERE extname='vector'",
        )
      ).rows[0].extversion,
    ).toBeTruthy();
  });
  it("document version commit barrier: final result waits on row lock then rejects changed input", async () => {
    const c = await claim(),
      blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT id FROM documents WHERE id=$1 FOR UPDATE", [
        c.sources[0]!.documentId,
      ]);
      let finished = false;
      const pending = repo.complete(c, run(c)).finally(() => {
        finished = true;
      });
      const assertion = expect(pending).rejects.toMatchObject({
        code: "SOURCE_VERSION_CHANGED",
      });
      await new Promise((r) => setTimeout(r, 80));
      expect(finished).toBe(false);
      await blocker.query(
        "UPDATE documents SET content=content||'并发修改' WHERE id=$1",
        [c.sources[0]!.documentId],
      );
      await blocker.query("COMMIT");
      await assertion;
      expect(
        (
          await pool.query(
            "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
            [c.grant.taskId],
          )
        ).rows[0].n,
      ).toBe(0);
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
  });
  it("two approved archive tasks same absent flag: exactly one transaction succeeds, no phantom double archive", async () => {
    const i = await input("archive_proposal"),
      one = await repo.createTask(alice, i, key()),
      two = await repo.createTask(
        alice,
        { ...i, question: "另一份整理建议" },
        key(),
      );
    const initial = [
        (await repo.claimTask(one.taskId, 1, 15000))!,
        (await repo.claimTask(two.taskId, 1, 15000))!,
      ],
      next: AiClaim[] = [];
    for (const c of initial) {
      await repo.waitApproval(c, run(c, "waiting_approval"));
      const a = (await repo.getApproval(alice, c.grant.taskId))!;
      await repo.decideApproval(alice, c.grant.taskId, {
        approvalId: a.id,
        expectedRevision: 1,
        decision: "approve",
      });
      next.push((await repo.claimTask(c.grant.taskId, 2, 15000))!);
    }
    const results = await Promise.allSettled(
      next.map((c) => repo.complete(c, run(c))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      results
        .filter((r) => r.status === "rejected")
        .map((r) => (r as PromiseRejectedResult).reason.code),
    ).toEqual(["SOURCE_VERSION_CHANGED"]);
    expect(
      (
        await pool.query(
          "SELECT revision FROM ai_document_flags WHERE document_id=$1",
          [i.sources[0]!.documentId],
        )
      ).rows[0].revision,
    ).toBe(1);
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_results WHERE task_id=ANY($1::uuid[])",
          [[one.taskId, two.taskId]],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it("deleted member of multi-source snapshot cannot silently shrink requested context", async () => {
    const a = await input(),
      b = await input(),
      created = await repo.createTask(
        alice,
        { ...a, sources: [...a.sources, ...b.sources] },
        key(),
      );
    await pool.query("DELETE FROM documents WHERE id=$1", [
      b.sources[0]!.documentId,
    ]);
    expect(await repo.claimTask(created.taskId, 1, 15000)).toBeNull();
    expect((await repo.getTask(alice, created.taskId))?.error?.code).toBe(
      "SOURCE_PERMISSION_CHANGED",
    );
  });
  it("short lease expires while final result waits on source lock: no success or result", async () => {
    const t = await task(),
      c = (await repo.claimTask(t.id, 1, 100))!,
      blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT id FROM documents WHERE id=$1 FOR UPDATE", [
        c.sources[0]!.documentId,
      ]);
      const pending = repo.complete(c, run(c));
      await new Promise((r) => setTimeout(r, 150));
      await blocker.query("COMMIT");
      expect(await pending).toBe(false);
      expect(
        (
          await pool.query(
            "SELECT count(*)::int n FROM ai_results WHERE task_id=$1",
            [t.id],
          )
        ).rows[0].n,
      ).toBe(0);
      expect((await repo.getTask(alice, t.id))?.status).toBe("running");
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
  });
  it("short lease expires while approval pause waits on source lock: no ticket or waiting state", async () => {
    const t = await task("archive_proposal"),
      c = (await repo.claimTask(t.id, 1, 100))!,
      blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT id FROM documents WHERE id=$1 FOR UPDATE", [
        c.sources[0]!.documentId,
      ]);
      const pending = repo.waitApproval(c, run(c, "waiting_approval"));
      await new Promise((r) => setTimeout(r, 150));
      await blocker.query("COMMIT");
      expect(await pending).toBe(false);
      expect(
        (
          await pool.query(
            "SELECT count(*)::int n FROM ai_approvals WHERE task_id=$1",
            [t.id],
          )
        ).rows[0].n,
      ).toBe(0);
      expect((await repo.getTask(alice, t.id))?.status).toBe("running");
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
  });
  it("reject remains possible after target version changed; approval expiry after row lock never queues", async () => {
    const c = await claim("archive_proposal");
    await repo.waitApproval(c, run(c, "waiting_approval"));
    const a = (await repo.getApproval(alice, c.grant.taskId))!;
    await pool.query("UPDATE documents SET title='批准前更新' WHERE id=$1", [
      c.sources[0]!.documentId,
    ]);
    expect(
      (
        await repo.decideApproval(alice, c.grant.taskId, {
          approvalId: a.id,
          expectedRevision: 1,
          decision: "reject",
        })
      )?.status,
    ).toBe("cancelled");
    const d = await claim("archive_proposal");
    await repo.waitApproval(d, run(d, "waiting_approval"));
    const da = (await repo.getApproval(alice, d.grant.taskId))!;
    const blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT id FROM documents WHERE id=$1 FOR UPDATE", [
        d.sources[0]!.documentId,
      ]);
      await pool.query(
        "UPDATE ai_approvals SET expires_at=clock_timestamp()+interval '100 milliseconds' WHERE id=$1",
        [da.id],
      );
      const pending = repo.decideApproval(alice, d.grant.taskId, {
        approvalId: da.id,
        expectedRevision: 1,
        decision: "approve",
      });
      const assertion = expect(pending).rejects.toMatchObject({
        code: "APPROVAL_EXPIRED",
      });
      await new Promise((r) => setTimeout(r, 150));
      await blocker.query("COMMIT");
      await assertion;
      expect((await repo.getTask(alice, d.grant.taskId))?.status).toBe(
        "waiting_approval",
      );
      expect(
        (await repo.getApproval(alice, d.grant.taskId))?.decision,
      ).toBeNull();
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
    }
  });
  it("EXECUTION_BUSY requeues with fence/generation and5s backoff without consuming attempt or call allowance", async () => {
    const c = await claim();
    expect(await repo.retryBusy(c)).toBe(true);
    const r = (
      await pool.query("SELECT * FROM ai_tasks WHERE id=$1", [c.grant.taskId])
    ).rows[0];
    expect(r.status).toBe("queued");
    expect(r.generation).toBe(2);
    expect(Number(r.fence)).toBeGreaterThan(c.grant.fence);
    expect(r.attempts).toBe(0);
    expect(new Date(r.dispatch_due).getTime() - Date.now()).toBeGreaterThan(
      4000,
    );
    expect(await repo.retryBusy(c)).toBe(false);
    expect(
      (
        await pool.query(
          "SELECT count(*)::int n FROM ai_call_reservations WHERE task_id=$1",
          [c.grant.taskId],
        )
      ).rows[0].n,
    ).toBe(0);
    expect(await repo.complete(c, run(c))).toBe(false);
  });
  it("pgvector zero query/source distances are excluded, never interpreted as semantic score", async () => {
    if (mode !== "reference") {
      await repo.getTask(alice, randomUUID());
      return;
    }
    const c = await claim(),
      ref = repo as ReferenceAiRepository;
    expect(await ref.exactVectorCandidates(c, Array(32).fill(0))).toEqual([]);
    const doc = randomUUID();
    await pool.query(
      "INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5)",
      [doc, alice, "零向量例子", "https://example.invalid/zero", "单"],
    );
    const accepted = await repo.createTask(
        alice,
        {
          operation: "answer",
          question: "测试",
          sources: [{ documentId: doc, expectedVersion: 1 }],
        },
        key(),
      ),
      zero = (await repo.claimTask(accepted.taskId, 1, 15000))!;
    expect(
      await ref.exactVectorCandidates(zero, mockEmbedding("测试")),
    ).toEqual([]);
  });
});
