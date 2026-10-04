import { Redis } from "ioredis";
import { Queue, Worker } from "bullmq";
import type { Job } from "bullmq";
import { z } from "zod";
import type { AiMode, AiTarget } from "../contracts/index.js";
import { budget } from "../../data/infrastructure/queue.js";
import { DATA_PROJECT } from "../../data/infrastructure/runtime.js";
export const aiMessage = z
  .object({
    taskId: z.string().uuid(),
    generation: z.number().int().min(1).max(100),
  })
  .strict();
export type AiMessage = z.infer<typeof aiMessage>;
export function aiQueueIdentity(
  target: AiTarget,
  mode: AiMode,
  name = "ai-tasks",
) {
  if (
    name !== "ai-tasks" &&
    (target !== "test" || !/^test-ai-[a-zA-Z0-9_-]{1,60}$/.test(name))
  )
    throw new Error("AI队列名不符");
  return { name, prefix: `rd:${target}:queue:${mode}:ai` };
}
async function connect(url: string, target: AiTarget, worker = false) {
  const redis = new Redis(url, {
    lazyConnect: true,
    enableReadyCheck: false,
    disableClientInfo: true,
    enableOfflineQueue: worker,
    maxRetriesPerRequest: worker ? null : 1,
    connectTimeout: 500,
    ...(worker ? {} : { commandTimeout: 1500 }),
    retryStrategy: worker ? (n) => Math.min(100 * n, 1000) : () => null,
  });
  redis.on("error", () => {});
  try {
    await budget(redis.connect(), 1800);
    if (
      (await budget(redis.get(`rd:${target}:queue:environment`), 1500)) !==
      `${DATA_PROJECT}/${target}/queue`
    )
      throw new Error("marker");
    return redis;
  } catch {
    redis.disconnect();
    throw new Error("AI队列marker或连接不符");
  }
}
export async function createAiProducer(
  url: string,
  target: AiTarget,
  mode: AiMode,
  name?: string,
) {
  const identity = aiQueueIdentity(target, mode, name),
    redis = await connect(url, target),
    queue = new Queue<AiMessage>(identity.name, {
      connection: redis,
      prefix: identity.prefix,
      skipWaitingForReady: true,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 100 },
      },
    });
  queue.on("error", () => {});
  try {
    await budget(queue.waitUntilReady(), 1800);
  } catch {
    redis.disconnect();
    await budget(queue.close(), 2000).catch(() => {});
    throw new Error("AI队列初始化失败");
  }
  return {
    queue,
    close: async () => {
      redis.disconnect();
      await budget(queue.close(), 2000).catch(() => {});
    },
  };
}
export async function createAiWorker(
  url: string,
  target: AiTarget,
  mode: AiMode,
  processor: (job: Job<AiMessage>) => Promise<unknown>,
  options: { name?: string; concurrency?: number } = {},
) {
  const concurrency = options.concurrency ?? 1;
  if (concurrency < 1 || concurrency > 2 || !Number.isInteger(concurrency))
    throw new Error("AI并发只允许1..2");
  const identity = aiQueueIdentity(target, mode, options.name),
    redis = await connect(url, target, true),
    worker = new Worker<AiMessage>(identity.name, processor, {
      connection: redis,
      prefix: identity.prefix,
      concurrency,
      autorun: false,
      lockDuration: 15000,
      stalledInterval: 5000,
      maxStalledCount: 2,
    });
  worker.on("error", () => {});
  try {
    await budget(worker.waitUntilReady(), 2000);
  } catch {
    redis.disconnect();
    await budget(worker.close(true), 2000).catch(() => {});
    throw new Error("AI worker初始化失败");
  }
  return {
    worker,
    close: async () => {
      try {
        await budget(worker.close(true), 4000);
      } catch {
        await budget(worker.disconnect(), 1000).catch(() => {});
      } finally {
        redis.disconnect();
      }
    },
  };
}
