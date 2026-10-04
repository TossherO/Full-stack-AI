import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

export function testConfiguration() {
  const file = resolve(process.cwd(), '../../../environments/backend/.env.test');
  let env: ReturnType<typeof parseEnv>;
  try { env = parseEnv(readFileSync(file, 'utf8')); }
  catch { throw new Error('真实数据库测试缺少专用.env.test；先按环境README初始化test，不允许回退开发库或跳过。'); }
  if (!env.DATABASE_URL || !env.MIGRATION_DATABASE_URL || !env.SESSION_SECRET || env.BACKEND_ENV !== 'test')
    throw new Error('测试环境配置不完整');
  for (const value of [env.DATABASE_URL, env.MIGRATION_DATABASE_URL]) {
    const url = new URL(value);
    if (url.hostname !== '127.0.0.1' || url.port !== '15433' || url.pathname !== '/researchdesk_test') throw new Error('测试数据库目标不在白名单');
  }
  return { databaseUrl: env.DATABASE_URL, migrationUrl: env.MIGRATION_DATABASE_URL, secret: env.SESSION_SECRET,
    password: env.BACKEND_SEED_PASSWORD ?? 'LearningOnly-2026!', origin: 'http://127.0.0.1:5173' };
}
