import { readFileSync, mkdirSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { release } from 'node:os';
import { readPublicDescriptor } from './public-descriptor.mjs';
export default function setup() {
  if (process.version !== 'v24.21.0') throw new Error('Browser tests require fixed Node 24.21.0.');
  if (process.platform === 'linux') {
    const os = readFileSync('/etc/os-release', 'utf8');
    const id = /^ID=["']?([^"'\n]+)/m.exec(os)?.[1];
    const version = /^VERSION_ID=["']?([^"'\n]+)/m.exec(os)?.[1];
    if (!(id === 'ubuntu' && ['22.04', '24.04', '26.04'].includes(version ?? '')) && !(id === 'debian' && ['12', '13'].includes(version ?? ''))) {
      throw new Error('Unsupported Linux for Playwright 1.63.0. Use the read-only browser preflight; do not install browsers here.');
    }
  } else if (process.platform !== 'win32') {
    throw new Error('This learning runner covers supported native Windows and supported Linux only.');
  }
  if (process.platform === 'win32' && Number(release().split('.')[2] ?? '0') < 22000) throw new Error('Native Windows 11+ is required; do not silently accept Windows 10.');
  const workspace = resolve(process.env.OPS_BROWSER_WORKSPACE ?? resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..'));
  const fixture = readPublicDescriptor(process.env.OPS_BROWSER_PUBLIC ?? resolve(workspace, '.local/ops/browser-public.json'));
  const requested = process.env.OPS_E2E_MODE ?? 'learner';
  if (fixture.mode !== (requested === 'negative' ? 'reference' : requested)) throw new Error('Descriptor/product mode must match the explicit browser implementation.');
  if (process.env.OPS_BROWSER_RUN_ID !== fixture.runId || process.env.OPS_BROWSER_RELEASE_ID !== fixture.releaseId) throw new Error('Run via run.mjs with the explicit current descriptor; report identity must match.');
  const dir = resolve(workspace, '.local/ops/browser');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') chmodSync(dir, 0o700);
}
