import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { ApiError } from "../../infrastructure/errors.js";
import {
  aiId,
  aiTask,
  aiResult,
  aiSource,
  aiApproval,
  aiModelOutput,
  aiTaskInput,
  defaultConfig,
} from "../contracts/index.js";
import type {
  AiRepository,
  AiTaskInput,
  AiTask,
  AiResult,
  AiSource,
  AiApproval,
  AiClaim,
  AiDispatchClaim,
  InternalRun,
  ExecutionGrant,
  AiMode,
  AiTarget,
  AuthorizedSource,
} from "../contracts/index.js";

import { canonical, sha256 } from "../infrastructure/hash.js";
export { canonical, sha256 } from "../infrastructure/hash.js";
const iso = (value: unknown) => new Date(value as string).toISOString();
const conflict = (code: string, message = "状态或输入版本冲突") =>
  new ApiError(409, code, message);
const terminal = ["succeeded", "failed", "cancelled"];
class CommitExpired extends Error {}
type Row = Record<string, any>;
function taskDto(r: Row): AiTask {
  return aiTask.parse({
    id: r.id,
    operation: r.operation,
    status: r.status,
    phase: r.phase,
    revision: r.revision,
    generation: r.generation,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    deadlineAt: iso(r.deadline_at),
    cancelEpoch: r.cancel_epoch,
    stopReason: r.stop_reason,
    error: r.error_code
      ? {
          code: r.error_code,
          message: "AI任务未完成，请查看任务阶段或重新创建任务",
        }
      : null,
  });
}
function approvalDto(r: Row): AiApproval {
  return aiApproval.parse({
    id: r.id,
    taskId: r.task_id,
    revision: r.revision,
    action: r.action,
    targets: r.targets,
    rationale: r.rationale,
    actionHash: r.action_hash,
    expiresAt: iso(r.expires_at),
    decision: r.decision,
    executed: r.executed_at !== null,
  });
}
/** Fixed, transparent CPU mock. Not semantic embeddings. */
export function mockEmbedding(text: string): number[] {
  const chars = Array.from(
      text
        .toLowerCase()
        .replace(/[ \t\r\n\f\v]+/g, " ")
        .trim(),
    ),
    tokens = new Set<string>();
  for (let i = 0; i + 1 < chars.length; i++)
    tokens.add(chars[i]! + chars[i + 1]!);
  const v = Array<number>(32).fill(0);
  for (const token of [...tokens].sort()) {
    const h = createHash("sha256").update(token).digest();
    v[h[0]! % 32]! += h[1]! % 2 ? 1 : -1;
  }
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return n ? v.map((x) => x / n) : v;
}
export function chunkText(text: string, size: 400 | 600) {
  const chars = Array.from(text),
    chunks = [];
  for (let start = 0; start < chars.length; start += size - 80) {
    const end = Math.min(chars.length, start + size);
    chunks.push({ start, end, text: chars.slice(start, end).join("") });
    if (end === chars.length) break;
  }
  return chunks;
}

