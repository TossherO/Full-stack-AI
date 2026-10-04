import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { parseEnv } from 'node:util';
import { assertReleaseProfile } from './infrastructure/roots.js';
import { createApp } from './app.js';
import { createPool, closePool } from './infrastructure/database.js';
import { hashPassword } from './infrastructure/password.js';
import { LearnerRepository } from './learner/repository.js';
import { MemoryRepository } from './reference/memory-repository.js';
import { PgRepository } from './reference/pg-repository.js';
import { databaseStatus } from './infrastructure/migrations.js';
import { loadDataEnvironment, createDataRepository } from './data/infrastructure/runtime.js';
import { PgIdentityReader } from './data/infrastructure/identity.js';
import { VersionedDocumentCache } from './data/infrastructure/cache.js';
import { createDataRouter } from './data/router.js';
import { loadAiEnvironment, createAiRepository } from './ai/infrastructure/runtime.js';
import { createAiRouter } from './ai/router.js';

// npm run 的 cwd 是后端项目；不从仓库根目录提供静态文件。
const target = process.argv.includes('--test-env') ? 'test' : 'dev';
const implementation = process.argv.includes('--reference') ? 'reference' : 'learner';
const roots = assertReleaseProfile(target, implementation);
const envPath = resolve(roots.workspaceRoot, `environments/backend/.env.${target}`);
let releaseConfiguration: ReturnType<typeof parseEnv> | undefined;
if (roots.releaseId) {
  try {
    const info = statSync(envPath);
    if (realpathSync(envPath) !== envPath || !info.isFile() || info.uid !== process.getuid?.() || (info.mode & 0o777) !== 0o600) throw new Error();
    releaseConfiguration = parseEnv(readFileSync(envPath, 'utf8'));
    if (releaseConfiguration.BACKEND_ENV !== target) throw new Error();
  } catch { throw new Error('发布运行缺少安全的专用后端配置'); }
} else if (existsSync(envPath)) loadEnvFile(envPath);
const stage = process.argv.includes('--memory') ? 'memory' : 'pg';
if (roots.releaseId && stage === 'memory') throw new Error('发布产物不允许内存身份模式');
const aiEnabled = process.argv.includes('--ai');
const dataEnabled = process.argv.includes('--data') || aiEnabled;
if (dataEnabled && stage !== 'pg') throw new Error('数据扩展不能使用内存身份/存储模式');
const dataEnvironment = dataEnabled ? await loadDataEnvironment(target) : undefined;
const aiEnvironment = aiEnabled ? await loadAiEnvironment(target, implementation) : undefined;
const port = implementation === 'reference' ? 3001 : Number(process.env.PORT ?? 3000);
const appOrigin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173';
if (!['http://127.0.0.1:5173', 'http://127.0.0.1:4173'].includes(appOrigin)) throw new Error('只允许本地5173/4173浏览器来源');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT 不符合本地运行约束');
const configuration = releaseConfiguration ?? process.env;
const databaseUrl = dataEnvironment?.databaseUrl ?? configuration.DATABASE_URL;
const sessionSecret = dataEnvironment?.sessionSecret ?? configuration.SESSION_SECRET;
if (stage === 'pg' && (!databaseUrl || !sessionSecret)) throw new Error('先初始化原生PG和.env.dev；不自动回退内存');
const pool = stage === 'pg' ? createPool(databaseUrl!) : undefined;
if (pool) {
  try {
    const status = await databaseStatus(pool);
    if (status.target !== target || status.role !== `researchdesk_${target}_app` || status.pending.length > 0)
      throw new Error('数据库目标、业务角色或迁移状态不符合启动条件');
  } catch { await closePool(pool); throw new Error('数据库未就绪或不属于所选本地环境；先执行环境初始化和迁移'); }
}
const repository = implementation === 'learner' ? new LearnerRepository(pool) : pool ? new PgRepository(pool) : new MemoryRepository();
const dataRepository = dataEnabled ? createDataRepository(pool!, implementation, target) : undefined;
const cache = dataRepository && dataEnvironment ? new VersionedDocumentCache(dataRepository, dataEnvironment.cacheUrl, target, implementation) : undefined;
const aiRepository = aiEnvironment ? createAiRepository(pool!, implementation, target) : undefined;
const aiRoutes = aiRepository ? createAiRouter(aiRepository) : undefined;
const dummyHash = await hashPassword('dummy-not-a-real-account');
const setup = createApp({ repository, pool, stage, implementation, dummyHash,
  identity: dataEnabled ? new PgIdentityReader(pool!) : undefined,
  dataRouter: dataRepository ? createDataRouter(dataRepository, cache) : undefined,
  aiRouter: aiRoutes?.router,
  allowDevIdentity: stage === 'memory', appOrigin,
  sessionSecret: sessionSecret ?? 'local-memory-demo-not-for-production-0000',
  logger: event => console.info(JSON.stringify(event)),
});
const server = setup.app.listen(port, '127.0.0.1', () => console.info(`ResearchDesk ${implementation}/${stage}: http://127.0.0.1:${port}`));
server.on('error', async error => { console.error(`启动失败：${(error as NodeJS.ErrnoException).code ?? 'SERVER_ERROR'}`); aiRoutes?.closeAiStreams(); cache?.close(); await setup.close(); if (pool) await closePool(pool); process.exitCode = 1; });
let closing = false;
async function close() {
  if (closing) return; closing = true;
  aiRoutes?.closeAiStreams();
  server.closeIdleConnections();
  const guard = setTimeout(() => server.closeAllConnections(), 5500);
  await new Promise<void>(resolveClose => server.close(() => resolveClose()));
  clearTimeout(guard); cache?.close(); await setup.close(); if (pool) await closePool(pool);
}
process.once('SIGINT', () => void close()); process.once('SIGTERM', () => void close());
