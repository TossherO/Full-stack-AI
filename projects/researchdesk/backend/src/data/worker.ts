import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import type { DataRepository, TaskClaim, TextStats } from './contracts/index.js';
import { loadDataEnvironment, openDataPool, createDataRepository, runtimeArguments } from './infrastructure/runtime.js';
import { createWorker, messageSchema, budget } from './infrastructure/queue.js';
import { processText } from './infrastructure/processor.js';
import { checkpoint } from './infrastructure/checkpoint.js';
import { closePool } from '../infrastructure/database.js';

async function cancellable<T>(operation: () => Promise<T> | T, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  if (!signal) return operation();
  let abort: (() => void) | undefined;
  try {
    return await Promise.race([Promise.resolve().then(operation), new Promise<never>((_, reject) => {
      abort = () => reject(new Error('PROCESSOR_CANCELLED'));
      signal.addEventListener('abort', abort, { once: true });
    })]);
  } finally { if (abort) signal.removeEventListener('abort', abort); }
}

export async function executeTask(repository: DataRepository, raw: unknown, options: {
  process?: (input: string) => Promise<TextStats>; checkpoint?: (stage: string, taskId: string) => Promise<void>;
  leaseMs?: number; heartbeat?: boolean; retryDelayMs?: number; signal?: AbortSignal;
} = {}) {
  options.signal?.throwIfAborted();
  const message = messageSchema.parse(raw), leaseMs = options.leaseMs ?? 30000;
  const claim: TaskClaim | null = await repository.claimTask(message.taskId, message.generation, leaseMs);
  if (!claim) return { skipped: true };
  let renewing = false, lost = false;
  const timer = options.heartbeat === false ? undefined : setInterval(() => {
    if (renewing || lost) return;
    renewing = true;
    repository.renewTask(claim, leaseMs).then(valid => { if (!valid) lost = true; }).catch(() => { lost = true; }).finally(() => { renewing = false; });
  }, Math.max(50, Math.floor(leaseMs / 3)));
  try {
    await cancellable(() => options.checkpoint?.('claimed', claim.taskId), options.signal);
    const stats = await cancellable(() => options.process ? options.process(claim.inputText) : processText(claim.inputText), options.signal);
    await cancellable(() => options.checkpoint?.('computed', claim.taskId), options.signal);
    if (lost || !await repository.completeTask(claim, stats)) return { skipped: true, leaseLost: true };
    await cancellable(() => options.checkpoint?.('after-result', claim.taskId), options.signal);
    return { succeeded: true };
  } catch {
    await repository.failTask(claim, { code: 'PROCESSOR_FAILED', message: '本地处理失败，按有限预算重试' }, options.retryDelayMs ?? Math.min(1000 * 2 ** (claim.attempt - 1), 8000));
    throw new Error('PROCESSOR_FAILED');
  } finally { clearInterval(timer); }
}
async function main() {
  const { target, mode } = runtimeArguments();
  const environment = await loadDataEnvironment(target), pool = await openDataPool(environment);
  const repository = createDataRepository(pool, mode, target);
  const name = target === 'test' ? process.env.DATA_TEST_QUEUE_NAME : undefined;
  let runtime: Awaited<ReturnType<typeof createWorker>> | undefined;
  const executions = new Set<Promise<unknown>>();
  const controller = new AbortController();
  const stopped = new Promise<void>(done => {
    const stop = () => {
      // 先阻止新领取；不等待queue close去替我们收尾业务事务。
      void runtime?.worker.pause(true).catch(() => {});
      controller.abort(); done();
    };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
  });
  try {
    runtime = await createWorker(environment.queueUrl, target, mode, job => {
      const execution = executeTask(repository, job.data, { signal: controller.signal,
        checkpoint: (stage, taskId) => checkpoint(stage, target, taskId, controller.signal) });
      executions.add(execution);
      return execution.finally(() => { executions.delete(execution); });
    }, { name });
    runtime.worker.on('failed', () => console.warn(JSON.stringify({ component: 'worker', code: 'PROCESSOR_FAILED' })));
    void runtime.worker.run().catch(() => console.warn('worker循环停止，持久任务可按租约恢复'));
    console.info(JSON.stringify({ component: 'worker', target, mode, state: 'ready' }));
    process.send?.({ type: 'ready', component: 'worker' });
    await stopped;
  } finally {
    controller.abort();
    // 必须在pool.end前允许取消后的failTask/心跳finally完成。单纯force close
    // BullMQ不会等待业务Promise，可能让PG仍running直到30秒租约过期。
    await budget(Promise.allSettled([...executions]), 3500).catch(() => {
      console.warn(JSON.stringify({ component: 'worker', code: 'SHUTDOWN_BUDGET_EXCEEDED' }));
    });
    await runtime?.close(); await closePool(pool);
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { console.error('worker启动/运行失败；检查专用环境、迁移和依赖。'); process.exitCode = 1; });
}
