import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { documentInput, idSchema } from '../../contracts/index.js';
import type { DocumentInput } from '../../contracts/index.js';
import { query } from '../../infrastructure/database.js';
import { ApiError } from '../../infrastructure/errors.js';
import { acceptedDto, dataDocumentDto, dataNoteDto, idempotencyKeySchema, resultDto, safeTaskError, taskDto, textStats } from '../contracts/index.js';
import type { Accepted, DataDocumentPatch, DataNotePatch, DataRepository, DispatchClaim, SafeTaskError, TaskClaim, TextStats } from '../contracts/index.js';
import { decodeCursor, encodeCursor } from '../infrastructure/cursor.js';
import { transaction } from '../infrastructure/transaction.js';

const digest = (input: string) => createHash('sha256').update(input).digest('hex');
const iso = (value: unknown) => new Date(value as string).toISOString();
const document = (row: QueryResultRow) => dataDocumentDto.parse({
  id: row.id, ownerId: row.owner_id, title: row.title, sourceUrl: row.source_url, tags: row.tags,
  content: row.content, version: row.version, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
});
const note = (row: QueryResultRow) => dataNoteDto.parse({ id: row.id, documentId: row.document_id, text: row.text, version: row.version, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) });
const accepted = (row: QueryResultRow): Accepted => acceptedDto.parse({ documentId: row.document_id, taskId: row.id, documentVersion: row.document_version });
const conflict = () => new ApiError(409, 'VERSION_CONFLICT', '版本已变化，请重新读取并比较，不要自动覆盖');
function bounded(value: number, minimum: number, maximum: number, name: string): number {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new RangeError(`${name} 超出有界范围`);
  return value;
}
export type TransactionCheckpoint = 'document-created' | 'task-created' | 'request-recorded';
export class ReferenceDataRepository implements DataRepository {
  constructor(private readonly pool: Pool, private readonly options: {
    checkpoint?: (stage: TransactionCheckpoint) => Promise<void>;
    target?: 'dev' | 'test'; testScopeOwner?: string;
  } = {}) {
    if (options.testScopeOwner !== undefined && (options.target !== 'test' || !idSchema.safeParse(options.testScopeOwner).success))
      throw new Error('数据局部测试scope仅允许test UUID');
  }
  async listDocuments(ownerId: string, limit: number, cursor?: string) {
    bounded(limit, 1, 50, 'limit');
    const after = cursor ? decodeCursor(cursor, ownerId) : null;
    const rows = await query(this.pool, `SELECT *,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time
      FROM documents WHERE owner_id=$1 ${after ? 'AND (created_at,id)<($3::timestamptz,$4::uuid)' : ''}
      ORDER BY created_at DESC,id DESC LIMIT $2`, after ? [ownerId, limit + 1, after.createdAt, after.id] : [ownerId, limit + 1]);
    const page = rows.rows.slice(0, limit), last = page.at(-1);
    return { items: page.map(document), limit, nextCursor: rows.rows.length > limit && last ? encodeCursor(ownerId, last.cursor_time, last.id) : null };
  }
  async getDocumentHead(ownerId: string, id: string) {
    const result = await query(this.pool, 'SELECT version FROM documents WHERE id=$1 AND owner_id=$2', [id, ownerId]);
    return result.rows[0] ? { version: Number(result.rows[0].version) } : null;
  }
  async getDocument(ownerId: string, id: string) {
    const result = await query(this.pool, 'SELECT * FROM documents WHERE id=$1 AND owner_id=$2', [id, ownerId]);
    return result.rows[0] ? document(result.rows[0]) : null;
  }
  async listNotes(ownerId: string, documentId: string) {
    if (!await this.getDocumentHead(ownerId, documentId)) return null;
    const rows = await query(this.pool, 'SELECT n.* FROM notes n JOIN documents d ON d.id=n.document_id WHERE d.id=$1 AND d.owner_id=$2 ORDER BY n.created_at,n.id', [documentId, ownerId]);
    return rows.rows.map(note);
  }
  async getNote(ownerId: string, id: string) {
    const rows = await query(this.pool, 'SELECT n.* FROM notes n JOIN documents d ON d.id=n.document_id WHERE n.id=$1 AND d.owner_id=$2', [id, ownerId]);
    return rows.rows[0] ? note(rows.rows[0]) : null;
  }
  async updateDocument(ownerId: string, id: string, patch: DataDocumentPatch) {
    const { expectedVersion, ...fields } = patch;
    const columns = { title: 'title', sourceUrl: 'source_url', tags: 'tags', content: 'content' } as const;
    const entries = Object.entries(fields) as [keyof typeof columns, unknown][];
    if (!entries.length || entries.some(([key]) => !(key in columns))) throw new ApiError(400, 'INVALID_INPUT', '修改字段无效');
    return transaction(this.pool, async client => {
      const updated = await client.query(`UPDATE documents SET ${entries.map(([key], i) => `${columns[key]}=$${i + 4}`).join(',')}
        WHERE id=$1 AND owner_id=$2 AND version=$3 RETURNING *`, [id, ownerId, expectedVersion, ...entries.map(([, value]) => value)]);
      if (updated.rows[0]) return document(updated.rows[0]);
      const existing = await client.query('SELECT id FROM documents WHERE id=$1 AND owner_id=$2', [id, ownerId]);
      if (existing.rowCount) throw conflict(); return null;
    });
  }
  async updateNote(ownerId: string, id: string, patch: DataNotePatch) {
    return transaction(this.pool, async client => {
      const updated = await client.query(`UPDATE notes n SET text=$4 FROM documents d
        WHERE n.id=$1 AND d.id=n.document_id AND d.owner_id=$2 AND n.version=$3 RETURNING n.*`, [id, ownerId, patch.expectedVersion, patch.text]);
      if (updated.rows[0]) return note(updated.rows[0]);
      const existing = await client.query('SELECT n.id FROM notes n JOIN documents d ON d.id=n.document_id WHERE n.id=$1 AND d.owner_id=$2', [id, ownerId]);
      if (existing.rowCount) throw conflict(); return null;
    });
  }
  private async request(client: PoolClient, ownerId: string, scope: string, key: string, hash: string) {
    idempotencyKeySchema.parse(key);
    // 同一请求键串行；唯一PK是真正持久防线，hash碰撞只增加无害竞争。
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`${ownerId}/${scope}/${key}`]);
    const found = await client.query(`SELECT r.request_hash,t.* FROM data_requests r JOIN processing_tasks t ON t.id=r.task_id
      WHERE r.owner_id=$1 AND r.scope=$2 AND r.request_key=$3`, [ownerId, scope, key]);
    if (!found.rows[0]) return null;
    if (found.rows[0].request_hash !== hash) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', '同一幂等键不能用于不同请求');
    return accepted(found.rows[0]);
  }
  private async recordRequest(client: PoolClient, ownerId: string, scope: string, key: string, hash: string, taskId: string) {
    await client.query('INSERT INTO data_requests(owner_id,scope,request_key,request_hash,task_id) VALUES($1,$2,$3,$4,$5)', [ownerId, scope, key, hash, taskId]);
    await this.options.checkpoint?.('request-recorded');
  }
  private async insertTask(client: PoolClient, ownerId: string, row: QueryResultRow) {
    // DO NOTHING 后的下一条SELECT使用 READ COMMITTED 新快照，能读取并发胜出的同业务任务。
    await client.query(`INSERT INTO processing_tasks(id,owner_id,document_id,document_version,input_text,input_sha256)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(owner_id,document_id,document_version,operation,processor_version) DO NOTHING`,
    [randomUUID(), ownerId, row.id, row.version, row.content, digest(row.content)]);
    const result = await client.query(`SELECT * FROM processing_tasks WHERE owner_id=$1 AND document_id=$2 AND document_version=$3 AND operation='text-statistics' AND processor_version='fake-v1'`, [ownerId, row.id, row.version]);
    if (!result.rows[0]) throw new Error('任务写入不变量失败');
    await this.options.checkpoint?.('task-created'); return accepted(result.rows[0]);
  }
  async importDocument(ownerId: string, raw: DocumentInput, key: string) {
    const input = documentInput.parse(raw), hash = digest(JSON.stringify(input));
    return transaction(this.pool, async client => {
      const existing = await this.request(client, ownerId, 'import', key, hash); if (existing) return existing;
      const created = await client.query('INSERT INTO documents(id,owner_id,title,source_url,tags,content) VALUES($1,$2,$3,$4,$5,$6) RETURNING *', [randomUUID(), ownerId, input.title, input.sourceUrl, input.tags, input.content]);
      await this.options.checkpoint?.('document-created');
      const task = await this.insertTask(client, ownerId, created.rows[0]!);
      await this.recordRequest(client, ownerId, 'import', key, hash, task.taskId); return task;
    });
  }
  async submitTask(ownerId: string, documentId: string, expectedVersion: number, key: string) {
    const hash = digest(JSON.stringify({ documentId, expectedVersion }));
    return transaction(this.pool, async client => {
      const existing = await this.request(client, ownerId, 'task', key, hash); if (existing) return existing;
      const rows = await client.query('SELECT * FROM documents WHERE id=$1 AND owner_id=$2 FOR SHARE', [documentId, ownerId]);
      if (!rows.rows[0]) return null; if (rows.rows[0].version !== expectedVersion) throw conflict();
      const task = await this.insertTask(client, ownerId, rows.rows[0]);
      await this.recordRequest(client, ownerId, 'task', key, hash, task.taskId); return task;
    });
  }
  async getTask(ownerId: string, id: string) {
    const rows = await query(this.pool, 'SELECT * FROM processing_tasks WHERE id=$1 AND owner_id=$2', [id, ownerId]);
    const row = rows.rows[0];
    return row ? taskDto.parse({ id: row.id, documentId: row.document_id, documentVersion: row.document_version,
      operation: row.operation, processorVersion: row.processor_version, status: row.status, dispatchState: row.dispatch_state,
      dispatchGeneration: row.dispatch_generation, attempt: row.attempt, maxAttempts: row.max_attempts, run: row.run,
      lastError: row.last_error, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) }) : null;
  }
  async getResult(ownerId: string, id: string) {
    const result = await query(this.pool, `SELECT t.id,t.status,r.* FROM processing_tasks t LEFT JOIN processing_results r ON r.task_id=t.id WHERE t.id=$1 AND t.owner_id=$2`, [id, ownerId]);
    const row = result.rows[0]; if (!row) return null;
    if (row.status !== 'succeeded' || !row.task_id) throw new ApiError(409, 'RESULT_NOT_READY', '任务尚未成功完成，请先查看任务状态');
    return resultDto.parse({ taskId: row.task_id, documentId: row.document_id, documentVersion: row.document_version,
      processorVersion: row.processor_version, completedAt: iso(row.completed_at), stats: row.stats });
  }
  async retryTask(ownerId: string, id: string, expectedRun: number, key: string) {
    const scope = `retry:${id}`, hash = digest(JSON.stringify({ id, expectedRun }));
    return transaction(this.pool, async client => {
      const existing = await this.request(client, ownerId, scope, key, hash); if (existing) return existing;
      const found = await client.query('SELECT * FROM processing_tasks WHERE id=$1 AND owner_id=$2 FOR UPDATE', [id, ownerId]);
      const row = found.rows[0]; if (!row) return null;
      if (row.status !== 'failed' || row.run !== expectedRun || row.run >= 100) throw new ApiError(409, 'RETRY_CONFLICT', '只能重跑当前最终失败任务，且运行预算有界');
      await client.query(`UPDATE processing_tasks SET status='pending',attempt=0,run=run+1,dispatch_generation=dispatch_generation+1,
        dispatch_state='pending',dispatch_token=NULL,dispatch_lease_at=NULL,dispatched_at=NULL,execution_lease_at=NULL,
        next_attempt_at=clock_timestamp(),next_dispatch_at=clock_timestamp(),last_error=NULL WHERE id=$1`, [id]);
      await this.recordRequest(client, ownerId, scope, key, hash, id); return accepted(row);
    });
  }
  async claimDispatch(limit = 20, leaseMs = 15000) {
    bounded(limit, 1, 100, 'limit'); bounded(leaseMs, 100, 60000, 'lease');
    return transaction(this.pool, async client => {
      const rows = await client.query(`WITH due AS (SELECT id FROM processing_tasks WHERE status='pending' AND dispatch_state='pending'
        AND next_dispatch_at<=clock_timestamp() AND next_attempt_at<=clock_timestamp() AND attempt<max_attempts
        AND ($3::uuid IS NULL OR owner_id=$3)
        ORDER BY next_dispatch_at,id LIMIT $1 FOR UPDATE SKIP LOCKED)
        UPDATE processing_tasks t SET dispatch_state='dispatching',dispatch_token=gen_random_uuid(),
        dispatch_lease_at=clock_timestamp()+($2::int*interval '1 millisecond') FROM due WHERE t.id=due.id RETURNING t.*`, [limit, leaseMs, this.options.testScopeOwner ?? null]);
      return rows.rows.map(row => ({ taskId: row.id as string, generation: row.dispatch_generation as number, dispatchToken: row.dispatch_token as string, jobId: `task-${row.id}-g${row.dispatch_generation}` }));
    });
  }
  async markDispatched(claim: DispatchClaim) {
    const rows = await query(this.pool, `UPDATE processing_tasks SET dispatch_state='dispatched',dispatch_token=NULL,dispatch_lease_at=NULL,dispatched_at=clock_timestamp()
      WHERE id=$1 AND dispatch_generation=$2 AND dispatch_token=$3 AND dispatch_state='dispatching' AND dispatch_lease_at>clock_timestamp()
      AND ($4::uuid IS NULL OR owner_id=$4) RETURNING id`, [claim.taskId, claim.generation, claim.dispatchToken, this.options.testScopeOwner ?? null]);
    return rows.rowCount === 1;
  }
  async failDispatch(claim: DispatchClaim, delayMs = 1000) {
    bounded(delayMs, 0, 60000, 'delay');
    const rows = await query(this.pool, `UPDATE processing_tasks SET dispatch_state='pending',dispatch_token=NULL,dispatch_lease_at=NULL,
      next_dispatch_at=clock_timestamp()+($4::int*interval '1 millisecond'),last_error=$5::jsonb
      WHERE id=$1 AND dispatch_generation=$2 AND dispatch_token=$3 AND dispatch_state='dispatching' AND dispatch_lease_at>clock_timestamp()
      AND ($6::uuid IS NULL OR owner_id=$6) RETURNING id`,
    [claim.taskId, claim.generation, claim.dispatchToken, delayMs, JSON.stringify({ code: 'DISPATCH_UNAVAILABLE', message: '队列暂不可用，任务保留待派发' }), this.options.testScopeOwner ?? null]);
    return rows.rowCount === 1;
  }
  async claimTask(taskId: string, generation: number, leaseMs = 30000): Promise<TaskClaim | null> {
    bounded(leaseMs, 100, 60000, 'lease');
    const rows = await query(this.pool, `UPDATE processing_tasks SET status='running',attempt=attempt+1,execution_token=execution_token+1,
      execution_lease_at=clock_timestamp()+($3::int*interval '1 millisecond'),last_error=NULL
      WHERE id=$1 AND dispatch_generation=$2 AND status='pending' AND next_attempt_at<=clock_timestamp() AND attempt<max_attempts
      AND ($4::uuid IS NULL OR owner_id=$4) RETURNING *`, [taskId, generation, leaseMs, this.options.testScopeOwner ?? null]);
    const row = rows.rows[0]; return row ? { taskId: row.id, generation: row.dispatch_generation, fencingToken: Number(row.execution_token),
      inputText: row.input_text, inputSha256: row.input_sha256, documentId: row.document_id, documentVersion: row.document_version,
      processorVersion: row.processor_version, attempt: row.attempt, run: row.run } : null;
  }
  async renewTask(claim: TaskClaim, leaseMs = 30000) {
    bounded(leaseMs, 100, 60000, 'lease');
    const rows = await query(this.pool, `UPDATE processing_tasks SET execution_lease_at=clock_timestamp()+($4::int*interval '1 millisecond')
      WHERE id=$1 AND dispatch_generation=$2 AND execution_token=$3 AND status='running' AND execution_lease_at>clock_timestamp()
      AND ($5::uuid IS NULL OR owner_id=$5) RETURNING id`, [claim.taskId, claim.generation, claim.fencingToken, leaseMs, this.options.testScopeOwner ?? null]);
    return rows.rowCount === 1;
  }
  async completeTask(claim: TaskClaim, input: TextStats) {
    const stats = textStats.parse(input); if (stats.inputSha256 !== claim.inputSha256) throw new Error('结果摘要与输入快照不一致');
    return transaction(this.pool, async client => {
      const found = await client.query(`SELECT * FROM processing_tasks WHERE id=$1 AND dispatch_generation=$2 AND execution_token=$3
        AND status='running' AND execution_lease_at>clock_timestamp()
        AND ($4::uuid IS NULL OR owner_id=$4) FOR UPDATE`, [claim.taskId, claim.generation, claim.fencingToken, this.options.testScopeOwner ?? null]);
      const row = found.rows[0]; if (!row) return false;
      if (row.input_sha256 !== stats.inputSha256) throw new Error('持久摘要与结果不一致');
      await client.query(`INSERT INTO processing_results(task_id,document_id,document_version,processor_version,stats) VALUES($1,$2,$3,$4,$5::jsonb)`,
        [claim.taskId, row.document_id, row.document_version, row.processor_version, JSON.stringify(stats)]);
      // 在事务真正提交结果前再次检查租约；SQL锁等待和注入故障也不能让过期token提交。
      const updated = await client.query(`UPDATE processing_tasks SET status='succeeded',execution_lease_at=NULL,last_error=NULL
        WHERE id=$1 AND dispatch_generation=$2 AND execution_token=$3 AND status='running' AND execution_lease_at>clock_timestamp()
        AND ($4::uuid IS NULL OR owner_id=$4) RETURNING id`, [claim.taskId, claim.generation, claim.fencingToken, this.options.testScopeOwner ?? null]);
      if (updated.rowCount !== 1) throw new Error('结果提交前执行租约已经到期');
      return true;
    });
  }
  async failTask(claim: TaskClaim, raw: SafeTaskError, retryDelayMs = 1000) {
    bounded(retryDelayMs, 0, 60000, 'delay');
    const error = safeTaskError.parse(raw);
    const rows = await query(this.pool, `UPDATE processing_tasks SET status=CASE WHEN attempt<max_attempts THEN 'pending' ELSE 'failed' END,
      dispatch_generation=dispatch_generation+CASE WHEN attempt<max_attempts THEN 1 ELSE 0 END,
      dispatch_state='pending',dispatch_token=NULL,dispatch_lease_at=NULL,dispatched_at=NULL,execution_lease_at=NULL,
      next_attempt_at=clock_timestamp()+($4::int*interval '1 millisecond'),next_dispatch_at=clock_timestamp()+($4::int*interval '1 millisecond'),last_error=$5::jsonb
      WHERE id=$1 AND dispatch_generation=$2 AND execution_token=$3 AND status='running' AND execution_lease_at>clock_timestamp()
      AND ($6::uuid IS NULL OR owner_id=$6) RETURNING id`,
    [claim.taskId, claim.generation, claim.fencingToken, retryDelayMs, JSON.stringify(error), this.options.testScopeOwner ?? null]);
    return rows.rowCount === 1;
  }
  async recover(dispatchTimeoutMs = 60000, limit = 20) {
    bounded(dispatchTimeoutMs, 100, 300000, 'timeout'); bounded(limit, 1, 100, 'limit');
    return transaction(this.pool, async client => {
      const running = await client.query(`WITH expired AS (SELECT id FROM processing_tasks WHERE status='running' AND execution_lease_at<=clock_timestamp()
        AND ($3::uuid IS NULL OR owner_id=$3)
        ORDER BY execution_lease_at,id LIMIT $1 FOR UPDATE SKIP LOCKED)
        UPDATE processing_tasks t SET status=CASE WHEN attempt<max_attempts THEN 'pending' ELSE 'failed' END,
        dispatch_generation=dispatch_generation+CASE WHEN attempt<max_attempts THEN 1 ELSE 0 END,dispatch_state='pending',dispatch_token=NULL,
        dispatch_lease_at=NULL,dispatched_at=NULL,execution_lease_at=NULL,next_attempt_at=clock_timestamp(),next_dispatch_at=clock_timestamp(),
        last_error=$2::jsonb FROM expired WHERE t.id=expired.id RETURNING t.id`, [limit, JSON.stringify({ code: 'EXECUTION_LEASE_EXPIRED', message: '执行租约已到期，按有限预算恢复' }), this.options.testScopeOwner ?? null]);
      const dispatch = await client.query(`WITH expired AS (SELECT id FROM processing_tasks WHERE status='pending' AND
        ((dispatch_state='dispatched' AND dispatched_at<=clock_timestamp()-($1::int*interval '1 millisecond'))
          OR (dispatch_state='dispatching' AND dispatch_lease_at<=clock_timestamp()))
        AND ($3::uuid IS NULL OR owner_id=$3)
        ORDER BY next_dispatch_at,id LIMIT $2 FOR UPDATE SKIP LOCKED)
        UPDATE processing_tasks t SET dispatch_generation=dispatch_generation+CASE WHEN dispatch_state='dispatched' THEN 1 ELSE 0 END,
        dispatch_state='pending',dispatch_token=NULL,dispatch_lease_at=NULL,dispatched_at=NULL,next_dispatch_at=clock_timestamp()
        FROM expired WHERE t.id=expired.id RETURNING t.id`, [dispatchTimeoutMs, limit, this.options.testScopeOwner ?? null]);
      return { expiredRunning: running.rowCount ?? 0, staleDispatched: dispatch.rowCount ?? 0 };
    });
  }
}