export class ReferenceAiRepository implements AiRepository {
  constructor(
    readonly pool: Pool,
    readonly mode: AiMode = "reference",
    readonly target: AiTarget = "dev",
    readonly testScopeOwner?: string,
  ) {
    if (
      testScopeOwner &&
      (target !== "test" || !aiId.safeParse(testScopeOwner).success)
    )
      throw new Error("局部测试scope仅允许test UUID");
  }
  private async tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    let destroy = false;
    try {
      await c.query("BEGIN");
      const out = await fn(c);
      await c.query("COMMIT");
      return out;
    } catch (e) {
      try {
        await c.query("ROLLBACK");
      } catch {
        destroy = true;
      }
      throw e;
    } finally {
      c.release(destroy);
    }
  }
  private async owned(
    c: Pool | PoolClient,
    owner: string,
    id: string,
    lock = false,
  ): Promise<Row | null> {
    const r = await c.query(
      `SELECT * FROM ai_tasks WHERE id=$1 AND owner_id=$2 AND implementation=$3 ${lock ? "FOR UPDATE" : ""}`,
      [id, owner, this.mode],
    );
    return r.rows[0] ?? null;
  }
  private valid(r: Row, claim: AiClaim) {
    return (
      r.status === "running" &&
      r.generation === claim.grant.generation &&
      Number(r.fence) === claim.grant.fence &&
      r.cancel_epoch === claim.grant.cancelEpoch &&
      r.run_id === claim.grant.runId &&
      new Date(r.lease_until).getTime() > Date.now() &&
      new Date(r.segment_deadline).getTime() > Date.now() &&
      new Date(r.deadline_at).getTime() > Date.now()
    );
  }
  private async currentSources(c: Pool | PoolClient, r: Row, exact = true) {
    const sql = `SELECT s.*,d.owner_id AS current_owner,d.version AS current_version,d.title AS current_title,COALESCE(f.archived,false) AS archived,COALESCE(f.revision,0) AS flag_revision,ts.flag_revision AS expected_flag_revision
 FROM ai_task_sources ts JOIN ai_source_versions s ON s.id=ts.source_version_id
 LEFT JOIN documents d ON d.id=s.document_id LEFT JOIN ai_document_flags f ON f.document_id=d.id
 WHERE ts.task_id=$1 ORDER BY s.document_id`;
    let rows = await c.query(sql, [r.id]);
    // Lock the original documents in deterministic order before final permission/version checks.
    // Archive and normal edits also acquire document locks, avoiding approval TOCTOU.
    if (exact && rows.rows.length) {
      await c.query(
        "SELECT id FROM documents WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [rows.rows.map((s) => s.document_id)],
      );
      rows = await c.query(sql, [r.id]);
    }
    if (
      !rows.rows.length ||
      rows.rows.some(
        (s) => s.owner_id !== r.owner_id || s.current_owner !== r.owner_id,
      )
    )
      throw conflict("SOURCE_PERMISSION_CHANGED");
    const restoredHash = sha256(
      canonical({
        operation: r.operation,
        question: r.question,
        sources: rows.rows.map((s) => ({
          documentId: s.document_id,
          expectedVersion: s.document_version,
        })),
        config: r.config,
      }),
    );
    if (restoredHash !== r.input_hash)
      throw conflict("SOURCE_PERMISSION_CHANGED");
    if (
      exact &&
      rows.rows.some(
        (s) =>
          s.current_version !== s.document_version ||
          s.archived ||
          s.flag_revision !== s.expected_flag_revision,
      )
    )
      throw conflict("SOURCE_VERSION_CHANGED");
    return rows.rows;
  }
  async createTask(owner: string, value: AiTaskInput, key: string) {
    const input = aiTaskInput.parse(value),
      config = input.config ?? defaultConfig,
      ordered = [...input.sources].sort((a, b) =>
        a.documentId.localeCompare(b.documentId),
      ),
      hash = sha256(canonical({ ...input, sources: ordered, config }));
    return this.tx(async (c) => {
      await c.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1, 4504))",
        [`${owner}/${this.mode}/${key}`],
      );
      const old = await c.query(
        "SELECT r.*,t.status FROM ai_requests r JOIN ai_tasks t ON t.id=r.task_id WHERE r.owner_id=$1 AND r.implementation=$2 AND r.request_key=$3",
        [owner, this.mode, key],
      );
      if (old.rows[0]) {
        if (old.rows[0].request_hash !== hash)
          throw conflict("IDEMPOTENCY_CONFLICT", "同一请求key不可使用不同输入");
        return {
          taskId: old.rows[0].task_id,
          status: old.rows[0].status,
        } as const;
      }
      const taskId = randomUUID(),
        snapshots: Row[] = [];
      for (const source of ordered) {
        const documents = await c.query(
          `SELECT d.*,COALESCE(f.archived,false) AS archived,COALESCE(f.revision,0) AS flag_revision FROM documents d LEFT JOIN ai_document_flags f ON f.document_id=d.id WHERE d.id=$1 AND d.owner_id=$2 FOR UPDATE OF d`,
          [source.documentId, owner],
        );
        const doc = documents.rows[0];
        if (!doc) throw new ApiError(404, "NOT_FOUND", "资料不存在");
        if (doc.version !== source.expectedVersion || doc.archived)
          throw conflict(
            "SOURCE_VERSION_CHANGED",
            "资料版本变化或已经从AI范围归档",
          );
        const sourceId = randomUUID();
        await c.query(
          `INSERT INTO ai_source_versions(id,owner_id,document_id,document_version,implementation,title,content,content_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(owner_id,document_id,document_version,implementation) DO NOTHING`,
          [
            sourceId,
            owner,
            doc.id,
            doc.version,
            this.mode,
            doc.title,
            doc.content,
            sha256(doc.content),
          ],
        );
        const s = (
          await c.query(
            "SELECT * FROM ai_source_versions WHERE owner_id=$1 AND document_id=$2 AND document_version=$3 AND implementation=$4",
            [owner, doc.id, doc.version, this.mode],
          )
        ).rows[0];
        const strategy = `cp${config.chunkSize}-overlap80-v1`;
        for (const chunk of chunkText(doc.content, config.chunkSize))
          await c.query(
            `INSERT INTO ai_chunks(id,source_version_id,strategy,start_offset,end_offset,text,embedding) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(source_version_id,strategy,start_offset,end_offset) DO NOTHING`,
            [
              randomUUID(),
              s.id,
              strategy,
              chunk.start,
              chunk.end,
              chunk.text,
              mockEmbedding(chunk.text),
            ],
          );
        snapshots.push({ ...s, flag_revision: doc.flag_revision });
      }
      const thread = `rd:${this.target}:${this.mode}:ai:${taskId}`;
      await c.query(
        `INSERT INTO ai_tasks(id,owner_id,implementation,operation,question,config,input_hash,thread_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          taskId,
          owner,
          this.mode,
          input.operation,
          input.question,
          config,
          hash,
          thread,
        ],
      );
      for (const s of snapshots)
        await c.query(
          "INSERT INTO ai_task_sources(task_id,source_version_id,flag_revision) VALUES($1,$2,$3)",
          [taskId, s.id, s.flag_revision],
        );
      await c.query(
        "INSERT INTO ai_requests(owner_id,implementation,request_key,request_hash,task_id) VALUES($1,$2,$3,$4,$5)",
        [owner, this.mode, key, hash, taskId],
      );
      return { taskId, status: "queued" as const };
    });
  }
  async getTask(owner: string, id: string) {
    const r = await this.owned(this.pool, owner, id);
    return r ? taskDto(r) : null;
  }
  async getResult(owner: string, id: string): Promise<AiResult | null> {
    const r = await this.owned(this.pool, owner, id);
    if (!r) return null;
    if (r.status !== "succeeded")
      throw conflict("RESULT_NOT_READY", "任务尚未完成");
    await this.currentSources(this.pool, r, false);
    const result = (
      await this.pool.query("SELECT * FROM ai_results WHERE task_id=$1", [id])
    ).rows[0];
    if (!result) throw new ApiError(503, "RESULT_UNAVAILABLE", "结果暂不可用");
    return aiResult.parse({
      taskId: id,
      runId: result.run_id,
      createdAt: iso(result.created_at),
      output: result.output,
      usage: result.usage,
    });
  }
  async getSource(owner: string, id: string): Promise<AiSource | null> {
    const r = await this.pool.query(
      `SELECT s.*,d.version AS current_version,COALESCE(f.archived,false) AS archived FROM ai_source_versions s JOIN documents d ON d.id=s.document_id AND d.owner_id=s.owner_id LEFT JOIN ai_document_flags f ON f.document_id=d.id WHERE s.id=$1 AND s.owner_id=$2 AND s.implementation=$3`,
      [id, owner, this.mode],
    );
    const s = r.rows[0];
    return s
      ? aiSource.parse({
          id: s.id,
          documentId: s.document_id,
          documentVersion: s.document_version,
          title: s.title,
          content: s.content,
          contentHash: s.content_hash,
          currentVersion: s.current_version,
          archivedFromAi: s.archived,
        })
      : null;
  }
  async cancelTask(owner: string, id: string) {
    return this.tx(async (c) => {
      const r = await this.owned(c, owner, id, true);
      if (!r) return null;
      if (terminal.includes(r.status) || r.status === "cancel_requested")
        return taskDto(r);
      const immediate =
        r.status === "waiting_approval" ||
        (r.status === "queued" && r.run_id === null);
      const changed = await c.query(
        `UPDATE ai_tasks SET status=$2,cancel_epoch=cancel_epoch+1,revision=revision+1,updated_at=clock_timestamp(),stop_reason=$3,phase=CASE WHEN $2='cancelled' THEN 'done' ELSE phase END WHERE id=$1 RETURNING *`,
        [
          id,
          immediate ? "cancelled" : "cancel_requested",
          immediate ? "ack" : null,
        ],
      );
      return taskDto(changed.rows[0]);
    });
  }
  async getApproval(owner: string, id: string) {
    if (!(await this.owned(this.pool, owner, id))) return null;
    const a = (
      await this.pool.query(
        "SELECT * FROM ai_approvals WHERE task_id=$1 AND owner_id=$2",
        [id, owner],
      )
    ).rows[0];
    if (!a) throw conflict("APPROVAL_NOT_READY", "尚未生成审批");
    return approvalDto(a);
  }
  async decideApproval(
    owner: string,
    id: string,
    input: {
      approvalId: string;
      expectedRevision: number;
      decision: "approve" | "reject";
    },
  ) {
    return this.tx(async (c) => {
      const r = await this.owned(c, owner, id, true);
      if (!r) return null;
      const a = (
        await c.query(
          "SELECT * FROM ai_approvals WHERE id=$1 AND task_id=$2 AND owner_id=$3 FOR UPDATE",
          [input.approvalId, id, owner],
        )
      ).rows[0];
      if (!a) throw new ApiError(404, "NOT_FOUND", "审批不存在");
      if (a.revision !== input.expectedRevision)
        throw conflict("APPROVAL_REVISION_CONFLICT");
      if (a.decision) {
        if (a.decision !== input.decision)
          throw conflict("APPROVAL_DECISION_CONFLICT");
        return taskDto(r);
      }
      if (r.status !== "waiting_approval")
        throw conflict("APPROVAL_STATE_CONFLICT");
      if (
        new Date(a.expires_at).getTime() <= Date.now() ||
        new Date(r.deadline_at).getTime() <= Date.now()
      )
        throw conflict("APPROVAL_EXPIRED");
      if (input.decision === "approve") {
        await this.currentSources(c, r, true);
        if (
          sha256(
            canonical({
              action: a.action,
              targets: a.targets
                .map((t: Row) => ({
                  documentId: t.documentId,
                  expectedVersion: t.expectedVersion,
                }))
                .sort((x: Row, y: Row) =>
                  x.documentId.localeCompare(y.documentId),
                ),
            }),
          ) !== a.action_hash
        )
          throw conflict("APPROVAL_ACTION_CHANGED");
      }
      const decision = await c.query(
        "UPDATE ai_approvals SET decision=$2,decided_at=clock_timestamp() WHERE id=$1 AND expires_at>clock_timestamp()",
        [a.id, input.decision],
      );
      if (decision.rowCount !== 1) throw conflict("APPROVAL_EXPIRED");
      const out = await c.query(
        `UPDATE ai_tasks SET status=$2,phase=$3,revision=revision+1,updated_at=clock_timestamp(),generation=generation+CASE WHEN $2='queued' THEN 1 ELSE 0 END,dispatch_state='pending',dispatch_token=NULL,dispatch_lease=NULL,dispatch_due=clock_timestamp(),resume_approval_id=$4,lease_until=NULL,stop_reason=$5,cancel_epoch=cancel_epoch+CASE WHEN $2='cancelled' THEN 1 ELSE 0 END WHERE id=$1 AND status='waiting_approval' AND deadline_at>clock_timestamp() RETURNING *`,
        [
          id,
          input.decision === "approve" ? "queued" : "cancelled",
          input.decision === "approve" ? "approval" : "done",
          input.decision === "approve" ? a.id : null,
          input.decision === "reject" ? "APPROVAL_REJECTED" : null,
        ],
      );
      if (!out.rows[0]) throw conflict("APPROVAL_EXPIRED");
      return taskDto(out.rows[0]);
    });
  }
  async claimDispatch(
    limit: number,
    leaseMs: number,
  ): Promise<AiDispatchClaim[]> {
    if (limit < 1 || limit > 4 || leaseMs < 100 || leaseMs > 60000)
      throw new Error("派发范围不符");
    return this.tx(async (c) => {
      const r = await c.query(
        `SELECT * FROM ai_tasks WHERE implementation=$1 AND ($3::uuid IS NULL OR owner_id=$3) AND status='queued' AND deadline_at>clock_timestamp() AND dispatch_due<=clock_timestamp() AND (dispatch_state='pending' OR (dispatch_state='sending' AND dispatch_lease<=clock_timestamp())) ORDER BY created_at LIMIT $2 FOR UPDATE SKIP LOCKED`,
        [this.mode, limit, this.testScopeOwner ?? null],
      );
      const claims = [];
      for (const task of r.rows) {
        const token = randomUUID();
        await c.query(
          `UPDATE ai_tasks SET dispatch_state='sending',dispatch_token=$2,dispatch_lease=clock_timestamp()+($3::int*interval '1 millisecond') WHERE id=$1`,
          [task.id, token, leaseMs],
        );
        claims.push({
          taskId: task.id,
          generation: task.generation,
          dispatchToken: token,
          jobId: `ai-${task.id}-g${task.generation}`,
        });
      }
      return claims;
    });
  }
  async markDispatched(claim: AiDispatchClaim) {
    const r = await this.pool.query(
      `UPDATE ai_tasks SET dispatch_state='sent',dispatch_lease=NULL,updated_at=clock_timestamp() WHERE id=$1 AND generation=$2 AND dispatch_token=$3 AND status='queued' AND dispatch_state='sending' AND dispatch_lease>clock_timestamp()`,
      [claim.taskId, claim.generation, claim.dispatchToken],
    );
    return r.rowCount === 1;
  }
  async failDispatch(claim: AiDispatchClaim) {
    await this.pool.query(
      `UPDATE ai_tasks SET dispatch_state='pending',dispatch_lease=NULL,dispatch_due=clock_timestamp()+interval '1 second' WHERE id=$1 AND generation=$2 AND dispatch_token=$3 AND status='queued' AND dispatch_state='sending'`,
      [claim.taskId, claim.generation, claim.dispatchToken],
    );
  }
  private grant(r: Row): ExecutionGrant {
    return {
      taskId: r.id,
      runId: r.run_id,
      threadId: r.thread_id,
      generation: r.generation,
      fence: Number(r.fence),
      cancelEpoch: r.cancel_epoch,
      inputHash: r.input_hash,
      operation: r.operation,
      issuedAt: new Date().toISOString(),
      expiresAt: iso(r.lease_until),
      deadlineAt: iso(r.deadline_at),
      target: this.target,
      implementation: this.mode,
    };
  }
  async claimTask(
    id: string,
    generation: number,
    leaseMs: number,
  ): Promise<AiClaim | null> {
    if (leaseMs < 100 || leaseMs > 15000)
      throw new Error("执行租约需100..15000ms");
    return this.tx(async (c) => {
      const r = (
        await c.query(
          "SELECT * FROM ai_tasks WHERE id=$1 AND implementation=$2 AND ($3::uuid IS NULL OR owner_id=$3) FOR UPDATE",
          [id, this.mode, this.testScopeOwner ?? null],
        )
      ).rows[0];
      if (
        !r ||
        r.status !== "queued" ||
        r.generation !== generation ||
        r.attempts >= 3 ||
        new Date(r.deadline_at).getTime() <= Date.now()
      )
        return null;
      let rows: Row[];
      try {
        rows = await this.currentSources(c, r, true);
      } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        await c.query(
          `UPDATE ai_tasks SET status='failed',phase='done',error_code=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1`,
          [r.id, e.code],
        );
        return null;
      }
      const strategy = `cp${r.config.chunkSize}-overlap80-v1`,
        sources: AuthorizedSource[] = [];
      let count = 0,
        total = 0;
      for (const s of rows) {
        const chunks = (
          await c.query(
            "SELECT * FROM ai_chunks WHERE source_version_id=$1 AND strategy=$2 ORDER BY start_offset",
            [s.id, strategy],
          )
        ).rows.map((ch) => ({
          chunkId: ch.id,
          start: ch.start_offset,
          end: ch.end_offset,
          text: ch.text,
          embedding: ch.embedding,
        }));
        count += chunks.length;
        total += chunks.reduce((n, ch) => n + Array.from(ch.text).length, 0);
        sources.push({
          sourceVersionId: s.id,
          documentId: s.document_id,
          documentVersion: s.document_version,
          title: s.title,
          content: s.content,
          chunks,
        });
      }
      if (count > 128 || total > 64000)
        throw new ApiError(
          413,
          "AI_CONTEXT_LIMIT",
          "授权资料超过本章上下文上限",
        );
      const updated = (
        await c.query(
          `UPDATE ai_tasks SET status='running',phase='retrieve',revision=revision+1,updated_at=clock_timestamp(),run_id=$2,fence=fence+1,attempts=attempts+1,lease_until=LEAST(deadline_at,clock_timestamp()+($3::int*interval '1 millisecond')),segment_deadline=LEAST(deadline_at,clock_timestamp()+interval '120 seconds') WHERE id=$1 RETURNING *`,
          [id, randomUUID(), leaseMs],
        )
      ).rows[0];
      return {
        grant: this.grant(updated),
        ownerId: r.owner_id,
        question: r.question,
        config: r.config,
        sources,
        resume: r.resume_approval_id
          ? { approvalId: r.resume_approval_id, decision: "approve" }
          : null,
      };
    });
  }
  async renew(claim: AiClaim, leaseMs: number) {
    return this.tx(async (c) => {
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (!r || !this.valid(r, claim)) return null;
      const u = (
        await c.query(
          `UPDATE ai_tasks SET lease_until=LEAST(segment_deadline,deadline_at,clock_timestamp()+($2::int*interval '1 millisecond')) WHERE id=$1 RETURNING *`,
          [r.id, Math.min(leaseMs, 15000)],
        )
      ).rows[0];
      return this.grant(u);
    });
  }
  async recordProgress(claim: AiClaim, run: InternalRun) {
    return this.tx(async (c) => {
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (!r || !this.valid(r, claim) || run.runId !== claim.grant.runId)
        return false;
      if (r.phase !== run.phase) {
        const u = await c.query(
          `UPDATE ai_tasks SET phase=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND status='running' AND generation=$3 AND fence=$4 AND cancel_epoch=$5 AND run_id=$6 AND lease_until>clock_timestamp() AND segment_deadline>clock_timestamp() AND deadline_at>clock_timestamp()`,
          [
            r.id,
            run.phase,
            claim.grant.generation,
            claim.grant.fence,
            claim.grant.cancelEpoch,
            claim.grant.runId,
          ],
        );
        return u.rowCount === 1;
      }
      return true;
    });
  }
  async reserveCall(
    claim: AiClaim,
    pending: NonNullable<InternalRun["pendingCall"]>,
  ) {
    return this.tx(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,4505))", [
        `${claim.ownerId}/${this.mode}`,
      ]);
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (!r || !this.valid(r, claim)) return null;
      const old = (
        await c.query("SELECT * FROM ai_call_reservations WHERE call_id=$1", [
          pending.callId,
        ])
      ).rows[0];
      if (old) {
        if (
          old.task_id !== r.id ||
          old.run_id !== claim.grant.runId ||
          old.generation !== claim.grant.generation ||
          Number(old.fence) !== claim.grant.fence ||
          old.input_hash !== pending.inputHash
        )
          throw conflict("CALL_PERMISSION_CONFLICT");
        return { reservationId: old.id, maxOutputTokens: 1024 as const };
      }
      const budget = (
        await c.query(
          `SELECT count(*)::int AS total,count(*) FILTER(WHERE b.task_id=$3)::int AS task_total FROM ai_call_reservations b JOIN ai_tasks t ON t.id=b.task_id WHERE t.owner_id=$1 AND t.implementation=$2`,
          [claim.ownerId, this.mode, r.id],
        )
      ).rows[0];
      if (budget.total >= 80 || budget.task_total >= 3)
        throw new ApiError(429, "AI_CALL_BUDGET", "离线实验调用额度达到上限");
      const reservationId = randomUUID();
      const inserted = await c.query(
        `INSERT INTO ai_call_reservations(id,task_id,run_id,generation,fence,call_id,input_hash,kind,max_output_tokens) SELECT $1,id,$3,$4,$5,$6,$7,$8,$9 FROM ai_tasks WHERE id=$2 AND status='running' AND generation=$4 AND fence=$5 AND run_id=$3 AND cancel_epoch=$10 AND lease_until>clock_timestamp() AND segment_deadline>clock_timestamp() AND deadline_at>clock_timestamp()`,
        [
          reservationId,
          r.id,
          claim.grant.runId,
          claim.grant.generation,
          claim.grant.fence,
          pending.callId,
          pending.inputHash,
          pending.kind,
          pending.maxOutputTokens,
          claim.grant.cancelEpoch,
        ],
      );
      return inserted.rowCount === 1
        ? { reservationId, maxOutputTokens: 1024 as const }
        : null;
    });
  }
  private validateOutput(output: unknown, claim: AiClaim) {
    const parsed = aiModelOutput.safeParse(output);
    if (!parsed.success) throw conflict("INVALID_MODEL_OUTPUT");
    const value = parsed.data;
    if (value.operation !== claim.grant.operation)
      throw conflict("INVALID_MODEL_OUTPUT");
    if (value.operation === "archive_proposal") {
      if (
        new Set(value.targets.map((t) => t.documentId)).size !==
          value.targets.length ||
        value.targets.some(
          (t) =>
            !claim.sources.some(
              (s) =>
                s.documentId === t.documentId &&
                s.documentVersion === t.expectedVersion,
            ),
        )
      )
        throw conflict("INVALID_MODEL_OUTPUT");
    } else {
      if (
        !value.answer.trim() ||
        (!value.insufficientEvidence && !value.citations.length) ||
        (value.insufficientEvidence && value.citations.length)
      )
        throw conflict("INVALID_MODEL_OUTPUT");
      for (const cite of value.citations) {
        const s = claim.sources.find(
          (s) =>
            s.sourceVersionId === cite.sourceVersionId &&
            s.documentId === cite.documentId &&
            s.documentVersion === cite.documentVersion,
        );
        const chunk = s?.chunks.find((ch) => ch.chunkId === cite.chunkId);
        if (
          !s ||
          !chunk ||
          cite.start < chunk.start ||
          cite.end > chunk.end ||
          cite.end <= cite.start ||
          Array.from(s.content).slice(cite.start, cite.end).join("") !==
            cite.quote
        )
          throw conflict("INVALID_MODEL_CITATION");
      }
    }
    return value;
  }
  async waitApproval(claim: AiClaim, run: InternalRun) {
    return this.tx(async (c) => {
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (
        !r ||
        !this.valid(r, claim) ||
        run.runId !== claim.grant.runId ||
        run.status !== "waiting_approval" ||
        !run.stopped
      )
        return false;
      const output = this.validateOutput(run.result, claim);
      if (output.operation !== "archive_proposal")
        throw conflict("INVALID_MODEL_OUTPUT");
      await this.currentSources(c, r, true);
      if (!this.valid(r, claim)) return false;
      const targets = output.targets
        .map((t) => ({
          ...t,
          title: claim.sources.find((s) => s.documentId === t.documentId)!
            .title,
        }))
        .sort((a, b) => a.documentId.localeCompare(b.documentId));
      const action = "archive_ai_documents",
        actionHash = sha256(
          canonical({
            action,
            targets: targets.map(({ documentId, expectedVersion }) => ({
              documentId,
              expectedVersion,
            })),
          }),
        );
      const prior = (
        await c.query("SELECT * FROM ai_approvals WHERE task_id=$1", [r.id])
      ).rows[0];
      if (prior && prior.action_hash !== actionHash)
        throw conflict("APPROVAL_ACTION_CHANGED");
      if (!prior)
        await c.query(
          `INSERT INTO ai_approvals(id,task_id,owner_id,action,targets,rationale,action_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,LEAST($8::timestamptz,clock_timestamp()+interval '15 minutes'))`,
          [
            randomUUID(),
            r.id,
            r.owner_id,
            action,
            JSON.stringify(targets),
            output.rationale,
            actionHash,
            r.deadline_at,
          ],
        );
      await c.query(
        `UPDATE ai_call_reservations SET status='used',settled_at=clock_timestamp() WHERE task_id=$1 AND run_id=$2 AND status='reserved'`,
        [r.id, claim.grant.runId],
      );
      const written = await c.query(
        `UPDATE ai_tasks SET status='waiting_approval',phase='approval',revision=revision+1,updated_at=clock_timestamp(),lease_until=NULL WHERE id=$1 AND status='running' AND generation=$2 AND fence=$3 AND cancel_epoch=$4 AND run_id=$5 AND lease_until>clock_timestamp() AND segment_deadline>clock_timestamp() AND deadline_at>clock_timestamp()`,
        [
          r.id,
          claim.grant.generation,
          claim.grant.fence,
          claim.grant.cancelEpoch,
          claim.grant.runId,
        ],
      );
      if (written.rowCount !== 1) throw new CommitExpired();
      return true;
    }).catch((e) => {
      if (e instanceof CommitExpired) return false;
      throw e;
    });
  }
  async complete(claim: AiClaim, run: InternalRun) {
    return this.tx(async (c) => {
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (
        !r ||
        !this.valid(r, claim) ||
        run.runId !== claim.grant.runId ||
        run.status !== "succeeded" ||
        !run.stopped
      )
        return false;
      const output = this.validateOutput(run.result, claim);
      await this.currentSources(c, r, true);
      if (!this.valid(r, claim)) return false;
      if (output.operation === "archive_proposal") {
        const approval = (
          await c.query(
            "SELECT * FROM ai_approvals WHERE id=$1 AND task_id=$2 FOR UPDATE",
            [r.resume_approval_id, r.id],
          )
        ).rows[0];
        if (
          !approval ||
          approval.decision !== "approve" ||
          new Date(approval.expires_at).getTime() <= Date.now()
        )
          throw conflict("APPROVAL_REQUIRED");
        const expected = approval.targets
          .map((t: Row) => ({
            documentId: t.documentId,
            expectedVersion: t.expectedVersion,
          }))
          .sort((a: Row, b: Row) => a.documentId.localeCompare(b.documentId));
        if (
          canonical(expected) !==
          canonical(
            [...output.targets].sort((a, b) =>
              a.documentId.localeCompare(b.documentId),
            ),
          )
        )
          throw conflict("APPROVAL_ACTION_CHANGED");
        for (const t of approval.targets)
          await c.query(
            `INSERT INTO ai_document_flags(document_id,owner_id,archived,approval_id) VALUES($1,$2,true,$3) ON CONFLICT(document_id) DO UPDATE SET archived=true,revision=ai_document_flags.revision+1,approval_id=EXCLUDED.approval_id,updated_at=clock_timestamp()`,
            [t.documentId, r.owner_id, approval.id],
          );
        await c.query(
          "UPDATE ai_approvals SET executed_at=clock_timestamp() WHERE id=$1 AND executed_at IS NULL",
          [approval.id],
        );
      }
      const usage = {
        inputTokens: run.usage?.inputTokens ?? null,
        outputTokens: run.usage?.outputTokens ?? null,
        costStatus: "fake",
        costMicros: 0,
      };
      await c.query(
        "INSERT INTO ai_results(task_id,run_id,output,usage) VALUES($1,$2,$3,$4)",
        [r.id, claim.grant.runId, output, usage],
      );
      await c.query(
        `UPDATE ai_call_reservations SET status='used',settled_at=clock_timestamp() WHERE task_id=$1 AND run_id=$2 AND status='reserved'`,
        [r.id, claim.grant.runId],
      );
      const written = await c.query(
        `UPDATE ai_tasks SET status='succeeded',phase='done',revision=revision+1,updated_at=clock_timestamp(),lease_until=NULL WHERE id=$1 AND status='running' AND generation=$2 AND fence=$3 AND cancel_epoch=$4 AND run_id=$5 AND lease_until>clock_timestamp() AND segment_deadline>clock_timestamp() AND deadline_at>clock_timestamp() AND ($6::uuid IS NULL OR EXISTS(SELECT 1 FROM ai_approvals WHERE id=$6 AND decision='approve' AND expires_at>clock_timestamp()))`,
        [
          r.id,
          claim.grant.generation,
          claim.grant.fence,
          claim.grant.cancelEpoch,
          claim.grant.runId,
          r.resume_approval_id,
        ],
      );
      if (written.rowCount !== 1) throw new CommitExpired();
      return true;
    }).catch((e) => {
      if (e instanceof CommitExpired) return false;
      throw e;
    });
  }
  async fail(claim: AiClaim, code: string) {
    if (!/^[A-Z_]{1,60}$/.test(code)) code = "AI_EXECUTION_FAILED";
    return this.tx(async (c) => {
      const r = await this.owned(c, claim.ownerId, claim.grant.taskId, true);
      if (
        !r ||
        r.status !== "running" ||
        r.generation !== claim.grant.generation ||
        Number(r.fence) !== claim.grant.fence ||
        r.cancel_epoch !== claim.grant.cancelEpoch
      )
        return false;
      await c.query(
        `UPDATE ai_tasks SET status='failed',phase='done',error_code=$2,revision=revision+1,updated_at=clock_timestamp(),lease_until=NULL,fence=fence+1 WHERE id=$1`,
        [r.id, code],
      );
      await c.query(
        `UPDATE ai_call_reservations SET status='unknown',settled_at=clock_timestamp() WHERE task_id=$1 AND run_id=$2 AND status='reserved'`,
        [r.id, claim.grant.runId],
      );
      return true;
    });
  }
  async confirmCancelled(claim: AiClaim, reason: "ack" | "deadline_fenced") {
    const r = await this.pool.query(
      `UPDATE ai_tasks SET status='cancelled',phase='done',stop_reason=$5,revision=revision+1,updated_at=clock_timestamp(),lease_until=NULL,fence=fence+1 WHERE id=$1 AND owner_id=$2 AND implementation=$6 AND status='cancel_requested' AND generation=$3 AND fence=$4`,
      [
        claim.grant.taskId,
        claim.ownerId,
        claim.grant.generation,
        claim.grant.fence,
        reason,
        this.mode,
      ],
    );
    if (r.rowCount)
      await this.pool.query(
        `UPDATE ai_call_reservations SET status='unknown',settled_at=clock_timestamp() WHERE task_id=$1 AND status='reserved'`,
        [claim.grant.taskId],
      );
    return r.rowCount === 1;
  }
  async retryBusy(claim: AiClaim) {
    const r = await this.pool.query(
      `UPDATE ai_tasks SET status='queued',phase='queued',generation=generation+1,fence=fence+1,revision=revision+1,attempts=GREATEST(attempts-1,0),lease_until=NULL,dispatch_state='pending',dispatch_token=NULL,dispatch_lease=NULL,dispatch_due=clock_timestamp()+interval '5 seconds',updated_at=clock_timestamp() WHERE id=$1 AND owner_id=$2 AND implementation=$3 AND status='running' AND generation=$4 AND fence=$5 AND cancel_epoch=$6 AND run_id=$7 AND generation<100 AND lease_until>clock_timestamp() AND segment_deadline>clock_timestamp() AND deadline_at>clock_timestamp()`,
      [
        claim.grant.taskId,
        claim.ownerId,
        this.mode,
        claim.grant.generation,
        claim.grant.fence,
        claim.grant.cancelEpoch,
        claim.grant.runId,
      ],
    );
    return r.rowCount === 1;
  }
  async recover() {
    return this.tx(async (c) => {
      const r = await c.query(
        `SELECT * FROM ai_tasks WHERE implementation=$1 AND ($2::uuid IS NULL OR owner_id=$2) AND status NOT IN ('succeeded','failed','cancelled') AND (deadline_at<=clock_timestamp() OR (status='waiting_approval' AND EXISTS(SELECT 1 FROM ai_approvals a WHERE a.task_id=ai_tasks.id AND a.expires_at<=clock_timestamp())) OR (status IN ('running','cancel_requested') AND (lease_until IS NULL OR lease_until<=clock_timestamp())) OR (status='queued' AND dispatch_state='sent' AND updated_at<clock_timestamp()-interval '60 seconds')) FOR UPDATE SKIP LOCKED`,
        [this.mode, this.testScopeOwner ?? null],
      );
      let count = 0;
      for (const t of r.rows) {
        if (t.status === "cancel_requested") {
          await c.query(
            `UPDATE ai_tasks SET status='cancelled',phase='done',stop_reason='deadline_fenced',revision=revision+1,fence=fence+1,lease_until=NULL,updated_at=clock_timestamp() WHERE id=$1`,
            [t.id],
          );
        } else if (
          new Date(t.deadline_at).getTime() <= Date.now() ||
          t.status === "waiting_approval" ||
          t.attempts >= 3 ||
          t.generation >= 100
        ) {
          await c.query(
            `UPDATE ai_tasks SET status='failed',phase='done',error_code=$2,revision=revision+1,fence=fence+1,lease_until=NULL,updated_at=clock_timestamp() WHERE id=$1`,
            [
              t.id,
              t.status === "waiting_approval"
                ? "APPROVAL_EXPIRED"
                : "AI_TASK_DEADLINE",
            ],
          );
        } else {
          await c.query(
            `UPDATE ai_tasks SET status='queued',phase='queued',generation=generation+1,fence=fence+1,revision=revision+1,updated_at=clock_timestamp(),dispatch_state='pending',dispatch_token=NULL,dispatch_lease=NULL,dispatch_due=clock_timestamp(),lease_until=NULL WHERE id=$1`,
            [t.id],
          );
        }
        await c.query(
          `UPDATE ai_call_reservations SET status='unknown',settled_at=clock_timestamp() WHERE task_id=$1 AND status='reserved'`,
          [t.id],
        );
        count++;
      }
      return count;
    });
  }
  /** Exact pgvector scores over this authorized task only; no global top-k then filtering. */
  async exactVectorCandidates(claim: AiClaim, query: number[]) {
    if (query.length !== 32 || query.some((v) => !Number.isFinite(v)))
      throw new Error("向量维度不符");
    if (query.every((v) => v === 0)) return [];
    const r = await this.pool.query(
      `SELECT c.id,c.embedding::vector(32)<=>$4::vector(32) AS distance FROM ai_chunks c JOIN ai_source_versions s ON s.id=c.source_version_id JOIN ai_task_sources ts ON ts.source_version_id=s.id JOIN documents d ON d.id=s.document_id AND d.owner_id=s.owner_id LEFT JOIN ai_document_flags f ON f.document_id=d.id WHERE ts.task_id=$1 AND s.owner_id=$2 AND s.implementation=$3 AND d.version=s.document_version AND COALESCE(f.archived,false)=false AND COALESCE(f.revision,0)=ts.flag_revision AND c.strategy=$5 AND (c.embedding::vector(32)<#>c.embedding::vector(32))<0 ORDER BY distance,c.id LIMIT 5`,
      [
        claim.grant.taskId,
        claim.ownerId,
        this.mode,
        `[${query.join(",")}]`,
        `cp${claim.config.chunkSize}-overlap80-v1`,
      ],
    );
    return r.rows;
  }
}
