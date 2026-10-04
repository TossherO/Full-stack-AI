import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import type { Pool } from 'pg';
import { createPool, closePool } from '../../infrastructure/database.js';
import { databaseStatus } from '../../infrastructure/migrations.js';
import { assertReleaseProfile, workspaceRoot } from '../../infrastructure/roots.js';
import { idSchema } from '../../contracts/index.js';
import { ReferenceDataRepository } from '../reference/repository.js';
import { LearnerDataRepository } from '../learner/repository.js';

export type DataTarget = 'dev' | 'test';
export type DataMode = 'learner' | 'reference';
export const DATA_PROJECT = 'fullstack-ai/researchdesk/data/v1';
export interface DataEnvironment {
  target: DataTarget; databaseUrl: string; sessionSecret: string; cacheUrl: string; queueUrl: string;
}
// Historical name kept for AI runtime callers; private state is in the workspace.
export const repositoryRoot = workspaceRoot;
async function privateConfig(path: string) {
  if (await realpath(path) !== path || ((await stat(path)).mode & 0o077) !== 0) throw new Error('专用配置路径/600权限不符合要求');
  return parseEnv(await readFile(path, 'utf8'));
}
/** 配置只取专用私有文件；不采用继承的DATABASE_URL/Redis地址回退。 */
export async function loadDataEnvironment(target: DataTarget): Promise<DataEnvironment> {
  assertReleaseProfile(target);
  const root = repositoryRoot();
  const backend = await privateConfig(resolve(root, `environments/backend/.env.${target}`));
  const data = await privateConfig(resolve(root, `environments/data/.env.${target}`));
  if (backend.BACKEND_ENV !== target || data.DATA_ENV !== target || data.DATA_REDIS_PROJECT !== DATA_PROJECT) throw new Error('环境标记不符');
  if (!backend.DATABASE_URL || !backend.SESSION_SECRET || Buffer.byteLength(backend.SESSION_SECRET) < 32) throw new Error('缺少专用业务数据库/会话配置');
  const pg = new URL(backend.DATABASE_URL);
  if (pg.protocol !== 'postgresql:' || pg.hostname !== '127.0.0.1' || pg.port !== (target === 'dev' ? '15432' : '15433')
    || pg.pathname !== `/researchdesk_${target}` || decodeURIComponent(pg.username) !== `researchdesk_${target}_app` || !pg.password || pg.search || pg.hash) throw new Error('数据库目标不符');
  for (const [kind, field] of [['cache', 'CACHE_URL'], ['queue', 'QUEUE_URL']] as const) {
    if (!data[field]) throw new Error('缺少Redis专用配置');
    const url = new URL(data[field]);
    const port = (target === 'dev' ? 16379 : 16381) + (kind === 'queue' ? 1 : 0);
    if (url.protocol !== 'redis:' || url.hostname !== '127.0.0.1' || Number(url.port) !== port || url.pathname !== '/0'
      || decodeURIComponent(url.username) !== `researchdesk_${target}_${kind}` || !/^[a-f0-9]{48}$/.test(url.password) || url.search || url.hash) throw new Error('Redis目标不符');
    const directory = resolve(root, `.local/data/instances/${target}-${kind}`);
    if (await realpath(directory) !== directory || ((await stat(directory)).mode & 0o077) !== 0) throw new Error('Redis目录不符');
    const marker = await privateConfig(resolve(root, `environments/data/.env.${target}`));
    if (marker.DATA_REDIS_PROJECT !== DATA_PROJECT || (await readFile(resolve(directory, '.project'), 'utf8')).trim() !== `${DATA_PROJECT}/${target}/${kind}`) throw new Error('Redis实例标记不符');
  }
  return { target, databaseUrl: backend.DATABASE_URL, sessionSecret: backend.SESSION_SECRET, cacheUrl: data.CACHE_URL!, queueUrl: data.QUEUE_URL! };
}
export async function openDataPool(environment: DataEnvironment): Promise<Pool> {
  const pool = createPool(environment.databaseUrl);
  try {
    const status = await databaseStatus(pool);
    if (status.target !== environment.target || status.role !== `researchdesk_${environment.target}_app` || status.pending.length) throw new Error('数据库角色或迁移尚未就绪');
    return pool;
  } catch { await closePool(pool); throw new Error('数据模块数据库未就绪或目标不符'); }
}
export function dataTestScope(target: DataTarget, environment: NodeJS.ProcessEnv = process.env) {
  const name = environment.DATA_TEST_QUEUE_NAME, owner = environment.DATA_TEST_SCOPE_OWNER;
  if ((name !== undefined || owner !== undefined) && (target !== 'test' || !name || !owner
    || !/^test-[a-zA-Z0-9_-]{1,70}$/.test(name) || !idSchema.safeParse(owner).success))
    throw new Error('数据测试隔离需要test目标、随机队列名与UUID owner同时匹配');
  return owner;
}
export function createDataRepository(pool: Pool, mode: DataMode, target: DataTarget = 'dev') {
  assertReleaseProfile(target, mode);
  const testScopeOwner = dataTestScope(target);
  return mode === 'reference' ? new ReferenceDataRepository(pool, { target, testScopeOwner }) : new LearnerDataRepository(pool);
}
export function runtimeArguments() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--reference', '--test-env'].includes(arg))) throw new Error('仅接受--reference/--test-env');
  const target = args.includes('--test-env') ? 'test' as const : 'dev' as const;
  const mode = args.includes('--reference') ? 'reference' as const : 'learner' as const;
  dataTestScope(target); assertReleaseProfile(target, mode);
  if (process.env.DATA_TEST_CHECKPOINT && (target !== 'test' || !dataTestScope(target)
    || !['claimed', 'computed', 'after-result', 'after-enqueue'].includes(process.env.DATA_TEST_CHECKPOINT)))
    throw new Error('数据故障barrier需要test专用owner/随机队列和白名单窗口');
  return { target, mode };
}
