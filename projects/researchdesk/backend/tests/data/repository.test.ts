import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { createPool } from '../../src/infrastructure/database.js';
import { assertReadyTestDatabase, cleanupDataFixtures } from './fixtures.js';
import { testConfiguration } from '../helpers.js';
import { PgRepository } from '../../src/reference/pg-repository.js';
import { ReferenceDataRepository } from '../../src/data/reference/repository.js';
import { LearnerDataRepository } from '../../src/data/learner/repository.js';
import type { DataRepository, TaskClaim } from '../../src/data/contracts/index.js';
import { documentDto } from '../../src/contracts/index.js';
const alice = randomUUID(), bob = randomUUID();
const input = { title: '合成资料', sourceUrl: 'https://example.org/data', tags: ['自造'], content: 'first line\nsecond line' };
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const mode = process.env.DATA_IMPLEMENTATION ?? 'learner';
if (!['learner', 'reference'].includes(mode)) throw new Error('DATA_IMPLEMENTATION仅允许learner/reference');
describe(`${mode} data真实PG行为合同（test专用，串行清理）`, () => {
  let pool: Pool, migration: Pool, repo: DataRepository, old: PgRepository;
  beforeAll(async () => {
    const config = testConfiguration(); pool = createPool(config.databaseUrl); migration = createPool(config.migrationUrl);
    await assertReadyTestDatabase(migration);
    await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)', [alice, `data_a_${alice}`, 'synthetic-unused-hash', bob, `data_b_${bob}`]);
    repo = mode === 'reference' ? new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: alice }) : new LearnerDataRepository(pool); old = new PgRepository(pool);
  });
  afterEach(async () => { if (migration) await cleanupDataFixtures(migration, [alice, bob], undefined, false); });
  afterAll(async () => { try { if (migration) await cleanupDataFixtures(migration, [alice, bob]); }
    finally { if (pool) await pool.end(); if (migration) await migration.end(); } });
  const key = () => `test_${randomUUID()}`;
  async function task() { return repo.importDocument(alice, input, key()); }
  function stats(claim: TaskClaim) { return { characterCount: claim.inputText.length, wordCount: 4, lineCount: 2, paragraphCount: 1, inputSha256: claim.inputSha256 }; }
  it('app权限允许data业务但不能改用户/DDL；test清理拒绝dev', async () => {
    await expect(pool.query('UPDATE users SET username=username WHERE id=$1', [alice])).rejects.toMatchObject({ code: '42501' });
    await expect(pool.query('CREATE TABLE public.forbidden_data_test(x int)')).rejects.toMatchObject({ code: '42501' });
    expect((await pool.query('SELECT count(*)::int AS n FROM processing_tasks WHERE owner_id=ANY($1::uuid[])', [[alice, bob]])).rows[0].n).toBe(0);
    const dev = { options: { connectionString: 'postgresql://researchdesk_dev_migrator:synthetic@127.0.0.1:15432/researchdesk_dev' } } as Pool;
    await expect(cleanupDataFixtures(dev, [alice, bob])).rejects.toThrow('拒绝开发数据库');
  });
  it('游标平局/空页/非法/跨用户/页间插入语义', async () => {
    const ids = [];
    for (let i = 0; i < 7; i++) {
      const id = randomUUID(); ids.push(id);
      await migration.query('INSERT INTO documents(id,owner_id,title,source_url,content,created_at) VALUES($1,$2,$3,$4,$5,$6)', [id, alice, `page-${i}`, input.sourceUrl, input.content, '2026-01-01T00:00:00.000123Z']);
    }
    const first = await repo.listDocuments(alice, 3); expect(first.nextCursor).not.toBeNull();
    // 比cursor更晚的新记录不进入后续页；这不是跨请求快照。
    const newest = await old.createDocument(alice, input);
    const second = await repo.listDocuments(alice, 3, first.nextCursor!);
    const third = await repo.listDocuments(alice, 3, second.nextCursor!);
    expect([...first.items, ...second.items, ...third.items].map(d => d.id)).toEqual(ids.sort().reverse());
    expect(third.nextCursor).toBeNull(); expect(second.items.some(d => d.id === newest.id)).toBe(false);
    expect((await repo.listDocuments(bob, 3)).items).toEqual([]);
    await expect(repo.listDocuments(bob, 3, first.nextCursor!)).rejects.toMatchObject({ status: 400 });
    await expect(repo.listDocuments(alice, 3, 'malformed')).rejects.toMatchObject({ status: 400 });
  });
  it('旧DTO不加version，旧资料/笔记写入仍推进统一版本', async () => {
    const doc = await old.createDocument(alice, input); expect(documentDto.parse(doc)).toEqual(doc); expect('version' in doc).toBe(false);
    expect((await repo.getDocument(alice, doc.id))?.version).toBe(1);
    await old.updateDocument(alice, doc.id, { title: '旧API修改' }); expect((await repo.getDocument(alice, doc.id))?.version).toBe(2);
    const note = await old.createNote(alice, doc.id, '旧API笔记'); await old.updateNote(alice, note!.id, '旧API更新');
    expect((await repo.getNote(alice, note!.id))?.version).toBe(2);
  });
  it('资料CAS 20轮barrier相同版本，严格一成功一409；越权仍404', async () => {
    const doc = await old.createDocument(alice, input);
    for (let round = 0; round < 20; round++) {
      const current = (await repo.getDocument(alice, doc.id))!;
      let release!: () => void; const barrier = new Promise<void>(resolve => { release = resolve; });
      const a = (async () => { await barrier; return repo.updateDocument(alice, doc.id, { expectedVersion: current.version, title: `a-${round}` }); })();
      const b = (async () => { await barrier; return repo.updateDocument(alice, doc.id, { expectedVersion: current.version, title: `b-${round}` }); })();
      release(); const outcomes = await Promise.allSettled([a, b]);
      expect(outcomes.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      expect(outcomes.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason.status)).toEqual([409]);
      expect((await repo.getDocument(alice, doc.id))?.version).toBe(current.version + 1);
    }
    expect(await repo.updateDocument(bob, doc.id, { expectedVersion: 1, title: '越权' })).toBeNull();
  });
  it('笔记CAS 20轮竞争，关系继承权限且过期409', async () => {
    const doc = await old.createDocument(alice, input), created = (await old.createNote(alice, doc.id, '初始'))!;
    for (let round = 0; round < 20; round++) {
      const current = (await repo.getNote(alice, created.id))!;
      const results = await Promise.allSettled([
        repo.updateNote(alice, created.id, { expectedVersion: current.version, text: `a-${round}` }),
        repo.updateNote(alice, created.id, { expectedVersion: current.version, text: `b-${round}` }),
      ]);
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason.status)).toEqual([409]);
    }
    expect(await repo.getNote(bob, created.id)).toBeNull(); expect(await repo.listNotes(bob, doc.id)).toBeNull();
    expect(await repo.updateNote(bob, created.id, { expectedVersion: 1, text: '越权' })).toBeNull();
  });
  it('导入10次并发重复只创建一份资料/任务，同键异载荷409，跨owner独立', async () => {
    const requestKey = key(); const before = Number((await pool.query('SELECT count(*) FROM documents WHERE owner_id=$1', [alice])).rows[0].count);
    const results = await Promise.all(Array.from({ length: 10 }, () => repo.importDocument(alice, input, requestKey)));
    expect(new Set(results.map(r => r.taskId)).size).toBe(1);
    expect(Number((await pool.query('SELECT count(*) FROM documents WHERE owner_id=$1', [alice])).rows[0].count)).toBe(before + 1);
    await expect(repo.importDocument(alice, { ...input, content: '不同内容' }, requestKey)).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_CONFLICT' });
    expect((await repo.importDocument(bob, input, requestKey)).taskId).not.toBe(results[0]!.taskId);
  });
  it('同业务不同键仍同task；别名键之后异载荷409，快照不随正文改变', async () => {
    const doc = await old.createDocument(alice, input), alias = key();
    const tasks = await Promise.all(Array.from({ length: 10 }, (_, i) => repo.submitTask(alice, doc.id, 1, i === 0 ? alias : key())));
    expect(new Set(tasks.map(t => t!.taskId)).size).toBe(1);
    await repo.updateDocument(alice, doc.id, { expectedVersion: 1, content: '新正文' });
    await expect(repo.submitTask(alice, doc.id, 2, alias)).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_CONFLICT' });
    await expect(repo.submitTask(alice, doc.id, 1, key())).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
    const stored = (await pool.query('SELECT input_text,input_sha256 FROM processing_tasks WHERE id=$1', [tasks[0]!.taskId])).rows[0];
    expect(stored.input_text).toBe(input.content); expect(stored.input_sha256).toBe(hash(input.content));
    expect(await repo.submitTask(bob, doc.id, 2, key())).toBeNull();
  });
  it('非法关系/状态/快照更改拒绝；含任务资料删除409', async () => {
    const accepted = await task();
    await expect(pool.query('UPDATE processing_tasks SET owner_id=$2 WHERE id=$1', [accepted.taskId, bob])).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("UPDATE processing_tasks SET input_text='changed' WHERE id=$1", [accepted.taskId])).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("UPDATE processing_tasks SET status='unknown' WHERE id=$1", [accepted.taskId])).rejects.toMatchObject({ code: '23514' });
    await expect(old.deleteDocument(alice, accepted.documentId)).rejects.toMatchObject({ code: '23001' });
  });
  it('派发同代次稳定jobId，token确认后不可重复确认', async () => {
    const accepted = await task(), all = await repo.claimDispatch(100, 1000), claim = all.find(c => c.taskId === accepted.taskId)!;
    expect(claim.jobId).not.toContain(':'); expect(await repo.markDispatched(claim)).toBe(true); expect(await repo.markDispatched(claim)).toBe(false);
    expect((await repo.getTask(alice, accepted.taskId))?.dispatchState).toBe('dispatched');
  });
  it('同任务10次投递/two-worker竞争至多1领取；终态与唯一结果同提交', async () => {
    const accepted = await task();
    const claims = await Promise.all(Array.from({ length: 10 }, () => repo.claimTask(accepted.taskId, 1)));
    const active = claims.filter((c): c is TaskClaim => c !== null); expect(active).toHaveLength(1);
    expect(await repo.completeTask(active[0]!, stats(active[0]!))).toBe(true);
    expect(await repo.completeTask(active[0]!, stats(active[0]!))).toBe(false);
    expect(await repo.claimTask(accepted.taskId, 1)).toBeNull();
    expect((await repo.getResult(alice, accepted.taskId))?.documentVersion).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(1);
    expect(await repo.getResult(bob, accepted.taskId)).toBeNull(); expect(await repo.getTask(bob, accepted.taskId)).toBeNull();
    await repo.updateDocument(alice, accepted.documentId, { expectedVersion: 1, content: '新版' });
    expect((await repo.getResult(alice, accepted.taskId))?.documentVersion).toBe(1);
  });
  it('租约到期恢复一次，旧token不能续约或覆盖新worker', async () => {
    const accepted = await task(), a = (await repo.claimTask(accepted.taskId, 1, 1000))!;
    await migration.query("UPDATE processing_tasks SET execution_lease_at=clock_timestamp()-interval '1 second' WHERE id=$1", [accepted.taskId]);
    await repo.recover(); const generation = (await repo.getTask(alice, accepted.taskId))!.dispatchGeneration;
    await repo.recover(); expect((await repo.getTask(alice, accepted.taskId))!.dispatchGeneration).toBe(generation);
    const b = (await repo.claimTask(accepted.taskId, generation))!; expect(b.fencingToken).toBeGreaterThan(a.fencingToken);
    expect(await repo.renewTask(a)).toBe(false); expect(await repo.completeTask(a, stats(a))).toBe(false);
    expect(await repo.completeTask(b, stats(b))).toBe(true);
  });
  it('业务最多3次失败；显式retry幂等且fencing不回退', async () => {
    const accepted = await task(); let finalToken = 0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const taskInfo = (await repo.getTask(alice, accepted.taskId))!;
      const claim = (await repo.claimTask(accepted.taskId, taskInfo.dispatchGeneration))!; expect(claim.attempt).toBe(attempt); finalToken = claim.fencingToken;
      expect(await repo.failTask(claim, { code: 'PROCESSOR_FAILED', message: '自造处理失败' }, 0)).toBe(true);
    }
    const failed = (await repo.getTask(alice, accepted.taskId))!; expect(failed.status).toBe('failed'); expect(await repo.claimTask(accepted.taskId, failed.dispatchGeneration)).toBeNull();
    await expect(repo.getResult(alice, accepted.taskId)).rejects.toMatchObject({ status: 409, code: 'RESULT_NOT_READY' });
    const retryKey = key(); await repo.retryTask(alice, accepted.taskId, failed.run, retryKey); await repo.retryTask(alice, accepted.taskId, failed.run, retryKey);
    const retried = (await repo.getTask(alice, accepted.taskId))!; expect(retried.run).toBe(2); expect(retried.attempt).toBe(0);
    await expect(repo.retryTask(alice, accepted.taskId, failed.run, key())).rejects.toMatchObject({ status: 409 });
    const next = (await repo.claimTask(accepted.taskId, retried.dispatchGeneration))!; expect(next.fencingToken).toBeGreaterThan(finalToken);
    expect(await repo.completeTask(next, stats(next))).toBe(true);
  });
  it('过期派发租约同代次补发，dispatched无进展才推进代次一次', async () => {
    const accepted = await task(), claim = (await repo.claimDispatch(100, 1000)).find(c => c.taskId === accepted.taskId)!;
    await migration.query("UPDATE processing_tasks SET dispatch_lease_at=clock_timestamp()-interval '1 second' WHERE id=$1", [accepted.taskId]);
    await repo.recover(); expect((await repo.getTask(alice, accepted.taskId))?.dispatchGeneration).toBe(claim.generation);
    const next = (await repo.claimDispatch(100, 1000)).find(c => c.taskId === accepted.taskId)!; expect(next.jobId).toBe(claim.jobId);
    await repo.markDispatched(next); await migration.query("UPDATE processing_tasks SET dispatched_at=clock_timestamp()-interval '2 minutes' WHERE id=$1", [accepted.taskId]);
    await repo.recover(); const recovered = (await repo.getTask(alice, accepted.taskId))!; expect(recovered.dispatchGeneration).toBe(claim.generation + 1);
    await repo.recover(); expect((await repo.getTask(alice, accepted.taskId))?.dispatchGeneration).toBe(recovered.dispatchGeneration);
  });
  it('每个事务检查点抛错全部回滚，连接池可继续查询', async () => {
    if (mode === 'learner') { await repo.importDocument(alice, input, key()); return; }
    const snapshot = () => pool.query('SELECT (SELECT count(*) FROM documents WHERE owner_id=$1)::int d,(SELECT count(*) FROM processing_tasks WHERE owner_id=$1)::int t,(SELECT count(*) FROM data_requests WHERE owner_id=$1)::int r', [alice]);
    const before = (await snapshot()).rows[0];
    for (const stage of ['document-created', 'task-created', 'request-recorded'] as const) {
      const injected = new ReferenceDataRepository(pool, { checkpoint: async actual => { if (actual === stage) throw new Error('受控事务失败'); } });
      await expect(injected.importDocument(alice, input, key())).rejects.toThrow('受控事务失败');
      expect((await snapshot()).rows[0]).toEqual(before);
      expect((await pool.query('SELECT 1 AS n')).rows[0].n).toBe(1);
    }
  });
  it('两个独立client明确读同一旧值，无条件写入会丢失一次逻辑增量', async () => {
    const doc = await old.createDocument(alice, { ...input, content: '0' });
    const a = await pool.connect(), b = await pool.connect();
    try {
      await a.query('BEGIN'); await b.query('BEGIN');
      const [first, second] = await Promise.all([a.query('SELECT content FROM documents WHERE id=$1', [doc.id]), b.query('SELECT content FROM documents WHERE id=$1', [doc.id])]);
      expect(first.rows[0].content).toBe('0'); expect(second.rows[0].content).toBe('0');
      await a.query('UPDATE documents SET content=$2 WHERE id=$1', [doc.id, String(Number(first.rows[0].content) + 1)]); await a.query('COMMIT');
      await b.query('UPDATE documents SET content=$2 WHERE id=$1', [doc.id, String(Number(second.rows[0].content) + 1)]); await b.query('COMMIT');
      expect((await repo.getDocument(alice, doc.id))?.content).toBe('1');
      expect((await repo.getDocument(alice, doc.id))?.version).toBe(3);
    } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
  });
  it('非法结果/摘要拒绝且不产生半份结果，下一次正确提交仍可用', async () => {
    const accepted = await task(), claim = (await repo.claimTask(accepted.taskId, 1))!;
    await expect(repo.completeTask(claim, { ...stats(claim), characterCount: -1 })).rejects.toThrow();
    await expect(repo.completeTask(claim, { ...stats(claim), inputSha256: '0'.repeat(64) })).rejects.toThrow();
    expect((await repo.getTask(alice, accepted.taskId))?.status).toBe('running');
    expect((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(0);
    expect(await repo.completeTask(claim, stats(claim))).toBe(true);
  });
  it('随机队列对应owner scope不派发、领取或恢复其他批次任务', async () => {
    if (mode === 'learner') { await repo.claimDispatch(); return; }
    const foreign = await repo.importDocument(bob, input, key());
    expect(await repo.claimTask(foreign.taskId, 1)).toBeNull();
    const own = await task();
    expect((await repo.claimDispatch(100)).map(claim => claim.taskId)).toEqual([own.taskId]);
    const foreignRepo = new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: bob });
    const claim = await foreignRepo.claimTask(foreign.taskId, 1); expect(claim).not.toBeNull();
    await migration.query("UPDATE processing_tasks SET execution_lease_at=clock_timestamp()-interval '1 second' WHERE id=$1", [foreign.taskId]);
    const before = (await pool.query('SELECT * FROM processing_tasks WHERE id=$1', [foreign.taskId])).rows[0];
    await repo.recover();
    expect((await pool.query('SELECT * FROM processing_tasks WHERE id=$1', [foreign.taskId])).rows[0]).toEqual(before);
  });
});
