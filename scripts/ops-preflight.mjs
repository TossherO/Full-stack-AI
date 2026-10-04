import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { root, local, caddy, prepare, command, argumentsOf, failClosed, writePrivate } from '../environments/ops/lib.mjs';
try {
  const args = argumentsOf(process.argv.slice(2), ['runtime']); prepare();
  const os = readFileSync('/etc/os-release', 'utf8');
  const report = { node: process.version, npm: command('npm', ['--version'], { quiet: true }), linuxDistribution: os.match(/^PRETTY_NAME="(.+)"$/m)?.[1], browser: /VERSION_ID="20\.04"/.test(os) ? 'unsupported-linux-use-authorized-windows-edge' : 'needs-browser-spike', caddy: existsSync(caddy) ? command(caddy, ['version'], { quiet: true }).split(' ')[0] : 'not-installed', remoteCI: 'not-run', realModel: 'disabled' };
  if (report.npm !== '11.19.0') throw new Error('NPM_VERSION');
  if (args.runtime) {
    const { environmentCheck } = await import('../environments/ai/native-ai-control.mjs'); report.python = environmentCheck();
    report.postgres = JSON.parse(command(process.execPath, [resolve(root, 'environments/backend/native-control.mjs'), 'status', 'test'], { quiet: true }));
    for (const kind of ['cache', 'queue']) report[kind] = JSON.parse(command(process.execPath, [resolve(root, 'environments/data/native-redis-control.mjs'), 'status', 'test', kind], { quiet: true }));
  }
  writePrivate(resolve(local, 'reports/environment.json'), report); console.info(JSON.stringify(report, null, 2));
} catch (e) { failClosed(e); }
