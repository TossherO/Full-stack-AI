import { Redis } from 'ioredis';
import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import type { Job } from 'bullmq';
import type { DataMode, DataTarget } from './runtime.js';
import { DATA_PROJECT } from './runtime.js';

export const messageSchema = z.object({ taskId: z.string().uuid(), generation: z.number().int().min(1).max(2147483647) }).strict();
export type TaskMessage = z.infer<typeof messageSchema>;
export function queueIdentity(target: DataTarget, mode: DataMode, name = 'text-statistics') {
  if (name !== 'text-statistics' && (target !== 'test' || !/^test-[a-zA-Z0-9_-]{1,70}$/.test(name))) throw new Error('队列名称不符');
  return { name, prefix: `rd:${target}:queue:${mode}` };
}
export async function budget<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('本地依赖等待超时')), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
async function connect(url: string, target: DataTarget, worker: boolean) {
  const redis = new Redis(url, { lazyConnect: true, enableReadyCheck: false, disableClientInfo: true,
    enableOfflineQueue: worker, maxRetriesPerRequest: worker ? null : 1, connectTimeout: 500,
    ...(worker ? {} : { commandTimeout: 1500 }), retryStrategy: worker ? times => Math.min(times * 100, 1000) : () => null });
  redis.on('error', () => { /* 由调用层记录脱敏依赖状态。 */ });
  try {
    await budget(redis.connect(), 1800);
    if (await budget(redis.get(`rd:${target}:queue:environment`), 1500) !== `${DATA_PROJECT}/${target}/queue`) throw new Error('队列实例marker不符');
    return redis;
  } catch { redis.disconnect(); throw new Error('专用队列暂不可用或marker不符'); }
}
export async function createProducer(url: string, target: DataTarget, mode: DataMode, name?: string) {
  const identity = queueIdentity(target, mode, name);
  const redis = await connect(url, target, false);
  const queue = new Queue<TaskMessage>(identity.name, { connection: redis, prefix: identity.prefix, skipWaitingForReady: true,
    defaultJobOptions: { attempts: 1, removeOnComplete: { count: 100 }, removeOnFail: { count: 100 } } });
  queue.on('error', () => {});
  try { await budget(queue.waitUntilReady(), 1800); }
  catch { redis.disconnect(); await budget(queue.close(), 2000).catch(() => {}); throw new Error('队列初始化失败'); }
  return { queue, close: async () => { redis.disconnect(); await budget(queue.close(), 2000).catch(() => {}); } };
}
export async function createWorker(url: string, target: DataTarget, mode: DataMode, processor: (job: Job<TaskMessage>) => Promise<unknown>,
  options: { name?: string; concurrency?: number; lockDuration?: number; stalledInterval?: number } = {}) {
  const identity = queueIdentity(target, mode, options.name);
  const concurrency = options.concurrency ?? 2;
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('worker并发需1..4');
  const redis = await connect(url, target, true);
  const worker = new Worker<TaskMessage>(identity.name, processor, { connection: redis, prefix: identity.prefix,
    concurrency, autorun: false, lockDuration: options.lockDuration ?? 15000, stalledInterval: options.stalledInterval ?? 5000, maxStalledCount: 2 });
  worker.on('error', () => {});
  try { await budget(worker.waitUntilReady(), 2000); }
  catch { redis.disconnect(); await budget(worker.close(true), 2000).catch(() => {}); throw new Error('worker初始化失败'); }
  // 首次就选择force，不尝试把已经存在的closing Promise“升级”为force。
  // 调用者须先取消自己的处理器/心跳；force只关闭队列资源，不撤销PG已提交结果。
  return { worker, close: async (force = true) => {
    try { await budget(worker.close(force), 5000); }
    catch { await budget(worker.disconnect(), 1500).catch(() => {}); }
    finally { redis.disconnect(); }
  } };
}
