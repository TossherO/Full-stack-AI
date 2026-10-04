import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { performance } from 'node:perf_hooks';

// 小型单次观察，不是压测。必须显式test；不reset、不清共享表、不迁移或停共享服务。
const root = fileURLToPath(new URL('../', import.meta.url));
const backend = resolve(root, 'projects/researchdesk/backend');
const moduleAt = name => import(pathToFileURL(resolve(backend, 'dist/src', name)).href);
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--target' || args[1] !== 'test') {
  console.error('仅允许：node scripts/data-queue-observation.mjs --target test；需要已构建后端和已启动test依赖。');
  process.exitCode = 1;
} else {
  const { createPool } = await moduleAt('infrastructure/database.js');
  const { assertTestDatabase, databaseStatus } = await moduleAt('infrastructure/migrations.js');
  const { loadDataEnvironment, openDataPool } = await moduleAt('data/infrastructure/runtime.js');
  const { createProducer, createWorker } = await moduleAt('data/infrastructure/queue.js');
  const { ReferenceDataRepository } = await moduleAt('data/reference/repository.js');
  const { executeTask } = await moduleAt('data/worker.js');
  const { processText } = await moduleAt('data/infrastructure/processor.js');
  let pool, migration, producer, worker;
  const owner = randomUUID(), taskIds = [], documentIds = [], controller = new AbortController();
  let fixtureCreated = false, currentQueueName;
  const rounded = value => Number(value.toFixed(3));
  function bounded(operation, milliseconds = 10000) {
    let timer;
    return Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('OBSERVATION_TIMEOUT')), milliseconds);
    })]).finally(() => clearTimeout(timer));
  }
  async function stopQueue() {
    await worker?.close(); worker = undefined;
    if (producer) {
      try {
        if (!/^test-observe-[a-f0-9-]{36}$/.test(currentQueueName)) throw new Error('拒绝清理非本次观察队列');
        // 显式test配置已校验16382和marker；只删除该次随机队列，非FLUSH。
        await bounded(producer.queue.obliterate({ force: false }), 3000);
      } finally { await producer.close(); producer = undefined; }
    }
  }
  async function observe(concurrency, environment, repository) {
    currentQueueName = `test-observe-${randomUUID()}`;
    const rows = new Map();
    for (let index = 1; index <= 10; index++) {
      const createCall = performance.now();
      const accepted = await repository.importDocument(owner, { title: `queue-observe-${concurrency}-${index}`,
        sourceUrl: 'https://example.invalid/queue-observation', tags: ['自造'], content: 'one two\nthree four\n\n中文段落' }, `observe_${randomUUID()}`);
      const acceptedAt = performance.now();
      taskIds.push(accepted.taskId); documentIds.push(accepted.documentId);
      rows.set(accepted.taskId, { index, createCall, acceptedAt });
    }
    producer = await createProducer(environment.queueUrl, 'test', 'reference', currentQueueName);
    // 明确绕过dispatcher：只投递自己的UUID任务，不扫描/占用别人的outbox。
    await producer.queue.addBulk([...rows.keys()].map(taskId => ({ name: 'text-statistics',
      data: { taskId, generation: 1 }, opts: { jobId: `task-${taskId}-g1` } })));
    const initialWaiting = await producer.queue.getWaitingCount(); assert.equal(initialWaiting, 10);
    let observedPoolPeak = pool.totalCount, observedPoolWaitPeak = pool.waitingCount;
    const samplePool = () => { observedPoolPeak = Math.max(observedPoolPeak, pool.totalCount); observedPoolWaitPeak = Math.max(observedPoolWaitPeak, pool.waitingCount); };
    const sampler = setInterval(samplePool, 5);
    const totalStart = performance.now();
    try {
      worker = await createWorker(environment.queueUrl, 'test', 'reference', async job => {
        const record = rows.get(job.data.taskId); assert.ok(record, '只允许自己的任务');
        const outcome = await executeTask(repository, job.data, { signal: controller.signal,
          checkpoint: async stage => { if (stage === 'claimed') { record.claimedAt = performance.now(); samplePool(); } },
          process: async text => { const start = performance.now(); const stats = processText(text); record.processElapsedMs = performance.now() - start; return stats; } });
        record.finishedAt = performance.now(); samplePool(); assert.equal(outcome.succeeded, true); return outcome;
      }, { name: currentQueueName, concurrency });
      let count = 0;
      await bounded(new Promise((done, reject) => {
        worker.worker.on('completed', () => { if (++count === 10) done(); });
        worker.worker.on('failed', () => reject(new Error('OBSERVATION_PROCESSOR_FAILED')));
        void worker.worker.run().catch(() => reject(new Error('OBSERVATION_WORKER_STOPPED')));
      }));
      const totalElapsedMs = performance.now() - totalStart;
      const counts = await producer.queue.getJobCounts('waiting', 'active', 'completed', 'failed');
      assert.equal(counts.completed, 10); assert.equal(counts.waiting, 0); assert.equal(counts.active, 0); assert.equal(counts.failed, 0);
      const resultRows = await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=ANY($1::uuid[])', [[...rows.keys()]]);
      assert.equal(resultRows.rows[0].n, 10);
      return { concurrency, taskCount: 10, initialWaiting, finalCounts: counts, resultRows: resultRows.rows[0].n,
        totalElapsedMs: rounded(totalElapsedMs), poolConfiguredMax: pool.options.max, observedPoolPeak, observedPoolWaitPeak,
        tasks: [...rows.values()].map(record => ({ index: record.index,
          createCallToClaimMs: rounded(record.claimedAt - record.createCall), acceptedToClaimMs: rounded(record.claimedAt - record.acceptedAt),
          processElapsedMs: rounded(record.processElapsedMs), executionToReturnMs: rounded(record.finishedAt - record.claimedAt) })) };
    } finally { clearInterval(sampler); await stopQueue(); }
  }
  try {
    const environment = await loadDataEnvironment('test');
    const configuration = parseEnv(readFileSync(resolve(root, 'environments/backend/.env.test'), 'utf8'));
    if (!configuration.MIGRATION_DATABASE_URL) throw new Error('缺少专用test迁移角色');
    migration = createPool(configuration.MIGRATION_DATABASE_URL); await assertTestDatabase(migration);
    const status = await databaseStatus(migration);
    if (status.role !== 'researchdesk_test_migrator' || status.pending.length) throw new Error('专用角色/已完成迁移不符');
    pool = await openDataPool(environment);
    await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3)', [owner, `observe_${owner.slice(0, 8)}`, 'unused-synthetic']); fixtureCreated = true;
    const repository = new ReferenceDataRepository(pool), observations = [];
    for (const concurrency of [1, 2]) observations.push(await observe(concurrency, environment, repository));
    console.info(JSON.stringify({ timestampUtc: new Date().toISOString(), target: 'test', node: process.version,
      methodology: '单次小观察：先受理10项，直接入随机测试队列；本进程performance.now计时；不含dispatcher；创建调用和提交返回限定真实created_at区间；非压测/非基准。', observations }));
  } catch { console.error('队列观察未完成；检查专用test依赖和构建，不输出连接串/业务正文。'); process.exitCode = 1; }
  finally {
    controller.abort();
    try { await stopQueue(); } catch { console.error('本次随机测试队列清理未完成。'); process.exitCode = 1; }
    if (fixtureCreated && migration) {
      try {
        await migration.query('DELETE FROM data_requests WHERE owner_id=$1 AND task_id=ANY($2::uuid[])', [owner, taskIds]);
        await migration.query('DELETE FROM processing_results WHERE task_id=ANY($1::uuid[])', [taskIds]);
        await migration.query('DELETE FROM processing_tasks WHERE owner_id=$1 AND id=ANY($2::uuid[])', [owner, taskIds]);
        await migration.query('DELETE FROM documents WHERE owner_id=$1 AND id=ANY($2::uuid[])', [owner, documentIds]);
        await migration.query('DELETE FROM users WHERE id=$1', [owner]);
      } catch { console.error('本次UUID测试夹具清理未完成。'); process.exitCode = 1; }
    }
    if (pool) await pool.end(); if (migration) await migration.end();
  }
}
