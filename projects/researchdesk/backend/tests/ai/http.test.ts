import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { Express } from "express";
import type { Server } from "node:http";
import { createPool } from "../../src/infrastructure/database.js";
import { assertTestDatabase } from "../../src/infrastructure/migrations.js";
import { hashPassword } from "../../src/infrastructure/password.js";
import { createApp } from "../../src/app.js";
import { PgRepository } from "../../src/reference/pg-repository.js";
import { createAiRouter } from "../../src/ai/router.js";
import { ReferenceAiRepository } from "../../src/ai/reference/repository.js";
import { LearnerAiRepository } from "../../src/ai/learner/repository.js";
import { testConfiguration } from "../helpers.js";
import type { AiRepository } from "../../src/ai/contracts/index.js";
import { rememberSession } from "../data/fixtures.js";
const mode = process.env.AI_IMPLEMENTATION ?? "learner";
describe(`${mode} AI authenticated HTTP (scoped synthetic owners)`, () => {
  const a = randomUUID(),
    b = randomUUID(),
    documentId = randomUUID(),
    password = "Synthetic-AI-test-2026!",
    tag = `aih-${randomUUID().slice(0, 12)}`;
  let pool: Pool,
    migrator: Pool,
    app: Express,
    appRuntime: ReturnType<typeof createApp>,
    repo: AiRepository,
    streams: ReturnType<typeof createAiRouter>;
  let alice: ReturnType<typeof request.agent>,
    bob: ReturnType<typeof request.agent>,
    csrfA: string,
    csrfB: string,
    cookieA: string;
  const origin = "http://127.0.0.1:5173";
  const observedSessions = new Set<string>();
  beforeAll(async () => {
    const cfg = testConfiguration();
    pool = createPool(cfg.databaseUrl);
    migrator = createPool(cfg.migrationUrl);
    await assertTestDatabase(migrator);
    const hash = await hashPassword(password);
    await migrator.query(
      "INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)",
      [a, `${tag}-a`, hash, b, `${tag}-b`],
    );
    await pool.query(
      "INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5)",
      [
        documentId,
        a,
        "HTTP合成资料",
        "https://example.invalid/ai",
        "权限过滤先于检索排序，原文引用绑定版本。",
      ],
    );
    repo =
      mode === "reference"
        ? new ReferenceAiRepository(pool, "reference", "test", a)
        : new LearnerAiRepository(pool, "learner", "test");
    streams = createAiRouter(repo);
    appRuntime = createApp({
      repository: new PgRepository(pool),
      pool,
      stage: "pg",
      implementation: mode as "reference" | "learner",
      sessionSecret: cfg.secret,
      appOrigin: origin,
      dummyHash: hash,
      aiRouter: streams.router,
    });
    app = appRuntime.app;
    alice = request.agent(app);
    bob = request.agent(app);
    for (const [client, username, which] of [
      [alice, `${tag}-a`, "a"],
      [bob, `${tag}-b`, "b"],
    ] as const) {
      const anonymous = await client.get("/api/auth/csrf");
      rememberSession(anonymous.headers, observedSessions);
      const token = anonymous.body.csrfToken;
      const result = await client
        .post("/api/auth/login")
        .set("Origin", origin)
        .set("X-CSRF-Token", token)
        .send({ username, password });
      expect(result.status).toBe(200);
      rememberSession(result.headers, observedSessions);
      if (which === "a") {
        csrfA = result.body.csrfToken;
        cookieA = (result.headers["set-cookie"] as unknown as string[])
          .map((v) => v.split(";")[0])
          .join("; ");
      } else csrfB = result.body.csrfToken;
    }
  });
  afterAll(async () => {
    streams?.closeAiStreams();
    await appRuntime?.close();
    if (migrator) {
      try {
        await migrator.query("BEGIN");
        await migrator.query(
          "DELETE FROM session WHERE sess->'passport'->>'user'=ANY($1::text[]) OR sid=ANY($2::text[])",
          [[a, b], [...observedSessions]],
        );
        await migrator.query(
          "DELETE FROM ai_document_flags WHERE owner_id=ANY($1::uuid[])",
          [[a, b]],
        );
        await migrator.query(
          "UPDATE ai_tasks SET resume_approval_id=NULL WHERE owner_id=ANY($1::uuid[])",
          [[a, b]],
        );
        await migrator.query(
          "DELETE FROM ai_approvals WHERE owner_id=ANY($1::uuid[])",
          [[a, b]],
        );
        await migrator.query(
          "DELETE FROM ai_tasks WHERE owner_id=ANY($1::uuid[])",
          [[a, b]],
        );
        await migrator.query(
          "DELETE FROM documents WHERE owner_id=ANY($1::uuid[])",
          [[a, b]],
        );
        await migrator.query("DELETE FROM users WHERE id=ANY($1::uuid[])", [
          [a, b],
        ]);
        await migrator.query("COMMIT");
      } catch (e) {
        await migrator.query("ROLLBACK");
        throw e;
      } finally {
        await migrator.end();
      }
    }
    if (pool) await pool.end();
  });
  const body = () => ({
    operation: "answer",
    question: "检索之前要做什么？",
    sources: [{ documentId, expectedVersion: 1 }],
  });
  async function create() {
    const result = await alice
      .post("/api/ai/v1/tasks")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrfA)
      .set("Idempotency-Key", `http_${randomUUID()}`)
      .send(body());
    expect(result.status).toBe(202);
    return result.body.taskId as string;
  }
  it("401 anonymous, 403 Origin/CSRF, 400 strict authority and body16KiB", async () => {
    expect(
      (await request(app).get(`/api/ai/v1/tasks/${randomUUID()}`)).status,
    ).toBe(401);
    expect(
      (
        await alice
          .post("/api/ai/v1/tasks")
          .set("X-CSRF-Token", csrfA)
          .send(body())
      ).status,
    ).toBe(403);
    expect(
      (await alice.post("/api/ai/v1/tasks").set("Origin", origin).send(body()))
        .status,
    ).toBe(403);
    expect(
      (
        await alice
          .post("/api/ai/v1/tasks")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrfA)
          .set("Idempotency-Key", "fixed_key_123")
          .send({ ...body(), ownerId: b })
      ).status,
    ).toBe(400);
    expect(
      (
        await alice
          .post("/api/ai/v1/tasks")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrfA)
          .set("Idempotency-Key", "fixed_key_123")
          .send({ ...body(), question: "x".repeat(20000) })
      ).status,
    ).toBe(413);
  });
  it("202 durable create, foreign task/source/result404, pending result409", async () => {
    const id = await create();
    expect((await alice.get(`/api/ai/v1/tasks/${id}`)).body.status).toBe(
      "queued",
    );
    expect((await bob.get(`/api/ai/v1/tasks/${id}`)).status).toBe(404);
    expect((await bob.get(`/api/ai/v1/tasks/${id}/result`)).status).toBe(404);
    expect((await alice.get(`/api/ai/v1/tasks/${id}/result`)).status).toBe(409);
    const source = (
      await pool.query(
        "SELECT source_version_id FROM ai_task_sources WHERE task_id=$1",
        [id],
      )
    ).rows[0].source_version_id;
    expect((await bob.get(`/api/ai/v1/sources/${source}`)).status).toBe(404);
    expect((await alice.get(`/api/ai/v1/sources/${source}`)).body.content).toBe(
      "权限过滤先于检索排序，原文引用绑定版本。",
    );
  });
  it("same key same body replays202, changed body409, keys never autorun", async () => {
    const key = `http_${randomUUID()}`,
      make = (question: string) =>
        alice
          .post("/api/ai/v1/tasks")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrfA)
          .set("Idempotency-Key", key)
          .send({ ...body(), question });
    const first = await make("同一个问题"),
      again = await make("同一个问题");
    expect(first.status).toBe(202);
    expect(again.body.taskId).toBe(first.body.taskId);
    expect((await make("另一个问题")).status).toBe(409);
    expect(
      (
        await pool.query("SELECT status FROM ai_tasks WHERE id=$1", [
          first.body.taskId,
        ])
      ).rows[0].status,
    ).toBe("queued");
  });
  it("cancel empty strict body, only owner; repeat yields current terminal task", async () => {
    const id = await create();
    expect(
      (
        await bob
          .post(`/api/ai/v1/tasks/${id}/cancel`)
          .set("Origin", origin)
          .set("X-CSRF-Token", csrfB)
          .send({})
      ).status,
    ).toBe(404);
    expect(
      (
        await alice
          .post(`/api/ai/v1/tasks/${id}/cancel`)
          .set("Origin", origin)
          .set("X-CSRF-Token", csrfA)
          .send({ threadId: "forged" })
      ).status,
    ).toBe(400);
    const cancel = () =>
      alice
        .post(`/api/ai/v1/tasks/${id}/cancel`)
        .set("Origin", origin)
        .set("X-CSRF-Token", csrfA)
        .send({});
    expect((await cancel()).body.status).toBe("cancelled");
    expect((await cancel()).body.status).toBe("cancelled");
  });
  it("terminal SSE emits task, no implicit task creation, closes and releases timers", async () => {
    const id = await create();
    await repo.cancelTask(a, id);
    const result = await alice
      .get(`/api/ai/v1/tasks/${id}/events`)
      .buffer(true);
    expect(result.status).toBe(200);
    expect(result.headers["content-type"]).toContain("text/event-stream");
    expect(result.text).toContain("event: task");
    expect(result.text).toContain('"status":"cancelled"');
    expect(streams.activeAiStreams()).toBe(0);
    expect(appRuntime.metrics.activeTimers).toBe(0);
  });
  it("writes return requestId without key/grant/hash/SQL in errors", async () => {
    const result = await alice
      .post("/api/ai/v1/tasks")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrfA)
      .set("Idempotency-Key", `http_${randomUUID()}`)
      .send({
        ...body(),
        sources: [{ documentId: randomUUID(), expectedVersion: 1 }],
      });
    expect(result.status).toBe(404);
    expect(result.body.error.requestId).toMatch(/^[a-f0-9-]{36}$/);
    expect(JSON.stringify(result.body)).not.toMatch(
      /postgresql|SELECT|password|threadId|fence|X-AI/,
    );
  });
  it("real TCP incremental SSE survives old5s deadline and emits retrieve→generate→validate→done", async () => {
    const id = await create(),
      claim = (await repo.claimTask(id, 1, 15000))!;
    let server: Server | undefined;
    const controller = new AbortController();
    try {
      server = await new Promise<Server>((done, reject) => {
        const s = app.listen(0, "127.0.0.1", () => done(s));
        s.once("error", reject);
      });
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("address");
      const response = await fetch(
        `http://127.0.0.1:${address.port}/api/ai/v1/tasks/${id}/events`,
        { headers: { Cookie: cookieA }, signal: controller.signal },
      );
      expect(response.status).toBe(200);
      const reader = response.body!.getReader();
      let text = "";
      const readUntil = async (pattern: string) => {
        while (!text.includes(pattern)) {
          const r = await reader.read();
          if (r.done) throw new Error(`stream ended before ${pattern}`);
          text += new TextDecoder().decode(r.value);
        }
        return text;
      };
      await readUntil('"phase":"retrieve"');
      await new Promise((r) => setTimeout(r, 5500));
      const r = {
        runId: claim.grant.runId,
        status: "running" as const,
        phase: "generate" as const,
        revision: 2,
        pendingCall: null,
        result: null,
        error: null,
        usage: null,
        stopped: false,
      };
      await repo.recordProgress(claim, r);
      await readUntil('"phase":"generate"');
      await repo.recordProgress(claim, { ...r, phase: "validate" });
      await readUntil('"phase":"validate"');
      const s = claim.sources[0]!,
        ch = s.chunks[0]!;
      await repo.complete(claim, {
        ...r,
        status: "succeeded",
        phase: "return",
        revision: 4,
        stopped: true,
        result: {
          operation: "answer",
          answer: "先过滤权限。",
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
        },
      });
      await readUntil('"status":"succeeded"');
      while (!(await reader.read()).done) {}
      expect(text.match(/event: task/g)?.length).toBeGreaterThanOrEqual(4);
      expect(streams.activeAiStreams()).toBe(0);
      expect(appRuntime.metrics.activeTimers).toBe(0);
    } finally {
      controller.abort();
      streams.closeAiStreams();
      if (server) {
        server.closeAllConnections();
        await new Promise<void>((done) => server!.close(() => done()));
      }
    }
  });
  it("simultaneous SSE admission caps2, disconnect not cancel, logout revokes live subscription", async () => {
    const id = await create();
    let server: Server | undefined;
    const controls = Array.from({ length: 3 }, () => new AbortController());
    try {
      server = await new Promise<Server>((done, reject) => {
        const s = app.listen(0, "127.0.0.1", () => done(s));
        s.once("error", reject);
      });
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("address");
      const responses = await Promise.all(
        controls.map((c) =>
          fetch(
            `http://127.0.0.1:${address.port}/api/ai/v1/tasks/${id}/events`,
            { headers: { Cookie: cookieA }, signal: c.signal },
          ),
        ),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 429]);
      expect(streams.activeAiStreams()).toBe(2);
      const accepted = responses
        .map((r, i) => ({ r, i }))
        .filter((v) => v.r.status === 200);
      controls[accepted[0]!.i]!.abort();
      await new Promise((r) => setTimeout(r, 100));
      expect((await repo.getTask(a, id))?.status).toBe("queued");
      const reader = accepted[1]!.r.body!.getReader();
      expect(
        (
          await alice
            .post("/api/auth/logout")
            .set("Origin", origin)
            .set("X-CSRF-Token", csrfA)
        ).status,
      ).toBe(204);
      let text = "";
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += new TextDecoder().decode(chunk.value);
      }
      expect(text).toContain("SESSION_EXPIRED");
      expect(streams.activeAiStreams()).toBe(0);
      expect((await repo.getTask(a, id))?.status).toBe("queued");
      expect(
        (
          await pool.query(
            "SELECT count(*)::int n FROM session WHERE sess->'passport'->>'user'=$1",
            [a],
          )
        ).rows[0].n,
      ).toBe(0);
    } finally {
      for (const c of controls) c.abort();
      streams.closeAiStreams();
      if (server) {
        server.closeAllConnections();
        await new Promise<void>((done) => server!.close(() => done()));
      }
    }
  });
});
