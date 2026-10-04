// C4 accident-prevention contracts. Importing this file is read-only, not an OS sandbox.
import { existsSync, lstatSync, fstatSync, realpathSync, readlinkSync, readdirSync, readFileSync, mkdirSync, writeFileSync, renameSync, chmodSync, openSync, closeSync, unlinkSync, statfsSync, constants } from 'node:fs';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { freemem } from 'node:os';

export const project = 'fullstack-ai/researchdesk/capstone/rebuild/v1';
export const gib = 1024 ** 3;
export const ports = Object.freeze([4173, 3001, 18002, 15433, 16381, 16382]);
export const sourceScopes = Object.freeze(['projects/researchdesk', 'scripts', 'environments/backend', 'environments/data', 'environments/ai', 'environments/ops', 'labs/ops']);
export const extraScopes = Object.freeze(['resources/ops']);
export const toolFiles = Object.freeze(['labs/capstone/tools/rebuild.mjs', 'labs/capstone/tools/rebuild-lib.mjs', 'labs/capstone/tools/rebuild-runner.mjs']);
// The application rebuild needs its central operating instructions, not all
// learning materials or a recursively traversed docs/user-notes directory.
export const documentFiles = Object.freeze([
  'docs/00-setup-and-method.md',
  'docs/01-frontend.md',
  'docs/02-backend.md',
  'docs/03-data-and-concurrency.md',
  'docs/04-ai-engineering.md',
  'docs/05-testing-delivery-operations.md',
  'docs/06-capstone-and-career.md',
  'docs/researchdesk.md',
  'docs/templates.md',
  'docs/sources.md',
  'docs/verification.md',
  'docs/development-history.md',
]);
const forbidden = new Set(['.local', 'temp', 'node_modules', 'dist', '__pycache__', '.git', '.aws', '.codex', '.agents', 'test-results', 'playwright-report']);
const fail = code => { throw new Error(code); };
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function allowedPublic(path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || path.includes('\\') || /[\r\n\0]/.test(path)) return false;
  const segments = path.split('/');
  if (segments.some(s => !s || s === '..' || s === '.' || forbidden.has(s) || s.startsWith('.env') || s.startsWith('.setup') || s.endsWith('.log'))) return false;
  if (['.nvmrc', '.github/workflows/ops-reference.yml', 'README.md', 'LICENSE'].includes(path) || toolFiles.includes(path) || documentFiles.includes(path)) return true;
  return [...sourceScopes, ...extraScopes].some(prefix => path.startsWith(`${prefix}/`)) && segments.every(s => !s.startsWith('.'));
}
export function safePath(path, boundary, { existing = false } = {}) {
  if (!isAbsolute(path) || !isAbsolute(boundary) || ![boundary, boundary + '/'].some(p => path === p || path.startsWith(p)) || relative(boundary, path).startsWith('..')) fail('REBUILD_PATH_BOUNDARY');
  for (let cursor = path;; cursor = dirname(cursor)) {
    let stat;
    try { stat = lstatSync(cursor); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (stat && (stat.isSymbolicLink() || realpathSync(cursor) !== cursor)) fail('REBUILD_PATH_SYMLINK');
    if (cursor === '/') break;
  }
  if (existing && !existsSync(path)) fail('REBUILD_PATH_MISSING');
  return path;
}
export function publicFiles(root, prefix) {
  const result = [], directory = safePath(resolve(root, prefix), root, { existing: true });
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    // Match ops sourceTreeHash: hidden/private/build trees are never descended.
    if (entry.name.startsWith('.') || forbidden.has(entry.name)) continue;
    const path = `${prefix}/${entry.name}`, actual = safePath(resolve(root, path), root, { existing: true });
    if (entry.isDirectory()) result.push(...publicFiles(root, path));
    else if (entry.isFile() && !entry.name.endsWith('.log')) { if (!allowedPublic(path)) fail('REBUILD_PUBLIC_ALLOWLIST'); result.push(path); }
    else if (!entry.isFile()) fail('REBUILD_PUBLIC_SPECIAL_FILE');
  }
  return result;
}
export function sourceRows(root) {
  const files = ['.nvmrc'];
  if (existsSync(resolve(root, '.github/workflows/ops-reference.yml'))) files.push('.github/workflows/ops-reference.yml');
  for (const prefix of sourceScopes) if (existsSync(resolve(root, prefix))) files.push(...publicFiles(root, prefix));
  return files.sort().map(path => [path, sha(readFileSync(safePath(resolve(root, path), root, { existing: true })))]);
}
export const sourceIdentity = root => sha(JSON.stringify(sourceRows(root)));
export function exportRows(root) {
  const files = sourceRows(root).map(([path]) => path);
  for (const prefix of extraScopes) files.push(...publicFiles(root, prefix));
  for (const path of ['README.md', 'LICENSE', ...toolFiles]) if (existsSync(resolve(root, path))) files.push(path);
  files.push(...documentFiles); // Required, individually validated; never recurse docs.
  return [...new Set(files)].sort().map(path => {
    if (!allowedPublic(path)) fail('REBUILD_PUBLIC_ALLOWLIST');
    const actual = safePath(resolve(root, path), root, { existing: true }), info = lstatSync(actual);
    if (!info.isFile()) fail('REBUILD_PUBLIC_FILE');
    return { path, sha256: sha(readFileSync(actual)), bytes: info.size };
  });
}
export function validateRows(rows) {
  if (!Array.isArray(rows) || !rows.length) fail('REBUILD_EXPORT_ROWS');
  const names = new Set();
  for (const row of rows) {
    if (!allowedPublic(row.path) || names.has(row.path) || !/^[a-f0-9]{64}$/.test(row.sha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 0) fail('REBUILD_EXPORT_ROWS');
    names.add(row.path);
  }
  return rows;
}
export function validateManifest(m, { workspace, uid, sourceHash } = {}) {
  if (m?.schemaVersion !== 1 || m.project !== project || m.level !== 'R2' || !/^rebuild-[a-f0-9-]{36}$/.test(m.runId)
    || !/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(m.workspace) || m.workspace !== workspace || m.uid !== uid
    || !/^[a-f0-9]{64}$/.test(m.sourceTreeHash) || sourceHash !== undefined && m.sourceTreeHash !== sourceHash
    || !['pending', 'failed', 'passed'].includes(m.status) || m.byteLimit !== 4 * gib || !Array.isArray(m.reused)
    || m.hostFresh !== false || m.remoteCI !== 'not-run' || m.publication !== 'not-run' || m.realAI !== 'not-run') fail('REBUILD_MANIFEST_IDENTITY');
  validateRows(m.publicFiles);
  return m;
}
export function privateDirectory(path, boundary) {
  safePath(path, boundary);
  if (!existsSync(path)) mkdirSync(path, { recursive: true, mode: 0o700 });
  const s = lstatSync(path);
  if (!s.isDirectory() || s.uid !== process.getuid() || s.mode & 0o077) fail('REBUILD_PRIVATE_DIRECTORY');
  return path;
}
export function privateFile(path, boundary) {
  safePath(path, boundary, { existing: true });
  const s = lstatSync(path);
  if (!s.isFile() || s.uid !== process.getuid() || s.mode & 0o077) fail('REBUILD_PRIVATE_FILE');
  return path;
}
export function writePrivate(path, value, boundary, exclusive = false) {
  safePath(path, boundary); privateDirectory(dirname(path), boundary);
  if (existsSync(path)) privateFile(path, boundary);
  const bytes = JSON.stringify(value, null, 2) + '\n';
  if (exclusive) writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  else { const temporary = `${path}.tmp-${randomUUID()}`; writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 }); renameSync(temporary, path); }
}
export function workspaceManifest(workspace) {
  if (!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(workspace)) fail('REBUILD_WORKSPACE_PATTERN');
  safePath(workspace, '/tmp', { existing: true }); privateDirectory(workspace, '/tmp');
  const marker = JSON.parse(readFileSync(privateFile(resolve(workspace, '.capstone-rebuild.json'), workspace), 'utf8'));
  validateManifest(marker, { workspace, uid: process.getuid() });
  if (sourceIdentity(workspace) !== marker.sourceTreeHash) fail('REBUILD_WORKSPACE_SOURCE_DRIFT');
  for (const row of marker.publicFiles) {
    const path = safePath(resolve(workspace, row.path), workspace, { existing: true });
    if (!lstatSync(path).isFile() || lstatSync(path).size !== row.bytes || sha(readFileSync(path)) !== row.sha256) fail('REBUILD_EXPORTED_FILE_DRIFT');
  }
  return marker;
}
export const manifestPath = workspace => resolve(workspace, '.capstone-rebuild.json');
export function resourceCheck({ availableDisk, availableMemory, bytes = 0 } = {}) {
  if (![availableDisk, availableMemory, bytes].every(Number.isSafeInteger) || availableDisk < 6 * gib || availableMemory < 2 * gib || bytes > 4 * gib || bytes < 0) fail('REBUILD_RESOURCE_BUDGET');
  return { minimumFreeDisk: 6 * gib, minimumAvailableMemory: 2 * gib, byteLimit: 4 * gib, availableDisk, availableMemory, bytes };
}
export function diskResources(path = '/tmp', bytes = 0) {
  const fs = statfsSync(path); return resourceCheck({ availableDisk: fs.bavail * fs.bsize, availableMemory: freemem(), bytes });
}
const pgSocketProject = 'fullstack-ai/researchdesk/capstone/test-pg-socket/v1';
export const testPgSocketPath = workspace => resolve(workspace, '.local/backend/clusters/test/socket/.s.PGSQL.15433');
export function postgresSocketClaim({ workspace, uid, marker, version, pidLines, socketLockLines, evidence, processUid, freshBirth, argv, stat }) {
  const data = resolve(workspace, '.local/backend/clusters/test/data'), socketDirectory = dirname(testPgSocketPath(workspace)), executable = resolve(workspace, '.local/backend/postgresql-18.6/bin/postgres');
  if (!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(workspace ?? '') || !Number.isSafeInteger(uid) || uid <= 0 || marker !== 'fullstack-ai/researchdesk/test/v1' || version !== '18'
    || !Array.isArray(pidLines) || !Array.isArray(socketLockLines) || Number(pidLines[0]) !== evidence?.pid || evidence?.kind !== 'postgres' || !Number.isSafeInteger(evidence?.pid) || evidence.pid <= 1
    || pidLines[1] !== data || !/^[1-9][0-9]*$/.test(pidLines[2] ?? '') || pidLines[3] !== '15433' || socketLockLines.slice(0, 4).join('\n') !== pidLines.slice(0, 4).join('\n') || socketLockLines[4] !== socketDirectory
    // PG creates socket.lock before bind, then fills PIDfile socket/listen rows.
    // Only that documented short partial row is tolerated with the complete lock.
    || pidLines[4] && pidLines[4] !== socketDirectory || pidLines[5] && pidLines[5] !== '127.0.0.1'
    || processUid !== uid || evidence.executable !== executable || !/^[0-9]+$/.test(evidence.startTicks ?? '') || freshBirth !== evidence.startTicks
    || !Array.isArray(argv) || argv[0] !== executable || argv[argv.indexOf('-D') + 1] !== data || !argv.includes('port=15433') || !argv.includes('listen_addresses=127.0.0.1') || !argv.includes(`unix_socket_directories=${socketDirectory}`)
    || !stat?.isSocket() || stat.uid !== uid || (stat.mode & 0o777) !== 0o700 || !Number.isSafeInteger(stat.dev) || !Number.isSafeInteger(stat.ino) || stat.ino <= 0) fail('REBUILD_PG_SOCKET_ENTITY');
  return { project: pgSocketProject, path: testPgSocketPath(workspace), uid, dev: stat.dev, ino: stat.ino, pid: evidence.pid, startTicks: evidence.startTicks };
}
export function validateOutputSocketClaims(claims, boundary) {
  if (!Array.isArray(claims) || claims.length > 1) fail('REBUILD_OUTPUT_SOCKET_ALLOWLIST');
  for (const claim of claims) if (!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(boundary) || claim?.project !== pgSocketProject || claim.path !== testPgSocketPath(boundary) || claim.uid !== process.getuid() || claim.uid <= 0
    || !Number.isSafeInteger(claim.dev) || !Number.isSafeInteger(claim.ino) || claim.ino <= 0 || !Number.isSafeInteger(claim.pid) || claim.pid <= 1 || !/^[0-9]+$/.test(claim.startTicks ?? '')) fail('REBUILD_OUTPUT_SOCKET_ALLOWLIST');
  return claims;
}
export function treeBytes(path, boundary = path, { allowedSockets = [] } = {}) {
  // GNU configure deliberately builds paths beyond PATH_MAX. A concatenated
  // absolute pathname is therefore not a valid resource scanner on Linux.
  // Keep each opened directory anchored by a short /proc/self/fd path, never
  // follow directory symlinks, and close all descriptors even on safety failure.
  if (process.platform !== 'linux') fail('REBUILD_OUTPUT_SCAN_PLATFORM');
  safePath(path, boundary, { existing: true });
  const sockets = new Map(validateOutputSocketClaims(allowedSockets, boundary).map(claim => [claim.path, claim]));
  const flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  const stack = [], opened = new Set(); let bytes = 0;
  const openDirectory = (actual, logical, expected) => {
    const fd = openSync(actual, flags); opened.add(fd);
    const stat = fstatSync(fd);
    if (!stat.isDirectory() || expected && (stat.dev !== expected.dev || stat.ino !== expected.ino)) fail('REBUILD_OUTPUT_DIRECTORY_CHANGED');
    stack.push({ fd, logical, entries: readdirSync(`/proc/self/fd/${fd}`), index: 0 });
  };
  try {
    openDirectory(path, path);
    while (stack.length) {
      const frame = stack.at(-1);
      if (frame.index === frame.entries.length) { closeSync(frame.fd); opened.delete(frame.fd); stack.pop(); continue; }
      const name = frame.entries[frame.index++], actual = `/proc/self/fd/${frame.fd}/${name}`, logical = resolve(frame.logical, name);
      try {
        const stat = lstatSync(actual);
        // npm executable links may be local dependency-install output. Their
        // lexical AND extant actual targets must still remain inside this copy.
        if (stat.isSymbolicLink()) {
          if (sockets.has(logical)) fail('REBUILD_OUTPUT_SOCKET_CHANGED');
          const lexical = resolve(dirname(logical), readlinkSync(actual));
          if (!lexical.startsWith(boundary + '/')) fail('REBUILD_OUTPUT_LINK_ESCAPE');
          let canonical;
          try { canonical = realpathSync(actual); } catch (error) { if (error.code !== 'ENOENT') throw error; }
          if (canonical && !canonical.startsWith(boundary + '/')) fail('REBUILD_OUTPUT_LINK_ESCAPE');
        } else if (stat.isDirectory()) openDirectory(actual, logical, stat);
        else if (stat.isFile()) bytes += stat.size;
        else {
          const claim = sockets.get(logical);
          if (stat.isSocket() && claim && stat.uid === claim.uid && stat.dev === claim.dev && stat.ino === claim.ino && (stat.mode & 0o777) === 0o700) bytes += stat.size;
          else { const error = new Error('REBUILD_OUTPUT_SPECIAL_FILE'); error.path = logical; error.specialType = stat.isSocket() ? 'socket' : 'other'; throw error; }
        }
      } catch (error) {
        // Build/install producers remove temporary entries concurrently. Only
        // disappearance is transient; ELOOP, access errors and escape failures
        // remain fatal. The next sample and post-step full scan count survivors.
        if (error.code !== 'ENOENT') throw error;
      }
    }
    return bytes;
  } finally { for (const fd of opened) closeSync(fd); }
}
export function rebuildErrorEvidence(error, boundary) {
  const systemCode = /^[A-Z][A-Z0-9_]*$/.test(error?.code ?? '') ? error.code : null;
  const namedCode = /^[A-Z][A-Z0-9_]*$/.test(error?.message ?? '') ? error.message : null;
  const code = systemCode ?? namedCode ?? 'REBUILD_TOOL_FAILED';
  const result = { code, category: code === 'REBUILD_RESOURCE_BUDGET' ? 'resource-budget' : systemCode ? 'filesystem-or-system' : /^REBUILD_OUTPUT_|^REBUILD_PATH_/.test(code) ? 'output-safety' : 'tool' };
  if (systemCode) result.systemCode = systemCode;
  if (/^[a-z][a-z0-9_]*$/.test(error?.syscall ?? '')) result.syscall = error.syscall;
  // Do not put arbitrary exception text, credentials or an outside absolute
  // path into a public summary. Private logs remain the detailed evidence.
  if (typeof error?.path === 'string' && isAbsolute(boundary ?? '') && error.path.startsWith(boundary + '/')) result.path = relative(boundary, error.path);
  return result;
}
export async function assertFreePorts(wanted = ports) {
  for (const port of wanted) {
    if (!ports.includes(port)) fail('REBUILD_PORT_ALLOWLIST');
    await new Promise((done, reject) => {
      const server = createServer();
      server.once('error', () => reject(new Error('REBUILD_FIXED_PORT_BUSY')));
      server.listen(port, '127.0.0.1', () => server.close(done));
    });
  }
  return true;
}
export function processBirth(pid) {
  try { const stat = readFileSync(`/proc/${pid}/stat`, 'utf8'); return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19]; }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
