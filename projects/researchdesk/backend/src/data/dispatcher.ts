import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import type { DataRepository } from './contracts/index.js';
import { loadDataEnvironment, openDataPool, createDataRepository, runtimeArguments } from './infrastructure/runtime.js';
import { createProducer, budget } from './infrastructure/queue.js';
import { checkpoint } from './infrastructure/checkpoint.js';
import { closePool } from '../infrastructure/database.js';

export async function dispatchOnce(repository: DataRepository, enqueue: (claim: { taskId: string; generation: number; jobId: string }) => Promise<unknown>,
  options: { afterEnqueue?: (taskId: string) => Promise<void>; retryDelayMs?: number; dispatchLeaseMs?: number; recoveryMs?: number } = {}) {
  await repository.recover(options.recoveryMs ?? 60000);
  const claims = await repository.claimDispatch(4, options.dispatchLeaseMs ?? 15000);
  let sent = 0, retained = 0;
  for (const claim of claims) {
    try {
      await enqueue(claim);
      await options.afterEnqueue?.(claim.taskId);
      if (await repository.markDispatched(claim)) sent++;
    } catch {
      await repository.failDispatch(claim, options.retryDelayMs ?? 1000); retained++;
    }
  }
  return { sent, retained };
}
async function main() {
  const { target, mode } = runtimeArguments();
  const environment = await loadDataEnvironment(target), pool = await openDataPool(environment);
  const repository = createDataRepository(pool, mode, target);
  const name = target === 'test' ? process.env.DATA_TEST_QUEUE_NAME : undefined;
  let producer: Awaited<ReturnType<typeof createProducer>> | undefined, stopping = false;
  const controller = new AbortController();
  const stop = () => { stopping = true; controller.abort(); };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  console.info(JSON.stringify({ component: 'dispatcher', target, mode, state: 'started' }));
  process.send?.({ type: 'ready', component: 'dispatcher' });
  try {
    while (!stopping) {
      try {
        await dispatchOnce(repository, async claim => {
          if (stopping) throw new Error('DISPATCHER_STOPPING');
          try {
            producer ??= await createProducer(environment.queueUrl, target, mode, name);
            return await budget(producer.queue.add('text-statistics', { taskId: claim.taskId, generation: claim.generation }, { jobId: claim.jobId }), 2000);
          } catch {
            await producer?.close(); producer = undefined;
            throw new Error('DISPATCH_UNAVAILABLE');
          }
        }, { afterEnqueue: taskId => checkpoint('after-enqueue', target, taskId, controller.signal) });
      } catch { console.warn(JSON.stringify({ component: 'dispatcher', code: 'DEPENDENCY_UNAVAILABLE' })); }
      // 生产者断连时下一次重新创建，PG仍保留待派发记录。
      if (producer && producer.queue.closing) { await producer.close(); producer = undefined; }
      if (!stopping) await new Promise<void>(done => setTimeout(done, 300));
    }
  } finally { await producer?.close(); await closePool(pool); }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { console.error('dispatcher启动/运行失败；检查专用环境、迁移和依赖。'); process.exitCode = 1; });
}
