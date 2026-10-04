import { readFileSync, existsSync } from 'node:fs';
import { release, arch } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const workspace = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const lock = JSON.parse(readFileSync(resolve(workspace, 'environments/ops/tools.lock.json'), 'utf8'));
let platformSupported = false, platform = process.platform;
if (process.platform === 'linux') {
  const data = readFileSync('/etc/os-release', 'utf8');
  const id = /^ID=["']?([^"'\n]+)/m.exec(data)?.[1], version = /^VERSION_ID=["']?([^"'\n]+)/m.exec(data)?.[1];
  platform = `${id ?? 'unknown'} ${version ?? 'unknown'}`;
  platformSupported = (id === 'ubuntu' && ['22.04', '24.04', '26.04'].includes(version)) || (id === 'debian' && ['12', '13'].includes(version));
} else if (process.platform === 'win32') {
  platform = `Windows build ${release()}`; platformSupported = Number(release().split('.')[2]) >= 22000;
}
let packageVersion = 'not-installed';
const packageFile = resolve(workspace, 'projects/researchdesk/e2e/node_modules/@playwright/test/package.json');
if (existsSync(packageFile)) packageVersion = JSON.parse(readFileSync(packageFile, 'utf8')).version;
const report = { readOnly: true, node: process.version, requiredNode: lock.node.version, platform, architecture: arch(), playwright: packageVersion, requiredPlaywright: lock.playwright.version, platformSupported, browserLaunch: 'not-run', publicOriginConnectivity: 'not-run', recommendation: platformSupported ? 'Run explicit native browser spike; metadata is not acceptance.' : 'Use authorized isolated Windows11 Node with existing Edge; do not install Linux browser here.' };
console.info(JSON.stringify(report, null, 2));
if (!platformSupported || arch() !== 'x64' || process.version !== `v${lock.node.version}` || packageVersion !== lock.playwright.version) process.exitCode = 1;