export function validateLock(l, expected) {
  if (l?.project !== project || l.uid !== expected.uid || l.pid !== expected.pid || l.startTicks !== expected.startTicks || l.token !== expected.token) fail('REBUILD_LOCK_OWNER');
  return l;
}
export function assertStopClaim(claim, { workspace, uid }) {
  if (claim?.project !== project || claim.uid !== uid || claim.workspace !== workspace
    || !/^[a-f0-9-]{36}$/.test(claim.token ?? '') || !Number.isSafeInteger(claim.pid) || claim.pid <= 1 || !/^[0-9]+$/.test(claim.startTicks ?? '')) fail('REBUILD_STOP_LOCK_NOT_THIS_WORKSPACE');
  return claim;
}
export function assertOwnedTool(expected, actual) {
  if (!expected.startTicks || !expected.executable || actual.startTicks !== expected.startTicks || actual.executable !== expected.executable || actual.cwd !== expected.cwd || actual.uid !== expected.uid) fail('REBUILD_RETAINED_TOOL_OWNER');
  return actual;
}
const opsProject = 'fullstack-ai/researchdesk/ops/v1';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function assertScopedOpsRun(run, artifact, scope, previous) {
  if (!scope || !/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(scope.workspace ?? '') || !/^release-rebuild-[a-f0-9-]{36}$/.test(scope.releaseId ?? '')
    || !/^[a-f0-9]{64}$/.test(scope.sourceTreeHash ?? '') || !Number.isFinite(Date.parse(scope.createdAfter)) || !Array.isArray(scope.preexistingRunIds)) fail('REBUILD_OPS_RUN_SCOPE');
  const baseline = run?.releaseId === scope.releaseId;
  const boundBad = /^bad-[a-f0-9-]{36}$/.test(run?.releaseId ?? '') && artifact?.syntheticBadStartup === true
    && artifact.syntheticBaseReleaseId === scope.releaseId && artifact.rollbackTarget === scope.releaseId;
  if ((!baseline && !boundBad) || run?.schemaVersion !== 1 || run.project !== opsProject || !/^run-(?:browser-)?[a-f0-9-]{36}$/.test(run.runId ?? '')
    || run.target !== 'test' || run.mode !== 'reference' || run.implementation !== 'reference' || scope.preexistingRunIds.includes(run.runId)
    || !Number.isFinite(Date.parse(run.createdAt)) || Date.parse(run.createdAt) < Date.parse(scope.createdAfter)
    || artifact?.project !== 'fullstack-ai/researchdesk/ops/release/v1' || artifact.releaseId !== run.releaseId || artifact.target !== 'test' || artifact.mode !== 'reference'
    || artifact.sourceTreeHash !== scope.sourceTreeHash || !/^[a-f0-9]{64}$/.test(artifact.coreHash ?? '') || !Array.isArray(run.processes)) fail('REBUILD_OPS_RUN_SCOPE');
  const f = run.fixture;
  if (f !== null && (f?.marker !== 'synthetic-ops-v1' || !uuid.test(f.owner ?? '') || !Array.isArray(f.owners) || f.owners.length !== 2
    || f.owners.some(owner => !uuid.test(owner)) || new Set(f.owners).size !== f.owners.length || !f.owners.includes(f.owner)
    || !/^ops_[a-f0-9]{12}$/.test(f.accountPrefix ?? ''))) fail('REBUILD_OPS_FIXTURE_OWNER');
  if (previous && (previous.runId !== run.runId || previous.createdAt !== run.createdAt || previous.fixtureOwner && previous.fixtureOwner !== f?.owner
    || previous.fixtureOwners?.length && JSON.stringify(previous.fixtureOwners) !== JSON.stringify(f?.owners))) fail('REBUILD_OPS_RUN_OWNER_CHANGED');
  return run;
}
export function scopedOpsRunClosed(run) {
  return run?.cleaned === true && run.frozen === true && Array.isArray(run.processes) && run.processes.every(p => p.stopped === true);
}
export function npmShimSource({ node, npmCli, cache, userConfig, globalConfig }) {
  if (![node, npmCli, cache, userConfig, globalConfig].every(path => typeof path === 'string' && isAbsolute(path) && !/[\r\n\0]/.test(path)) || /\s/.test(node)) fail('REBUILD_NPM_SHIM_PATH');
  const config = { npm_config_cache: cache, npm_config_userconfig: userConfig, npm_config_globalconfig: globalConfig };
  // Deliberately keep configuration and spawn options in separate statements. This
  // generated program is syntax-checked and executed against a synthetic CLI fixture.
  return [
    `#!${node}`,
    "import { spawnSync } from 'node:child_process';",
    `const env = { ...process.env, ...${JSON.stringify(config)} };`,
    `const result = spawnSync(process.execPath, [${JSON.stringify(npmCli)}, ...process.argv.slice(2)], { stdio: 'inherit', env });`,
    'process.exitCode = result.error || result.status === null ? 1 : result.status;',
    '',
  ].join('\n');
}
export function pipCommandArguments(workspace, command) {
  if (!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(workspace ?? '') || !['install', 'check'].includes(command)) fail('REBUILD_PIP_COMMAND_SCOPE');
  // --isolated ignores PIP_CACHE_DIR. The explicit global CLI option is required.
  const base = ['-m', 'pip', '--isolated', `--cache-dir=${resolve(workspace, '.local/capstone/pip-cache')}`];
  if (command === 'check') return [...base, 'check'];
  return [...base, 'install', '--index-url', 'https://pypi.org/simple', '--require-hashes', '--no-deps', '--only-binary=:all:', '--no-input', '--disable-pip-version-check', '-r', resolve(workspace, 'environments/ai/requirements.lock')];
}
export function windowsNpmArchives(lockBytes, expectedLockHash) {
  if (!/^[a-f0-9]{64}$/.test(expectedLockHash ?? '') || sha(lockBytes) !== expectedLockHash) fail('REBUILD_WINDOWS_NPM_LOCK_HASH');
  const lock = JSON.parse(lockBytes.toString());
  if (lock.lockfileVersion !== 3 || lock.name !== 'researchdesk-ops-browser-learning' || !lock.packages || lock.packages['']?.engines?.node !== '24.21.0' || lock.packages['']?.engines?.npm !== '11.19.0') fail('REBUILD_WINDOWS_NPM_LOCK_SCOPE');
  const selected = [], excluded = [], seen = new Set();
  for (const [path, p] of Object.entries(lock.packages).sort(([a], [b]) => a.localeCompare(b))) {
    if (path === '') continue;
    if (!/^node_modules\/(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(path) || p.link || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(p.version ?? '')) fail('REBUILD_WINDOWS_NPM_PACKAGE_PATH');
    const name = path.slice('node_modules/'.length), expectedUrl = `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${p.version}.tgz`;
    const match = /^sha512-([A-Za-z0-9+/]{86}==)$/.exec(p.integrity ?? '');
    if (p.resolved !== expectedUrl || seen.has(p.resolved) || !match) fail('REBUILD_WINDOWS_NPM_URL_OR_SRI');
    const digest = Buffer.from(match[1], 'base64');
    if (digest.length !== 64 || digest.toString('base64') !== match[1]) fail('REBUILD_WINDOWS_NPM_URL_OR_SRI');
    seen.add(p.resolved);
    for (const value of [p.os, p.cpu]) if (value !== undefined && (!Array.isArray(value) || !value.length || value.some(v => typeof v !== 'string' || !/^[a-z0-9!-]+$/.test(v)))) fail('REBUILD_WINDOWS_NPM_PLATFORM');
    const applicable = (!p.os || (p.os.includes('win32') || p.os.every(v => v.startsWith('!'))) && !p.os.includes('!win32'))
      && (!p.cpu || (p.cpu.includes('x64') || p.cpu.every(v => v.startsWith('!'))) && !p.cpu.includes('!x64'));
    const row = { path, name, version: p.version, url: p.resolved, integrity: p.integrity, sha512Hex: digest.toString('hex'), file: `npm-${sha(p.resolved)}.tgz` };
    if (applicable) selected.push(row); else excluded.push({ path, os: p.os ?? null, cpu: p.cpu ?? null, reason: 'not-Windows-x64' });
  }
  if (!selected.length || selected.length > 40) fail('REBUILD_WINDOWS_NPM_PACKAGE_COUNT');
  return { lockSha256: expectedLockHash, selected, excluded };
}
export function verifyWindowsNpmArchive(bytes, row) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 128 * 1024 ** 2 || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(row?.integrity ?? '')) fail('REBUILD_WINDOWS_NPM_ARCHIVE');
  const actual = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  if (actual !== row.integrity) fail('REBUILD_WINDOWS_NPM_ARCHIVE_SRI');
  return { sha256: sha(bytes), integrity: actual, sha512Hex: createHash('sha512').update(bytes).digest('hex'), bytes: bytes.length };
}
export function retryWindowsTgz35({ attempt, record, operatorCancelled = false }) {
  return Number.isSafeInteger(attempt) && attempt >= 1 && attempt < 3 && operatorCancelled === false && record?.phase === 'bootstrap' && record.status === 'failed'
    && /^windows-tgz-[1-9][0-9]*-attempt-[1-3]$/.test(record.name ?? '') && record.name.endsWith(`-attempt-${attempt}`)
    && record.errorCode === 'REBUILD_TOOL_NONZERO' && record.exitCode === 35 && record.signal === null && record.termRequested !== true && record.resourceGuard === undefined && record.stopError === undefined;
}
export async function boundedWindowsTgzTransfer(runAttempt, { cancelled = () => false, onAttempt = () => {}, pause = async () => {} } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let result;
    try { result = await runAttempt(attempt); }
    catch (error) {
      const record = error?.stepRecord, retry = retryWindowsTgz35({ attempt, record, operatorCancelled: cancelled() });
      await onAttempt({ attempt, record, retry });
      if (!retry) throw error;
      await pause(attempt); continue;
    }
    await onAttempt({ attempt, record: result?.record, retry: false });
    return result;
  }
  fail('REBUILD_WINDOWS_TGZ_ATTEMPTS_EXHAUSTED');
}
export function assertNewWindowsCacheOwner({ workspace, origin, uid, actualUid, client, clientExists, markerProject }) {
  if (!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(workspace ?? '') || workspace === origin || !Number.isSafeInteger(uid) || uid <= 0 || uid !== actualUid
    || client !== resolve(workspace, '.local/ops/windows-e2e') || clientExists !== false || markerProject !== project) fail('REBUILD_WINDOWS_CACHE_OWNER');
}
export const windowsOfflineNpmrc = 'offline=true\nprefer-online=false\nupdate-notifier=false\nstrict-ssl=true\naudit=false\nfund=false\n';
export function windowsCacacheImporterSource() {
  // No npm file: spec parsing (broken for UNC). Only the pinned npm's own
  // content-cache API, official lock-bound bytes, and this fresh copy's cache.
  return String.raw`const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const fail=code=>{throw Error(code)};const hash=(bytes,alg='sha256',encoding='hex')=>crypto.createHash(alg).update(bytes).digest(encoding);
const read=p=>fs.readFileSync(p);const json=p=>JSON.parse(read(p));
async function main(){
if(process.platform!=='win32'||process.arch!=='x64'||process.version!=='v24.21.0'||process.argv.length!==3)fail('REBUILD_WINDOWS_CACHE_IMPORT_CONTEXT');
const manifestPath=path.resolve(process.argv[2]),m=json(manifestPath),root=path.resolve(m.windowsWorkspace),marker=json(path.join(root,'.capstone-rebuild.json'));
if(m.project!=='fullstack-ai/researchdesk/capstone/windows-offline-cache/v1'||!/^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/.test(m.workspace)||m.workspace===marker.origin||marker.workspace!==m.workspace||marker.uid!==m.uid||m.uid<=0||marker.project!=='fullstack-ai/researchdesk/capstone/rebuild/v1'||marker.sourceTreeHash!==m.sourceTreeHash||!root.replace(/\\/g,'/').endsWith(m.workspace))fail('REBUILD_WINDOWS_CACHE_IMPORT_OWNER');
const helper=path.join(root,'.local/capstone/windows-cache-import');
if(__dirname!==helper||manifestPath!==path.join(root,'.local/capstone/windows-offline-cache.json')||hash(read(__filename))!==m.importerSha256||read(path.join(helper,'package.json')).toString()!=='{"private":true,"type":"commonjs"}\n'||read(path.join(helper,'.project')).toString().trim()!=='fullstack-ai/researchdesk/capstone/windows-cache-import/v1')fail('REBUILD_WINDOWS_CACHE_IMPORT_HELPER');
const client=path.join(root,'.local/ops/windows-e2e'),cache=path.join(client,'cache/npm/_cacache');
if(read(path.join(client,'.project')).toString().trim()!=='fullstack-ai/researchdesk/ops/windows-e2e/v1'||fs.existsSync(cache)&&fs.readdirSync(cache).length)fail('REBUILD_WINDOWS_CACHE_NOT_FRESH');
const lockPath='projects/researchdesk/e2e/package-lock.json',lockBytes=read(path.join(root,lockPath));
if(hash(lockBytes)!==m.lockSha256||marker.publicFiles.find(p=>p.path===lockPath)?.sha256!==m.lockSha256)fail('REBUILD_WINDOWS_CACHE_IMPORT_LOCK');
const lock=JSON.parse(lockBytes),applicable=p=>(!p.os||(p.os.includes('win32')||p.os.every(v=>v.startsWith('!')))&&!p.os.includes('!win32'))&&(!p.cpu||(p.cpu.includes('x64')||p.cpu.every(v=>v.startsWith('!')))&&!p.cpu.includes('!x64'));
if(lock.lockfileVersion!==3||lock.name!=='researchdesk-ops-browser-learning'||lock.packages['']?.engines?.node!=='24.21.0'||lock.packages['']?.engines?.npm!=='11.19.0')fail('REBUILD_WINDOWS_CACHE_IMPORT_LOCK');
const expected=Object.entries(lock.packages).filter(([name,p])=>name!==''&&applicable(p)).map(([name])=>name).sort();
if(!Array.isArray(m.archives)||!expected.length||expected.length!==m.archives.length||JSON.stringify(m.archives.map(p=>p.path).sort())!==JSON.stringify(expected))fail('REBUILD_WINDOWS_CACHE_IMPORT_ROWS');
const runtime=path.join(root,'.local/ops/windows-node/node-v24.21.0-win-x64');
if(hash(read(path.join(runtime,'node.exe')))!=='ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32'||json(path.join(runtime,'node_modules/npm/package.json')).version!=='11.19.0'||json(path.join(runtime,'node_modules/npm/node_modules/cacache/package.json')).version!=='20.0.4')fail('REBUILD_WINDOWS_CACHE_IMPORT_RUNTIME');
const cacache=require(path.join(runtime,'node_modules/npm/node_modules/cacache'));
const receipts=[];
for(const row of m.archives){
const p=lock.packages[row.path],name=row.path.slice('node_modules/'.length),url='https://registry.npmjs.org/'+name+'/-/'+name.split('/').at(-1)+'-'+p.version+'.tgz';
if(!/^node_modules\/(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(row.path)||row.url!==url||p.resolved!==url||row.integrity!==p.integrity||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(row.integrity)||row.relativePath!=='.local/capstone/windows-tgz/npm-'+hash(url)+'.tgz'||!Number.isSafeInteger(row.bytes)||row.bytes<=0||row.bytes>128*1024**2)fail('REBUILD_WINDOWS_CACHE_IMPORT_ROW');
const content=read(path.join(root,row.relativePath));
if(content.length!==row.bytes||hash(content)!==row.sha256||hash(content,'sha512')!==row.sha512Hex||'sha512-'+hash(content,'sha512','base64')!==row.integrity)fail('REBUILD_WINDOWS_CACHE_IMPORT_SRI');
const actual=await cacache.put(cache,'capstone:verified-tgz:'+url,content,{integrity:row.integrity,algorithms:['sha512'],size:row.bytes});
if(String(actual)!==row.integrity)fail('REBUILD_WINDOWS_CACHE_PUT_SRI');
const recovered=await cacache.get.byDigest(cache,row.integrity,{size:row.bytes,memoize:false});
if(!recovered.equals(content))fail('REBUILD_WINDOWS_CACHE_READBACK');
receipts.push({path:row.path,url,integrity:String(actual),sha256:hash(recovered),bytes:recovered.length});
}
const receipt={project:'fullstack-ai/researchdesk/capstone/windows-cache-import/v1',workspace:m.workspace,uid:m.uid,sourceTreeHash:m.sourceTreeHash,lockSha256:m.lockSha256,method:'pinned-npm-cacache-put-and-byDigest',npm:'11.19.0',cacache:'20.0.4',archives:receipts,tlsVerificationDisabled:false,onlineFallback:false};
fs.writeFileSync(path.join(helper,'receipt.json'),JSON.stringify(receipt)+'\n',{flag:'wx'});
console.log(JSON.stringify({verifiedArchives:receipts.length,byDigestReadback:true,method:receipt.method,onlineFallback:false}));
}
main().catch(error=>{console.error(/^[A-Z][A-Z0-9_]*$/.test(error.code||error.message)?error.code||error.message:'REBUILD_WINDOWS_CACHE_IMPORT_FAILED');process.exitCode=1;});
`;
}
export function windowsOfflineCachePowerShell() {
  return String.raw`param([Parameter(Mandatory=$true)][string]$RepoRoot,[Parameter(Mandatory=$true)][string]$ManifestPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$RepoRoot=[System.IO.Path]::GetFullPath($RepoRoot)
$m=Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
$marker=Get-Content -LiteralPath (Join-Path $RepoRoot '.capstone-rebuild.json') -Raw | ConvertFrom-Json
if ($m.project -ne 'fullstack-ai/researchdesk/capstone/windows-offline-cache/v1' -or $m.windowsWorkspace -ne $RepoRoot -or $marker.workspace -ne $m.workspace -or $marker.uid -ne $m.uid -or $marker.project -ne 'fullstack-ai/researchdesk/capstone/rebuild/v1' -or $marker.sourceTreeHash -ne $m.sourceTreeHash -or $marker.workspace -eq $marker.origin) { throw 'New copy/cache binding mismatch.' }
if ($m.workspace -notmatch '^/tmp/rd-capstone-[A-Za-z0-9]{6}$' -or $m.uid -le 0) { throw 'New isolated workspace required.' }
$lock=Join-Path $RepoRoot 'projects\researchdesk\e2e\package-lock.json'
if ((Get-FileHash -LiteralPath $lock -Algorithm SHA256).Hash.ToLowerInvariant() -ne $m.lockSha256) { throw 'Pinned browser lock drift.' }
$client=Join-Path $RepoRoot '.local\ops\windows-e2e'
if ((Get-Content -LiteralPath (Join-Path $client '.project') -Raw).Trim() -ne 'fullstack-ai/researchdesk/ops/windows-e2e/v1') { throw 'Client owner marker mismatch.' }
$runtime=Join-Path $RepoRoot '.local\ops\windows-node\node-v24.21.0-win-x64'
$node=Join-Path $runtime 'node.exe'
$npm=Join-Path $runtime 'node_modules\npm\bin\npm-cli.js'
if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32') { throw 'Portable Node hash mismatch.' }
$env:TEMP=Join-Path $client 'tmp'; $env:TMP=$env:TEMP
$env:APPDATA=Join-Path $client 'appdata'; $env:LOCALAPPDATA=Join-Path $client 'localappdata'
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; $env:npm_config_strict_ssl='true'
$env:npm_config_prefer_online='false'
$env:npm_config_cache=Join-Path $client 'cache\npm'
$env:npm_config_userconfig=Join-Path $client '.npmrc'; $env:npm_config_globalconfig=Join-Path $client '.globalnpmrc'
Set-Location -LiteralPath $client
$common=@('--offline','--prefer-online=false','--update-notifier=false','--strict-ssl=true','--ignore-scripts','--no-audit','--no-fund','--cache',$env:npm_config_cache,'--userconfig',$env:npm_config_userconfig,'--globalconfig',$env:npm_config_globalconfig)
$version=& $node --version
if ($LASTEXITCODE -ne 0 -or $version.Trim() -ne 'v24.21.0') { throw 'Pinned Windows Node version mismatch.' }
$npmVersion=& $node $npm @common --version
if ($LASTEXITCODE -ne 0 -or $npmVersion.Trim() -ne '11.19.0') { throw 'Pinned Windows npm mismatch.' }
foreach($row in $m.archives) {
  if ($row.relativePath -notmatch '^\.local/capstone/windows-tgz/npm-[a-f0-9]{64}\.tgz$') { throw 'Archive path is not an owned new TGZ.' }
  $tgz=Join-Path $RepoRoot $row.relativePath
  if ((Get-FileHash -LiteralPath $tgz -Algorithm SHA512).Hash.ToLowerInvariant() -ne $row.sha512Hex -or (Get-FileHash -LiteralPath $tgz -Algorithm SHA256).Hash.ToLowerInvariant() -ne $row.sha256) { throw 'Pinned TGZ digest mismatch.' }
}
$importer=Join-Path $RepoRoot '.local\capstone\windows-cache-import\import-cache.cjs'
if ((Get-FileHash -LiteralPath $importer -Algorithm SHA256).Hash.ToLowerInvariant() -ne $m.importerSha256) { throw 'Cache importer source mismatch.' }
& $node $importer $ManifestPath
if ($LASTEXITCODE -ne 0) { throw 'Verified content-cache import failed; no online fallback.' }
# Unchanged source script, same process-local offline configuration; no application/PS edit.
& (Join-Path $RepoRoot 'projects\researchdesk\e2e\windows-client.ps1') -RepoRoot $RepoRoot -Action prepare
if ($LASTEXITCODE -ne 0) { throw 'New Windows offline client install failed.' }
Write-Output '{"offlineCachePrefill":true,"newWindowsNpmCi":true,"tlsVerificationDisabled":false,"onlineFallback":false}'
`;
}
export async function coordinated(fn, { workspace = null, releasable = () => true } = {}) {
  const uid = process.getuid(); if (!Number.isSafeInteger(uid) || uid <= 0) fail('REBUILD_NONROOT_LINUX');
  const path = `/tmp/rd-capstone-port-lock-${uid}.json`;
  safePath(path, '/tmp');
  const claim = { project, uid, pid: process.pid, startTicks: processBirth(process.pid), token: randomUUID(), workspace, startedAt: new Date().toISOString() };
  let fd;
  try { fd = openSync(path, 'wx', 0o600); writeFileSync(fd, JSON.stringify(claim) + '\n'); closeSync(fd); fd = undefined; }
  catch (e) { if (fd !== undefined) closeSync(fd); if (e.code === 'EEXIST') fail('REBUILD_COORDINATION_BUSY_REVIEW_EXACT_LOCK'); throw e; }
  try { return await fn(); }
  finally {
    validateLock(JSON.parse(readFileSync(privateFile(path, '/tmp'), 'utf8')), claim);
    if (!releasable()) {
      writePrivate(path, { ...claim, cleanupPending: true, retainedBecause: 'exact-owned-child-or-service-still-running' }, '/tmp');
      fail('REBUILD_COORDINATION_CLEANUP_PENDING_LOCK_RETAINED');
    }
    unlinkSync(path);
  }
}
