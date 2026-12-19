import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { openLocal } from './database.ts';
import type { DB } from './database.ts';
import type { Question, Result } from '../../packages/contracts/index.ts';
import { answer, modelsFromEnv } from '../../packages/engine/answer.ts';
import type { Models } from '../../packages/engine/answer.ts';
import { sources } from './store.ts';

export async function claim(db: DB, now = Date.now()) {
  return db.tx(async (q) => {
    // Never replay a model request after losing its response.
    await q(
      `UPDATE rd_jobs SET status=CASE WHEN status='cancel_requested' THEN 'cancelled'
    WHEN usage='pending' OR attempts>=2 THEN 'failed' ELSE 'queued' END,
    error=CASE WHEN usage='pending' OR attempts>=2 THEN '执行中断，调用结果可能未知' ELSE '' END,
    usage=CASE WHEN usage='pending' THEN 'unknown' ELSE usage END, revision=revision+1,token=NULL
    WHERE status IN ('running','cancel_requested') AND lease_until<=?`,
      now,
    );
    const [job] = await q(
      "SELECT * FROM rd_jobs WHERE status='queued' ORDER BY created,id LIMIT 1" +
        (db.kind === 'postgres' ? ' FOR UPDATE SKIP LOCKED' : ''),
    );
    if (!job) return;
    const input: Question = JSON.parse(job.payload);
    const token = randomUUID();
    const external = input.mode !== 'extract' || ['hybrid', 'vector'].includes(input.strategy);
    await q(
      "UPDATE rd_jobs SET status='running',token=?,lease_until=?,attempts=attempts+1,revision=revision+1,usage=? WHERE id=?",
      token,
      now + 60000,
      external ? 'pending' : 'none',
      job.id,
    );
    const docs = await sources(q, job.owner, input.sources);
    return { id: String(job.id), input, docs, token, external };
  });
}
type Claim = NonNullable<Awaited<ReturnType<typeof claim>>>;
export async function finish(db: DB, job: Claim, result?: Result, now = Date.now()) {
  return db.tx(async (q) => {
    const [written] = await q(
      `UPDATE rd_jobs SET
     status=CASE WHEN status='cancel_requested' THEN 'cancelled' ELSE ? END,
     result=CASE WHEN status='cancel_requested' THEN NULL ELSE ? END,
     error=CASE WHEN status='cancel_requested' THEN '' ELSE ? END,
     usage=?, token=NULL, revision=revision+1
     WHERE id=? AND token=? AND status IN ('running','cancel_requested') AND lease_until>? RETURNING status`,
      result ? 'done' : 'failed',
      result ? JSON.stringify(result) : null,
      result ? '' : '执行失败。请检查模型、输出格式和引用范围。',
      job.external ? (result ? 'returned' : 'unknown') : 'none',
      job.id,
      job.token,
      now,
    );
    return written?.status;
  });
}
export async function step(db: DB, models: Models, delay = 0) {
  const job = await claim(db);
  if (!job) return false;
  const controller = new AbortController();
  const check = async () => {
    const alive = await db.tx(
      async (q) =>
        await q(
          "SELECT id FROM rd_jobs WHERE id=? AND token=? AND status='running' AND lease_until>?",
          job.id,
          job.token,
          Date.now(),
        ),
    );
    if (!alive.length) controller.abort();
  };
  const timer = setInterval(() => {
    void check().catch(() => controller.abort());
  }, 180);
  let result: Result | undefined;
  try {
    if (delay) await pause(delay);
    await check();
    controller.signal.throwIfAborted();
    result = await answer(
      job.input,
      job.docs,
      models,
      AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]),
    );
  } catch {
    /* Persist a small, redacted error. */
  } finally {
    clearInterval(timer);
  }
  await finish(db, job, result);
  return true;
}
export function startWorker(db: DB, models: Models, delay = 0) {
  let stop = false;
  const loop = (async () => {
    while (!stop) {
      try {
        if (!(await step(db, models, delay))) await pause(160);
      } catch {
        console.error('任务轮询失败，请检查存储服务');
        await pause(1000);
      }
    }
  })();
  return async () => {
    stop = true;
    await loop;
  };
}
if (import.meta.main) {
  const db = await openLocal();
  const stop = startWorker(db, modelsFromEnv());
  console.log('ResearchDesk worker 已启动');
  for (const s of ['SIGINT', 'SIGTERM'])
    process.once(s, async () => {
      await stop();
      await db.close();
    });
}
