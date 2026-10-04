import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readPublicDescriptor } from './fixtures/public-descriptor.mjs';
const mode = process.argv[2];
if (!['reference', 'learner', 'negative'].includes(mode) || process.argv.length !== 3) {
  throw new Error('Use run.mjs reference|learner|negative; services are prepared by the ops controller.');
}
if (process.version !== 'v24.21.0') throw new Error('This runner requires Node 24.21.0.');
const executable = fileURLToPath(new URL('./node_modules/@playwright/test/cli.js', import.meta.url));
const workspace = resolve(process.env.OPS_BROWSER_WORKSPACE ?? fileURLToPath(new URL('../../..', import.meta.url)));
const fixture = readPublicDescriptor(process.env.OPS_BROWSER_PUBLIC ?? resolve(workspace, '.local/ops/browser-public.json'));
const result = spawnSync(process.execPath, [executable, 'test'], {
  cwd: fileURLToPath(new URL('.', import.meta.url)), stdio: 'inherit',
  env: { ...process.env, OPS_E2E_MODE: mode, OPS_BROWSER_RUN_ID: fixture.runId, OPS_BROWSER_RELEASE_ID: fixture.releaseId },
});
if (result.error) throw new Error('Playwright could not start; no service was changed.');
process.exitCode = result.status ?? 1;
