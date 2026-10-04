import { readFileSync, existsSync, mkdirSync, chmodSync, realpathSync, lstatSync, writeFileSync, renameSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const workspace = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const local = resolve(workspace, '.local/ops');
const nodeRoot = resolve(local, 'windows-node');
const lock = JSON.parse(readFileSync(resolve(workspace, 'environments/ops/tools.lock.json'), 'utf8')).windowsNode;
const marker = 'fullstack-ai/researchdesk/ops/windows-node/v1';
const action = process.argv[2]; const mode = process.argv[3]; const descriptor = process.argv[4];
if (process.platform !== 'linux' || process.version !== 'v24.21.0') throw new Error('Use fixed Linux Node24.21.0 as the WSL coordinator; native Windows uses windows-client.ps1.');
if (!['prepare-node', 'prepare-client', 'refresh-client', 'spike', 'run'].includes(action) || (action !== 'run' && process.argv.length !== 3) || (action === 'run' && (process.argv.length !== 5 || !['reference', 'learner', 'negative'].includes(mode)))) throw new Error('Use prepare-node|prepare-client|refresh-client|spike, or run reference|learner|negative <explicit browser-public.json>.');
function boundedPath(path) {
  if (!(path === local || path.startsWith(`${local}/`))) throw new Error('Private browser target outside .local/ops.');
  let current = path;
  while (current.startsWith(local)) {
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) throw new Error('Symlink private browser target rejected.');
    const next = resolve(current, '..'); if (next === current) break; current = next;
  }
  return path;
}
function command(binary, args, options = {}) {
  const result = spawnSync(binary, args, { cwd: workspace, encoding: 'utf8', timeout: 180000, stdio: 'inherit', ...options });
  if (result.error || result.status !== 0) throw new Error(`Bounded browser operation failed (${binary}); private targets preserved.`);
  return result.stdout;
}
function privateTree(directory) {
  boundedPath(directory); if (!existsSync(directory)) return;
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink()) throw new Error('Unexpected symlink in private Windows outputs.');
  if (stat.isDirectory()) { chmodSync(directory, 0o700); for (const name of readdirSync(directory)) privateTree(resolve(directory, name)); }
  else if (stat.isFile()) chmodSync(directory, 0o600);
  else throw new Error('Unexpected non-file in private Windows outputs.');
}
if (!existsSync(resolve(local, '.project')) || readFileSync(resolve(local, '.project'), 'utf8').trim() !== 'fullstack-ai/researchdesk/ops/v1' || realpathSync(local) !== local || (lstatSync(local).mode & 0o077) !== 0) throw new Error('WSL controller must prepare the correct private ops root first.');
if (action === 'prepare-node') {
  boundedPath(nodeRoot);
  if (existsSync(nodeRoot)) {
    if (!existsSync(resolve(nodeRoot, '.project')) || readFileSync(resolve(nodeRoot, '.project'), 'utf8').trim() !== marker) throw new Error('Unknown portable runtime directory; no overwrite.');
  } else { mkdirSync(nodeRoot, { mode: 0o700 }); writeFileSync(resolve(nodeRoot, '.project'), `${marker}\n`, { flag: 'wx', mode: 0o600 }); }
  chmodSync(nodeRoot, 0o700);
  const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
  const archive = boundedPath(resolve(nodeRoot, lock.asset)), sums = boundedPath(resolve(nodeRoot, 'SHASUMS256.txt'));
  for (const [file, url] of [[sums, lock.checksumsUrl], [archive, lock.url]]) {
    if (existsSync(file)) continue;
    const temporary = boundedPath(`${file}.partial`);
    if (existsSync(temporary)) throw new Error('Previous exact download target exists; review it rather than overwrite.');
    writeFileSync(temporary, '', { flag: 'wx', mode: 0o600 });
    command('curl', ['--fail', '--silent', '--show-error', '--connect-timeout', '15', '--max-time', '120', '--output', temporary, url]);
    chmodSync(temporary, 0o600); renameSync(temporary, file);
  }
  if (!readFileSync(sums, 'utf8').split('\n').includes(`${lock.sha256}  ${lock.asset}`) || hash(archive) !== lock.sha256) throw new Error('Official ZIP checksum mismatch.');
  const runtime = boundedPath(resolve(nodeRoot, 'node-v24.21.0-win-x64'));
  if (!existsSync(runtime)) {
    const entries = command('unzip', ['-Z1', archive], { stdio: 'pipe' }).trim().split('\n');
    if (entries.length > 20000 || entries.some(path => !path.startsWith('node-v24.21.0-win-x64/') || path.includes('\\') || path.split('/').includes('..') || path.startsWith('/'))) throw new Error('Unsafe ZIP entry.');
    command('unzip', ['-q', archive, '-d', nodeRoot]);
  }
  if (hash(boundedPath(resolve(runtime, 'node.exe'))) !== lock.nodeExeSha256) throw new Error('Portable node.exe checksum mismatch.');
  command('chmod', ['-R', 'u+rwX,go-rwx', runtime]);
  console.info(JSON.stringify({ portableWindowsNode: lock.version, archiveSha256: lock.sha256, nodeExeSha256: lock.nodeExeSha256, installedSystemWide: false, nodeExecution: 'not-run' }));
} else {
  const script = resolve(workspace, 'projects/researchdesk/e2e/windows-client.ps1');
  const toWindows = path => command('wslpath', ['-w', path], { stdio: 'pipe' }).trim();
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', toWindows(script), '-RepoRoot', toWindows(workspace), '-Action', action === 'prepare-client' ? 'prepare' : action === 'refresh-client' ? 'refresh' : action];
  if (action === 'run') {
    const path = boundedPath(resolve(descriptor));
    if (!path.endsWith('/browser-public.json') || !existsSync(path) || !lstatSync(path).isFile() || (lstatSync(path).mode & 0o077) !== 0) throw new Error('Explicit private public descriptor required.');
    args.push('-Mode', mode, '-Descriptor', toWindows(path));
  }
  // Powershell uses -NoProfile. No shell text interpolation, personal queries or system installation.
  try { command('powershell.exe', args, { timeout: action === 'run' ? 13 * 60_000 : 180000 }); }
  finally {
    privateTree(resolve(local, 'windows-e2e')); privateTree(resolve(local, 'browser'));
    if (action === 'run') {
      const receipt = resolve(resolve(descriptor), '..', 'browser-sessions.json');
      if (existsSync(receipt)) privateTree(receipt);
    }
  }
}
