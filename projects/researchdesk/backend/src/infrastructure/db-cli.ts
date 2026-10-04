import { readFile, stat } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { resolve } from 'node:path';
import { createPool, closePool } from './database.js';
import { migrateDatabase, seedDatabase, databaseStatus, resetTestDatabase, backendProjectRoot } from './migrations.js';

const args = process.argv.slice(2);
const action = args[0];
const targetIndex = args.indexOf('--target');
const target = targetIndex >= 0 ? args[targetIndex + 1] : undefined;
if (!['migrate', 'seed', 'status', 'test-reset'].includes(action ?? '') || !['dev', 'test'].includes(target ?? '')
  || args.length !== 3 || args[1] !== '--target') {
  console.error('用法：db-cli.ts migrate|seed|status|test-reset --target dev|test；缺少目标拒绝执行。');
  process.exitCode = 2;
} else {
  let pool: ReturnType<typeof createPool> | undefined;
  try {
    const envFile = resolve(backendProjectRoot(), `../../../environments/backend/.env.${target}`);
    if (((await stat(envFile)).mode & 0o077) !== 0) throw new Error('专用配置文件权限必须为600。');
    const config = parseEnv(await readFile(envFile, 'utf8'));
    if (config.BACKEND_ENV !== target || !config.MIGRATION_DATABASE_URL) throw new Error('专用迁移配置与目标不符。');
    pool = createPool(config.MIGRATION_DATABASE_URL);
    const status = await databaseStatus(pool);
    if (status.target !== target) throw new Error('实际数据库目标与命令参数不符。');
    if (action === 'migrate') await migrateDatabase(pool);
    if (action === 'seed') await seedDatabase(pool, config.BACKEND_SEED_PASSWORD ?? '');
    if (action === 'test-reset') {
      if (target !== 'test') throw new Error('test-reset 只允许明确的 test 目标。');
      await resetTestDatabase(pool);
    }
    console.log(JSON.stringify({ action, ...(await databaseStatus(pool)) }, null, 2));
  } catch (cause) {
    // 工具错误不输出连接串、SQL或密码记录。
    const message = cause instanceof Error ? cause.message : '数据库工具失败。';
    console.error(message.replace(/postgres(?:ql)?:\/\/\S+/g, '[REDACTED_DATABASE_URL]'));
    process.exitCode = 1;
  } finally { if (pool) await closePool(pool); }
}
