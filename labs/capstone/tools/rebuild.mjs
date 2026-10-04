// Run from the original workspace. No service or installation occurs on import/preflight.
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { project, ports, sha, exportRows, sourceIdentity, safePath, diskResources, assertFreePorts, coordinated, writePrivate, workspaceManifest, gib, toolFiles } from './rebuild-lib.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fail = code => { throw new Error(code); };
function runtime() {
  if (process.platform !== 'linux' || process.arch !== 'x64' || process.getuid() <= 0 || process.version !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()) fail('REBUILD_FIXED_LINUX_NODE');
  for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'AI_REAL_API_KEY', 'DEEPSEEK_API_KEY', 'SELENIUM_REMOTE_URL']) if (process.env[key]) fail('REBUILD_REAL_AND_REMOTE_DISABLED');
}
function query(binary, args) {
  const r = spawnSync(binary, args, { encoding: 'utf8', timeout: 15000, env: { PATH: process.env.PATH, LANG: 'C.UTF-8' } });
  if (r.error || r.status !== 0) fail('REBUILD_HOST_TOOL_REQUIRED');
  return r.stdout.trim();
}
export const archives = Object.freeze([
  { path: '.local/backend/downloads/m4-1.4.20.tar.xz', sha256: 'e236ea3a1ccf5f6c270b1c4bb60726f371fa49459a8eaaebc90b216b328daf2b', kind: 'official-native' },
  { path: '.local/backend/downloads/bison-3.8.2.tar.xz', sha256: '9bba0214ccf7f1079c5d59210045227bcf619519840ebfa80cd3849cff5a5bf2', kind: 'official-native' },
  { path: '.local/backend/downloads/flex-2.6.4.tar.gz', sha256: 'e87aae032bf07c26f85ac0ed3250998c37621d95f8bd748b31f15b33c45ee995', kind: 'official-native' },
  { path: '.local/backend/downloads/postgresql-18.6.tar.bz2', sha256: '555610c24d53e4316da5b7d3fc25c279d96856d5e0e23ee308c328c5fa881d9f', kind: 'official-native' },
  { path: '.local/data/downloads/redis-7.2.14.tar.gz', sha256: '21326da3f66c0aead4c8204c0ac52ff905337a77cadd169f75ac22835ea30025', kind: 'official-native' },
  { path: '.local/ai/pgvector-v0.8.7.tar.gz', sha256: '83d673c3b287cddbf3879f86215f043f2c2b56c69d37b2a77504910db1ed6e56', kind: 'official-native' },
  { path: '.local/ops/windows-node/node-v24.21.0-win-x64.zip', sha256: '158f7685b44de51f6c0df1d153526cbcd3e1bc739a8dfc607721cef75de9e541', kind: 'authorized-portable-windows' },
]);
export async function preflight() {
  runtime();
  const dependencies = ['gcc', 'make', 'perl', 'curl', 'tar', 'sha256sum', 'realpath', 'xz', 'bzip2', 'unzip', 'wslpath', 'powershell.exe', 'conda'];
  const commands = {};
  for (const binary of dependencies) commands[binary] = query('which', [binary]);
  if (query('npm', ['--version']) !== '11.19.0') fail('REBUILD_FIXED_NPM');
  const resource = diskResources(), rows = exportRows(root);
  for (const path of toolFiles) if (!rows.some(r => r.path === path)) fail('REBUILD_TOOL_CLOSURE');
  const locks = JSON.parse(readFileSync(resolve(root, 'environments/ops/ci.lock.json'), 'utf8')).locks;
  for (const [path, expected] of Object.entries(locks)) if (sha(readFileSync(safePath(resolve(root, path), root))) !== expected) fail('REBUILD_SOURCE_LOCK_DRIFT');
  const caches = archives.map(archive => {
    const path = safePath(resolve(root, archive.path), root);
    if (!existsSync(path)) return { ...archive, status: 'not-present-download-needed' };
    const info = lstatSync(path);
    if (!info.isFile() || info.uid !== process.getuid() || sha(readFileSync(path)) !== archive.sha256) fail('REBUILD_CACHE_HASH');
    return { ...archive, bytes: info.size, status: 'trusted-expected-sha-verified' };
  });
  await assertFreePorts();
  return { schemaVersion: 1, project, readOnly: true, status: 'passed', sourceTreeHash: sourceIdentity(root), fileCount: rows.length,
    sourceBytes: rows.reduce((sum, row) => sum + row.bytes, 0), fixedPorts: ports, resource, commands, caches,
    reuse: ['same host Linux/Windows OS', 'existing host nvm Node24.21.0 and npm11.19.0', 'existing Conda executable, not its base packages/env', 'hash-verified official archive caches', 'existing Edge, new browser contexts only'],
    nativeCondaIntegrity: 'explicit URLs fixed; no expected hash fragment in original lock; not a fully hash-locked native snapshot',
    browserLaunch: 'not-run', installation: 'not-run', remoteCI: 'not-run', publication: 'not-run', realAI: 'not-run' };
}
export async function exportWorkspace() {
  return coordinated(async () => {
    const checked = await preflight(), rows = exportRows(root), workspace = mkdtempSync('/tmp/rd-capstone-');
    chmodSync(workspace, 0o700);
    const manifest = { schemaVersion: 1, project, runId: `rebuild-${randomUUID()}`, workspace, origin: root, uid: process.getuid(), level: 'R2',
      hostFresh: false, sourceTreeHash: checked.sourceTreeHash, publicFiles: rows, status: 'pending', byteLimit: 4 * gib,
      reused: checked.reuse, preflight: checked, steps: [], services: [], childProcesses: [], cleanup: 'not-run',
      remoteCI: 'not-run', publication: 'not-run', realAI: 'not-run', createdAt: new Date().toISOString() };
    // Marker first: partial exports remain private and cannot be mistaken for a verified environment.
    writePrivate(resolve(workspace, '.capstone-rebuild.json'), manifest, workspace, true);
    for (const row of rows) {
      const from = safePath(resolve(root, row.path), root, { existing: true }), to = safePath(resolve(workspace, row.path), workspace);
      if (sha(readFileSync(from)) !== row.sha256) fail('REBUILD_SOURCE_CHANGED_DURING_EXPORT');
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); copyFileSync(from, to); chmodSync(to, 0o600);
    }
    if (sourceIdentity(root) !== checked.sourceTreeHash || sourceIdentity(workspace) !== checked.sourceTreeHash) fail('REBUILD_EXPORT_IDENTITY');
    // Copy only exact official archive bytes, never a native prefix, process record, DB or credentials.
    const cacheReceipts = [];
    for (const cache of checked.caches.filter(c => c.status === 'trusted-expected-sha-verified')) {
      const from = safePath(resolve(root, cache.path), root, { existing: true }), to = safePath(resolve(workspace, cache.path), workspace);
      if (sha(readFileSync(from)) !== cache.sha256) fail('REBUILD_CACHE_CHANGED');
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); copyFileSync(from, to); chmodSync(to, 0o600);
      cacheReceipts.push({ path: cache.path, sha256: cache.sha256, bytes: cache.bytes, provenance: cache.kind });
    }
    // The existing portable installer requires an official checksum-line file and its own marker.
    const nodeRoot = resolve(workspace, '.local/ops/windows-node');
    if (existsSync(nodeRoot)) {
      // The fresh export created ops only for its archive cache. Existing ops.prepare()
      // refuses such a directory without a marker; bind ONLY this newly created copy.
      writeFileSync(resolve(workspace, '.local/ops/.project'), 'fullstack-ai/researchdesk/ops/v1\n', { flag: 'wx', mode: 0o600 });
      writeFileSync(resolve(nodeRoot, '.project'), 'fullstack-ai/researchdesk/ops/windows-node/v1\n', { flag: 'wx', mode: 0o600 });
      const sourceSums = safePath(resolve(root, '.local/ops/windows-node/SHASUMS256.txt'), root, { existing: true });
      const officialSums = readFileSync(sourceSums);
      if (!officialSums.toString().split('\n').includes('158f7685b44de51f6c0df1d153526cbcd3e1bc739a8dfc607721cef75de9e541  node-v24.21.0-win-x64.zip')) fail('REBUILD_NODE_OFFICIAL_CHECKSUM');
      writeFileSync(resolve(nodeRoot, 'SHASUMS256.txt'), officialSums, { flag: 'wx', mode: 0o600 });
    }
    manifest.cacheReceipts = cacheReceipts; manifest.newCacheMarkers = existsSync(nodeRoot) ? ['.local/ops/.project', '.local/ops/windows-node/.project'] : [];
    manifest.steps.push({ name: 'public-export', status: 'passed', completedAt: new Date().toISOString() });
    writePrivate(resolve(workspace, '.capstone-rebuild.json'), manifest, workspace);
    workspaceManifest(workspace);
    console.info(JSON.stringify({ workspace, runId: manifest.runId, sourceTreeHash: manifest.sourceTreeHash, fileCount: rows.length, level: 'R2', status: 'pending', copiedPrivateRuntime: false }));
    return manifest;
  });
}
export async function main(argv = process.argv.slice(2)) {
  if (argv.length === 1 && argv[0] === 'preflight') { console.info(JSON.stringify(await preflight(), null, 2)); return; }
  if (argv.length === 1 && argv[0] === 'export') { await exportWorkspace(); return; }
  if (argv.length !== 2 || !['bootstrap', 'verify', 'status', 'stop'].includes(argv[0]) || !argv[1].startsWith('--workspace=')) fail('REBUILD_ARGUMENTS');
  runtime(); const workspace = argv[1].slice('--workspace='.length); workspaceManifest(workspace);
  // Reuse the exported copy's controller and its marker, never the original ops root.
  const r = spawnSync(process.execPath, [resolve(workspace, 'labs/capstone/tools/rebuild-runner.mjs'), argv[0]], { cwd: workspace, stdio: 'inherit', env: process.env,
    // Per-tool bounded stages are the primary deadlines. This outer guard exceeds their
    // cumulative bound; it is not used as normal cancellation or daemon cleanup.
    timeout: argv[0] === 'bootstrap' ? 180 * 60_000 : argv[0] === 'verify' ? 120 * 60_000 : 3 * 60_000 });
  if (r.error || r.status !== 0) fail('REBUILD_STAGE_FAILED_REVIEW_PRIVATE_MANIFEST');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => {
  console.error(`CAPSTONE ${/^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'REBUILD_FAILED'}; private copy retained, no fallback/reset.`); process.exitCode = 1;
});
