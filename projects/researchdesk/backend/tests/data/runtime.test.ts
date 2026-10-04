import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { Redis } from 'ioredis';
import type { Pool } from 'pg';
import { createPool } from '../../src/infrastructure/database.js';
import { backendProjectRoot } from '../../src/infrastructure/migrations.js';
import { assertReadyTestDatabase, cleanupDataFixtures } from './fixtures.js';
import { testConfiguration } from '../helpers.js';
import { ReferenceDataRepository } from '../../src/data/reference/repository.js';
import { LearnerDataRepository } from '../../src/data/learner/repository.js';
import type { DataRepository } from '../../src/data/contracts/index.js';
import { VersionedDocumentCache } from '../../src/data/infrastructure/cache.js';
import { createProducer, createWorker } from '../../src/data/infrastructure/queue.js';
import { loadDataEnvironment } from '../../src/data/infrastructure/runtime.js';
import type { DataEnvironment } from '../../src/data/infrastructure/runtime.js';
import { dispatchOnce } from '../../src/data/dispatcher.js';
import { executeTask } from '../../src/data/worker.js';
import { processText } from '../../src/data/infrastructure/processor.js';
const mode = process.env.DATA_IMPLEMENTATION ?? 'learner';
if (mode !== 'reference' && mode !== 'learner') throw new Error('DATA_IMPLEMENTATION仅允许learner/reference');
const alice = randomUUID(), bob = randomUUID();
const input = { title: 'runtime合成资料', sourceUrl: 'https://example.org/runtime', tags: [], content: 'one two\nthree four\n\n中文段落' };
async function eventually(condition: () => Promise<boolean>, milliseconds = 5000) {
  const deadline = Date.now() + milliseconds;
  do { if (await condition()) return; await new Promise<void>(resolve => setTimeout(resolve, 25)); } while (Date.now() < deadline);
  throw new Error('有界等待未达到预期状态');
}
describe(`${mode} runtime真实PG/Redis/BullMQ（专用test串行窗口）`, () => {
  let pool: Pool, migration: Pool, repository: DataRepository, environment: DataEnvironment, rawCache: Redis;
  const cleanup: (() => Promise<unknown> | unknown)[] = [];
  const cacheKeys = new Set<string>();
  beforeAll(async () => {
    const config = testConfiguration(); environment = await loadDataEnvironment('test');
    pool = createPool(config.databaseUrl); migration = createPool(config.migrationUrl);
    await assertReadyTestDatabase(migration);
    await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)', [alice, `rt_a_${alice}`, 'unused-synthetic', bob, `rt_b_${bob}`]);
    repository = mode === 'reference' ? new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: alice }) : new LearnerDataRepository(pool);
    rawCache = new Redis(environment.cacheUrl, { enableReadyCheck: false, disableClientInfo: true, maxRetriesPerRequest: 1, retryStrategy: () => null });
    rawCache.on('error', () => {}); expect(await rawCache.ping()).toBe('PONG');
  });
  afterEach(async () => {
    for (const close of cleanup.splice(0).reverse()) await close();
    if (cacheKeys.size) await rawCache.del(...cacheKeys); cacheKeys.clear();
    // 只清本suite两个自造owner：无全库flush、无dev、无共享数据表TRUNCATE。
    if (migration) await cleanupDataFixtures(migration, [alice, bob], undefined, false);
  });
  afterAll(async () => {
    rawCache?.disconnect();
    if (migration) { try { await cleanupDataFixtures(migration, [alice, bob]); } finally { await migration.end(); } }
    if (pool) await pool.end();
  });
  async function task(owner = alice) { return repository.importDocument(owner, input, `runtime_${randomUUID()}`); }
  function cache(ttl = 30, beforeFill?: (document: Awaited<ReturnType<DataRepository['getDocument']>> & {}) => Promise<void>, repo = repository, url = environment.cacheUrl) {
    const result = new VersionedDocumentCache(repo, url, 'test', mode as 'reference' | 'learner', ttl, beforeFill);
    cleanup.push(() => result.close()); return result;
  }
  function key(cache: VersionedDocumentCache, owner: string, id: string, version: number) { const value = cache.key(owner, id, version); cacheKeys.add(value); return value; }
  async function producer() {
    const name = `test-${randomUUID()}`, instance = await createProducer(environment.queueUrl, 'test', mode as 'reference' | 'learner', name);
    cleanup.push(async () => {
      try {
        // loader已固定test-queue16382；此随机队列名称只属于本次，worker先关闭再删。
        if (!/^test-[a-f0-9-]{36}$/.test(name)) throw new Error('拒绝清理非本次测试队列');
        await instance.queue.obliterate({ force: false });
      } finally { await instance.close(); }
    });
    return { ...instance, name };
  }
  async function worker(name: string, process: Parameters<typeof createWorker>[3]) {
    const runtime = await createWorker(environment.queueUrl, 'test', mode as 'reference' | 'learner', process, { name, concurrency: 2 });
    cleanup.push(() => runtime.close()); void runtime.worker.run().catch(() => {}); return runtime;
  }
  function workerProcess(name: string, freeze = false) {
    const messages: { type?: string; stage?: string; taskId?: string }[] = [];
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/data/worker.ts', '--test-env', ...(mode === 'reference' ? ['--reference'] : [])], {
      cwd: backendProjectRoot(), env: { ...process.env, DATA_TEST_QUEUE_NAME: name, DATA_TEST_SCOPE_OWNER: alice, DATA_TEST_CHECKPOINT: freeze ? 'claimed' : '' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    child.on('message', message => { if (typeof message === 'object' && message !== null) messages.push(message); });
    child.on('error', () => {});
    cleanup.push(async () => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      try { await eventually(async () => child.exitCode !== null || child.signalCode !== null, 6000); }
      catch {
        // 只清自己spawn的已知child；SIGKILL不能用来通过正常关闭断言。
        child.kill('SIGKILL'); await eventually(async () => child.exitCode !== null || child.signalCode !== null, 2000);
      }
    });
    return { child, messages };
  }
  async function stopNormally(child: ChildProcess) {
    child.kill('SIGTERM'); await eventually(async () => child.exitCode !== null || child.signalCode !== null, 5000);
    expect(child.exitCode).toBe(0); expect(child.signalCode).toBeNull();
  }
  it('缓存miss/hit/DTO损坏回退，owner隔离且PG不可用不信缓存', async () => {
    const accepted = await task(), runtime = cache(); key(runtime, alice, accepted.documentId, 1);
    const first = await runtime.get(alice, accepted.documentId), second = await runtime.get(alice, accepted.documentId);
    expect(second).toEqual(first); expect(runtime.metrics).toMatchObject({ hits: 1, misses: 1, fallbacks: 0 });
    await rawCache.set(key(runtime, alice, accepted.documentId, 1), JSON.stringify({ ...first, version: 999 }), 'EX', 30);
    expect(await runtime.get(alice, accepted.documentId)).toEqual(first); expect(runtime.metrics.fallbacks).toBe(1);
    await rawCache.set(key(runtime, bob, accepted.documentId, 1), JSON.stringify(first), 'EX', 30);
    expect(await runtime.get(bob, accepted.documentId)).toBeNull();
    const unavailable = new Proxy(repository, { get: (target, property) => property === 'getDocumentHead'
      ? async () => { throw new Error('受控PG授权依赖不可用'); }
      : typeof Reflect.get(target, property) === 'function' ? Reflect.get(target, property).bind(target) : Reflect.get(target, property) });
    await expect(cache(30, undefined, unavailable).get(alice, accepted.documentId)).rejects.toThrow('PG授权依赖不可用');
  });
  it('cache写入有界TTL且到期真的重读PG', async () => {
    const accepted = await task(), runtime = cache(1), valueKey = key(runtime, alice, accepted.documentId, 1);
    await runtime.get(alice, accepted.documentId); expect(await rawCache.ttl(valueKey)).toBeGreaterThanOrEqual(0); expect(await rawCache.ttl(valueKey)).toBeLessThanOrEqual(1);
    await eventually(async () => await rawCache.get(valueKey) === null, 2000);
    await runtime.get(alice, accepted.documentId); expect(runtime.metrics.misses).toBe(2);
  });
  it('受控迟到v1填充只能进v1 key，下一v2请求不被污染', async () => {
    const accepted = await task(); let unblock!: () => void, reached!: () => void;
    const paused = new Promise<void>(resolve => { unblock = resolve; }), checkpoint = new Promise<void>(resolve => { reached = resolve; });
    const runtime = cache(30, async document => { if (document.version === 1) { reached(); await paused; } });
    key(runtime, alice, accepted.documentId, 1); key(runtime, alice, accepted.documentId, 2);
    const late = runtime.get(alice, accepted.documentId); await checkpoint;
    try {
      await repository.updateDocument(alice, accepted.documentId, { expectedVersion: 1, content: 'version two' });
      expect((await runtime.get(alice, accepted.documentId))?.version).toBe(2);
    } finally { unblock(); }
    expect((await late)?.version).toBe(1);
    expect((await runtime.get(alice, accepted.documentId))?.content).toBe('version two');
    expect(JSON.parse((await rawCache.get(runtime.key(alice, accepted.documentId, 1)))!).version).toBe(1);
    expect(JSON.parse((await rawCache.get(runtime.key(alice, accepted.documentId, 2)))!).version).toBe(2);
  });
  it('缓存网络真实断开有界回退PG，不使用假Redis冒充验收', async () => {
    const accepted = await task();
    // 本次自建loopback端点收到连接即关闭，既不停止共享实例也不碰未知PID。
    const endpoint = createServer(socket => socket.destroy());
    await new Promise<void>(resolve => endpoint.listen(0, '127.0.0.1', resolve));
    cleanup.push(() => new Promise<void>(resolve => endpoint.close(() => resolve())));
    const address = endpoint.address() as AddressInfo, unavailable = new URL(environment.cacheUrl); unavailable.port = String(address.port);
    const runtime = cache(30, undefined, repository, unavailable.toString()), started = Date.now();
    expect((await runtime.get(alice, accepted.documentId))?.version).toBe(1); expect(runtime.metrics.fallbacks).toBeGreaterThan(0);
    expect(Date.now() - started).toBeLessThan(2000);
  });
  it('真实BullMQ两个worker竞争10次重复投递，只写一份业务结果', async () => {
    const accepted = await task(), queue = await producer(); let completed = 0;
    const a = await worker(queue.name, job => executeTask(repository, job.data)), b = await worker(queue.name, job => executeTask(repository, job.data));
    a.worker.on('completed', () => { completed++; }); b.worker.on('completed', () => { completed++; });
    await queue.queue.addBulk(Array.from({ length: 10 }, (_, i) => ({ name: 'text-statistics', data: { taskId: accepted.taskId, generation: 1 }, opts: { jobId: `duplicate-${randomUUID()}-${i}` } })));
    await eventually(async () => completed === 10);
    expect((await repository.getTask(alice, accepted.taskId))?.status).toBe('succeeded');
    expect((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(1);
    expect((await repository.getResult(alice, accepted.taskId))?.stats).toEqual(processText(input.content));
  });
  it('结果提交后队列回调失败，重投仍success而不是重复结果', async () => {
    const accepted = await task(), queue = await producer(); let failed = 0, completed = 0;
    const runtime = await worker(queue.name, job => executeTask(repository, job.data, { checkpoint: async stage => { if (stage === 'after-result') throw new Error('受控确认前退出'); } }));
    runtime.worker.on('failed', () => { failed++; }); runtime.worker.on('completed', () => { completed++; });
    await queue.queue.add('text-statistics', { taskId: accepted.taskId, generation: 1 }, { jobId: `first-${randomUUID()}` });
    await eventually(async () => failed === 1); expect((await repository.getTask(alice, accepted.taskId))?.status).toBe('succeeded');
    await queue.queue.add('text-statistics', { taskId: accepted.taskId, generation: 1 }, { jobId: `redelivery-${randomUUID()}` });
    await eventually(async () => completed === 1);
    expect((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(1);
  });
  it('AbortSignal取消悬挂checkpoint，心跳终止且真实worker关闭有界', async () => {
    const accepted = await task(), queue = await producer(), controller = new AbortController();
    let checkpointReached!: () => void, heartbeatReached!: () => void;
    const checkpointReady = new Promise<void>(resolve => { checkpointReached = resolve; });
    const heartbeatReady = new Promise<void>(resolve => { heartbeatReached = resolve; });
    const originalRenew = repository.renewTask.bind(repository);
    const renew = vi.spyOn(repository, 'renewTask').mockImplementation(async (...args) => {
      const result = await originalRenew(...args); heartbeatReached(); return result;
    });
    cleanup.push(() => renew.mockRestore());
    let execution: ReturnType<typeof executeTask> | undefined;
    const runtime = await worker(queue.name, job => {
      execution = executeTask(repository, job.data, { signal: controller.signal, leaseMs: 300, retryDelayMs: 0,
        checkpoint: async stage => {
          if (stage === 'claimed') { checkpointReached(); await new Promise<void>(() => {}); }
        } });
      // 在主动关闭使队列拒绝结果确认时也不会留下未监听的业务Promise拒绝。
      void execution.catch(() => {}); return execution;
    });
    cleanup.push(() => controller.abort());
    await queue.queue.add('text-statistics', { taskId: accepted.taskId, generation: 1 }, { jobId: `abort-${randomUUID()}` });
    await checkpointReady; await heartbeatReady;
    controller.abort(); await expect(execution!).rejects.toThrow('PROCESSOR_FAILED');
    const started = Date.now(); await runtime.close(); expect(Date.now() - started).toBeLessThan(2500);
    const callsAfterClose = renew.mock.calls.length;
    await new Promise<void>(resolve => setTimeout(resolve, 120));
    expect(renew.mock.calls.length).toBe(callsAfterClose);
    expect((await repository.getTask(alice, accepted.taskId))?.status).toBe('pending');
    expect((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(0);
  });
  it('真实CLI SIGTERM必须等PG取消清理，不能正常exit却留下30秒running租约', async () => {
    const accepted = await task(), queue = await producer(), frozen = workerProcess(queue.name, true);
    await eventually(async () => frozen.messages.some(message => message.type === 'ready'));
    await queue.queue.add('text-statistics', { taskId: accepted.taskId, generation: 1 }, { jobId: `task-${accepted.taskId}-g1` });
    await eventually(async () => frozen.messages.some(message => message.type === 'checkpoint' && message.stage === 'claimed' && message.taskId === accepted.taskId));
    await stopNormally(frozen.child);
    const afterStop = (await repository.getTask(alice, accepted.taskId))!;
    expect(afterStop.status).toBe('pending'); expect(afterStop.attempt).toBe(1); expect(afterStop.dispatchGeneration).toBe(2);
    const replacement = workerProcess(queue.name);
    await eventually(async () => replacement.messages.some(message => message.type === 'ready'));
    await eventually(async () => (await pool.query('SELECT next_attempt_at<=clock_timestamp() AS due FROM processing_tasks WHERE id=$1', [accepted.taskId])).rows[0].due === true);
    await queue.queue.add('text-statistics', { taskId: accepted.taskId, generation: afterStop.dispatchGeneration }, { jobId: `task-${accepted.taskId}-g${afterStop.dispatchGeneration}` });
    await eventually(async () => (await repository.getTask(alice, accepted.taskId))?.status === 'succeeded');
    expect((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [accepted.taskId])).rows[0].n).toBe(1);
    await stopNormally(replacement.child);
  });
  it('真实队列fake持续失败，PG三次attempt后failed且不会无限业务重试', async () => {
    const accepted = await task(), queue = await producer();
    await worker(queue.name, job => executeTask(repository, job.data, { process: async () => { throw new Error('自造poison不写入错误DTO'); }, retryDelayMs: 0 }));
    for (let attempt = 1; attempt <= 3; attempt++) {
      await dispatchOnce(repository, claim => queue.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }), { retryDelayMs: 0 });
      await eventually(async () => { const state = await repository.getTask(alice, accepted.taskId); return state?.attempt === attempt && state.status === (attempt < 3 ? 'pending' : 'failed'); });
    }
    const final = (await repository.getTask(alice, accepted.taskId))!; expect(final.attempt).toBe(3); expect(final.lastError?.message).not.toContain('poison');
    expect((await dispatchOnce(repository, claim => queue.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }))).sent).toBe(0);
  });
  it('PG已受理但enqueue拒绝仍保留pending，之后真实队列补发完成', async () => {
    const accepted = await task();
    expect(await dispatchOnce(repository, async () => { throw new Error('受控Redis投递失败'); }, { retryDelayMs: 0 })).toMatchObject({ sent: 0, retained: 1 });
    expect((await repository.getTask(alice, accepted.taskId))?.dispatchState).toBe('pending');
    expect((await repository.getTask(alice, accepted.taskId))?.attempt).toBe(0);
    const queue = await producer(); await worker(queue.name, job => executeTask(repository, job.data));
    await dispatchOnce(repository, claim => queue.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }));
    await eventually(async () => (await repository.getTask(alice, accepted.taskId))?.status === 'succeeded');
  });
  it('队列丢失后从PG dispatched状态恢复，新代次只推进一次并真实补发', async () => {
    const accepted = await task(), lost = await producer();
    await dispatchOnce(repository, claim => lost.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }));
    const removed = await lost.queue.getJob(`task-${accepted.taskId}-g1`); expect(removed).toBeDefined(); await removed!.remove();
    await migration.query("UPDATE processing_tasks SET dispatched_at=clock_timestamp()-interval '2 minutes' WHERE id=$1", [accepted.taskId]);
    await repository.recover(); await repository.recover(); expect((await repository.getTask(alice, accepted.taskId))?.dispatchGeneration).toBe(2);
    const restored = await producer(); await worker(restored.name, job => executeTask(repository, job.data));
    await dispatchOnce(repository, claim => restored.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }));
    await eventually(async () => (await repository.getTask(alice, accepted.taskId))?.status === 'succeeded');
    expect((await repository.getTask(alice, accepted.taskId))?.attempt).toBe(1);
  });
  it('生产账号禁止flush/config；queue marker不能冒充cache', async () => {
    await expect(rawCache.flushdb()).rejects.toThrow(/NOPERM/);
    await expect(rawCache.config('GET', 'port')).rejects.toThrow(/NOPERM/);
    await expect(createProducer(environment.cacheUrl, 'test', mode as 'reference' | 'learner', `test-${randomUUID()}`)).rejects.toThrow('marker');
  });
});
