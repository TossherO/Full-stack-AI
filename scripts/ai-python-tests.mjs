import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { resolve } from 'node:path';
import { root, aiPython, readConfig, privateFile } from '../environments/ai/native-ai-control.mjs';

// 仅显式test专项拥有精确UUID清理凭据，服务运行器不读取setup文件。
const args = process.argv.slice(2);
if (args.some(arg => !['--reference', '--postgres'].includes(arg))) throw new Error('仅允许--reference/--postgres');
const postgres = args.includes('--postgres'), reference = args.includes('--reference');
if (postgres && !reference) throw new Error('PG制作方专项须显式--reference');
const env = { PATH: process.env.PATH, LANG: 'C.UTF-8' };
const tests = postgres ? ['tests/test_postgres.py'] : [];
if (postgres) {
  const cfg = readConfig('test'), setupPath = resolve(root, 'environments/ai/.setup.test');
  privateFile(setupPath);
  const setup = parseEnv(readFileSync(setupPath, 'utf8'));
  if (setup.AI_ENV !== 'test' || setup.AI_PROJECT !== cfg.AI_PROJECT) throw new Error('setup marker不符');
  Object.assign(env, cfg, { AI_IMPLEMENTATION: 'reference', AI_TEST_INTEGRATION: '1', AI_TEST_SETUP_DSN: setup.AI_SETUP_DSN_REFERENCE });
}
const result = spawnSync(aiPython, ['-m', 'pytest', ...tests, ...(reference ? ['--implementation', 'reference'] : [])], {
  cwd: resolve(root, 'projects/researchdesk/ai-service'), env, stdio: 'inherit', timeout: 90000,
});
if (result.error) console.error('Python测试超时或启动失败；不输出私有配置。');
process.exitCode = result.status ?? 1;
