// Executed only INSIDE a marker-bound /tmp R2 copy. Does not bootstrap the origin workspace.
import { existsSync, readFileSync, writeFileSync, openSync, closeSync, mkdirSync, lstatSync, realpathSync, chmodSync, unlinkSync, renameSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { project, sha, safePath, privateDirectory, privateFile, writePrivate, workspaceManifest, sourceIdentity, diskResources, treeBytes, testPgSocketPath, postgresSocketClaim, rebuildErrorEvidence, assertFreePorts, processBirth, coordinated, manifestPath, assertStopClaim, assertOwnedTool, assertScopedOpsRun, scopedOpsRunClosed, npmShimSource, pipCommandArguments, windowsNpmArchives, verifyWindowsNpmArchive, boundedWindowsTgzTransfer, assertNewWindowsCacheOwner, windowsOfflineNpmrc, windowsCacacheImporterSource, windowsOfflineCachePowerShell } from './rebuild-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const fail = code => { throw new Error(code); };
const delay = ms => new Promise(done => setTimeout(done, ms));
const importAt = path => import(pathToFileURL(resolve(root, path)).href);
let manifest, phase, operatorCancelled = false, activeTool;
function save() { writePrivate(manifestPath(root), manifest, root); }
function context() {
  manifest = workspaceManifest(root);
  if (process.platform !== 'linux' || process.arch !== 'x64' || process.version !== 'v24.21.0' || process.getuid() <= 0) fail('REBUILD_RUNNER_CONTEXT');
  if (root === manifest.origin || !manifest.steps.some(s => s.name === 'public-export' && s.status === 'passed')) fail('REBUILD_EXPORT_REQUIRED');
  for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'AI_REAL_API_KEY', 'DEEPSEEK_API_KEY', 'SELENIUM_REMOTE_URL']) if (process.env[key]) fail('REBUILD_REAL_AND_REMOTE_DISABLED');
}
function environment() {
  const inherited = Object.fromEntries(['PATH', 'LANG', 'WSL_INTEROP', 'WSL_DISTRO_NAME', 'WSLENV', 'HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'all_proxy', 'no_proxy'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  return { ...inherited, PATH: `${resolve(root, '.local/capstone/bin')}:${inherited.PATH}`, LANG: 'C.UTF-8', CONDARC: '/dev/null', CONDA_REGISTER_ENVS: 'false', CONDA_PKGS_DIRS: resolve(root, '.local/capstone/conda-pkgs'), CONDA_ENVS_PATH: resolve(root, '.local/capstone/conda-envs'),
    npm_config_cache: resolve(root, '.local/capstone/npm-cache'), PIP_CACHE_DIR: resolve(root, '.local/capstone/pip-cache'),
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1', PLAYWRIGHT_HTML_OPEN: 'never', PYTHONDONTWRITEBYTECODE: '1', BACKEND_BUILD_JOBS: '2', DATA_BUILD_JOBS: '2' };
}
function preparePrivateNpm() {
  // Existing ops command() forwards PATH but intentionally strips most environment keys.
  // A process-local shim restores our private npm config/cache even inside those helpers;
  // this does not change global PATH or the original workspace/tool binary.
  const directory = privateDirectory(resolve(root, '.local/capstone/bin'), root);
  const npmCli = realpathSync(resolve(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'));
  const configs = [resolve(root, '.local/capstone/npm-userconfig'), resolve(root, '.local/capstone/npm-globalconfig')];
  for (const config of configs) if (!existsSync(config)) writeFileSync(config, '', { flag: 'wx', mode: 0o600 });
  const wrapper = resolve(directory, 'npm');
  const body = npmShimSource({ node: process.execPath, npmCli, cache: resolve(root, '.local/capstone/npm-cache'), userConfig: configs[0], globalConfig: configs[1] });
  if (existsSync(wrapper)) { if (readFileSync(safePath(wrapper, root), 'utf8') !== body) fail('REBUILD_NPM_SHIM_DRIFT'); }
  else { writeFileSync(wrapper, body, { flag: 'wx', mode: 0o700 }); chmodSync(wrapper, 0o700); }
}
function budget() {
  let claims = resourceSocketClaims(), bytes;
  try { bytes = treeBytes(root, root, { allowedSockets: claims }); }
  catch (error) {
    // A PG socket can appear after the initial claim snapshot while init runs.
    // Exactly one identity recheck/rescan; no fallback for another leaf/type.
    if (claims.length || error.message !== 'REBUILD_OUTPUT_SPECIAL_FILE' || error.path !== testPgSocketPath(root) || error.specialType !== 'socket') throw error;
    claims = resourceSocketClaims(); if (!claims.length) throw error;
    bytes = treeBytes(root, root, { allowedSockets: claims });
  }
  if (claims.length) {
    const fresh = resourceSocketClaims();
    if (JSON.stringify(fresh) !== JSON.stringify(claims)) fail('REBUILD_PG_SOCKET_CHANGED_DURING_SCAN');
  }
  const r = diskResources(root, bytes);
  manifest.resourceSocketEvidence = claims.map(({ path, ...identity }) => ({ ...identity, path: path.slice(root.length + 1) }));
  manifest.resources = r;
  const observations = manifest.resourceObservations ?? { intervalMs: 5000, sampledPeakLogicalBytes: 0, sampledMinimumAvailableMemory: r.availableMemory, sampledMinimumFreeDisk: r.availableDisk, samples: 0, isContinuousPeakMeasurement: false };
  observations.sampledPeakLogicalBytes = Math.max(observations.sampledPeakLogicalBytes, r.bytes);
  observations.sampledMinimumAvailableMemory = Math.min(observations.sampledMinimumAvailableMemory, r.availableMemory);
  observations.sampledMinimumFreeDisk = Math.min(observations.sampledMinimumFreeDisk, r.availableDisk);
  observations.samples++; manifest.resourceObservations = observations; save();
}
function terminateActiveTool() {
  if (!activeTool || activeTool.termRequested) return;
  const { child, birth, record } = activeTool;
  if (birth && processBirth(child.pid) === birth) {
    try { process.kill(-child.pid, 'SIGTERM'); activeTool.termRequested = true; record.termRequested = true; save(); }
    catch (e) { if (e.code !== 'ESRCH') { record.stopError = 'TOOL_GROUP_TERM_FAILED'; save(); } }
  }
}
function operatorSignal() { operatorCancelled = true; manifest.operatorCancellation = 'requested'; save(); terminateActiveTool(); }
async function step(name, binary, args, { timeout = 180000, cwd = root, env = {} } = {}) {
  const cleanupStep = name.startsWith('stop-');
  if (operatorCancelled && !cleanupStep) fail('REBUILD_OPERATOR_CANCELLED');
  if (!cleanupStep) budget(); // Low disk/memory must never prevent exact own-service cleanup.
  const logs = privateDirectory(resolve(root, '.local/capstone/logs'), root), path = safePath(resolve(logs, `${phase}-${name}-${randomUUID()}.log`), root);
  const fd = openSync(path, 'wx', 0o600), record = { name, phase, status: 'pending', log: path.slice(root.length + 1), startedAt: new Date().toISOString() };
  manifest.steps.push(record); save();
  try {
    await new Promise((done, reject) => {
      const child = spawn(binary, args, { cwd, env: { ...environment(), ...env }, detached: true, stdio: ['ignore', fd, fd] });
      let birth, timedOut = false, rescue, resourceFailure;
      const stopWithinBound = () => {
        terminateActiveTool();
        if (!rescue) rescue = setTimeout(() => { record.stopError = 'TOOL_GROUP_STILL_RUNNING'; save(); reject(new Error('REBUILD_TOOL_TIMEOUT_STOP_PENDING')); }, 8000);
      };
      const timer = setTimeout(() => {
        timedOut = true;
        stopWithinBound();
      }, timeout);
      const monitor = setInterval(() => {
        if (cleanupStep) return;
        if (operatorCancelled) { stopWithinBound(); return; }
        try { budget(); } catch (error) { resourceFailure = error; record.resourceGuard = 'failed'; record.resourceErrorEvidence = rebuildErrorEvidence(error, root); record.resourceError = record.resourceErrorEvidence.code; save(); stopWithinBound(); }
      }, 5000);
      child.once('spawn', () => {
        birth = processBirth(child.pid); let actualExecutable = null;
        try { actualExecutable = realpathSync(`/proc/${child.pid}/exe`); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        manifest.childProcesses.push({ pid: child.pid, startTicks: birth, name, executable: actualExecutable, cwd, uid: process.getuid(), completed: false });
        activeTool = { child, birth, record, termRequested: false }; save();
      });
      child.once('error', () => { clearTimeout(timer); clearInterval(monitor); if (rescue) clearTimeout(rescue); reject(new Error('REBUILD_TOOL_LAUNCH_FAILED')); });
      child.once('exit', (code, signal) => {
        clearTimeout(timer); clearInterval(monitor); if (rescue) clearTimeout(rescue);
        const tracked = manifest.childProcesses.findLast(p => p.pid === child.pid && p.startTicks === birth); if (tracked) { tracked.completed = true; tracked.exitCode = code; tracked.signal = signal; }
        record.exitCode = code; record.signal = signal; save();
        if (activeTool?.child === child) activeTool = null;
        if (resourceFailure) reject(resourceFailure);
        else if (operatorCancelled && !cleanupStep) reject(new Error('REBUILD_OPERATOR_CANCELLED'));
        else if (code === 0 && !signal && !timedOut) done(); else reject(new Error(timedOut ? 'REBUILD_TOOL_TIMEOUT' : 'REBUILD_TOOL_NONZERO'));
      });
    });
    record.status = 'passed'; record.completedAt = new Date().toISOString(); if (!cleanupStep) budget(); return record;
  } catch (error) { record.status = 'failed'; record.errorEvidence = rebuildErrorEvidence(error, root); record.errorCode = record.errorEvidence.code; record.completedAt = new Date().toISOString(); save(); error.stepRecord = record; throw error; }
  finally { closeSync(fd); save(); }
}
function nativeCondaRecord() {
  const nativeLock = readFileSync(resolve(root, 'environments/ai/conda-linux-64.explicit.txt'), 'utf8');
  const urls = nativeLock.split('\n').filter(line => line && !line.startsWith('#') && line !== '@EXPLICIT');
  if (!/^@EXPLICIT$/m.test(nativeLock) || !urls.length || !nativeLock.includes('/python-3.12.14-')) fail('REBUILD_CONDA_EXPLICIT_REQUIRED');
  for (const url of urls) if (!/^https:\/\/conda\.anaconda\.org\/conda-forge\/(linux-64|noarch)\/[A-Za-z0-9_.-]+\.conda$/.test(url)) fail('REBUILD_CONDA_URL_ALLOWLIST');
  // Record actual conda channel metadata where the package manager retained it. Matching a
  // self-reported download digest is NOT described as an independently locked source hash.
  const meta = resolve(root, '.local/ai/conda/conda-meta'), packages = [];
  if (existsSync(meta)) for (const entry of (awaitlessNames(meta))) {
    if (!entry.endsWith('.json')) continue;
    const p = JSON.parse(readFileSync(safePath(resolve(meta, entry), root), 'utf8'));
    if (!p.name || !p.version || p.url && !urls.includes(p.url)) fail('REBUILD_CONDA_INSTALLED_METADATA');
    packages.push({ name: p.name, version: p.version, build: p.build, url: p.url ?? null, metadataSha256: p.sha256 ?? null,
      metadataMd5: p.md5 ?? null, expectedSha256InOriginalLock: null, independentExpectedHashVerified: false });
  }
  manifest.condaIntegrity = { explicitLockSha256: sha(nativeLock), originalLockHasPerPackageHashes: false, packages,
    status: 'limited-url-pinning-not-complete-native-hash-lock', limitation: 'No independently pinned native package SHA in the input explicit snapshot; metadata is retained but not upgraded to trusted expected hashes.' };
  save();
}
// Keep imports static and auditable; no shell text or Python file-editing helpers.
import { readdirSync } from 'node:fs';
const awaitlessNames = path => readdirSync(path).sort();

function windowsPath(path) {
  const result = spawnSync(manifest.preflight.commands.wslpath, ['-w', safePath(path, root)], { cwd: root, env: environment(), encoding: 'utf8', timeout: 15000 });
  if (result.error || result.status !== 0 || /[\r\n]/.test(result.stdout.trim())) fail('REBUILD_WINDOWS_PATH_TRANSLATION');
  return result.stdout.trim();
}
function secureWindowsClient(directory) {
  safePath(directory, root, { existing: true });
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink() || stat.uid !== process.getuid()) fail('REBUILD_WINDOWS_OUTPUT_OWNER');
  if (stat.isDirectory()) { chmodSync(directory, 0o700); for (const name of readdirSync(directory)) secureWindowsClient(resolve(directory, name)); }
  else if (stat.isFile()) chmodSync(directory, 0o600); else fail('REBUILD_WINDOWS_OUTPUT_SPECIAL_FILE');
}
async function installOfflineWindowsClient() {
  const client = resolve(root, '.local/ops/windows-e2e');
  assertNewWindowsCacheOwner({ workspace: root, origin: manifest.origin, uid: manifest.uid, actualUid: process.getuid(), client, clientExists: existsSync(client), markerProject: manifest.project });
  const lockPath = 'projects/researchdesk/e2e/package-lock.json';
  const expected = manifest.publicFiles.find(f => f.path === lockPath)?.sha256;
  const locked = windowsNpmArchives(readFileSync(safePath(resolve(root, lockPath), root)), expected);
  privateDirectory(client, root);
  writeFileSync(resolve(client, '.project'), 'fullstack-ai/researchdesk/ops/windows-e2e/v1\n', { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(client, '.npmrc'), windowsOfflineNpmrc, { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(client, '.globalnpmrc'), '', { flag: 'wx', mode: 0o600 });
  for (const name of ['tmp', 'appdata', 'localappdata', 'cache/npm']) privateDirectory(resolve(client, name), root);
  const directory = privateDirectory(resolve(root, '.local/capstone/windows-tgz'), root), receipts = [];
  manifest.windowsOfflineCache = { status: 'pending', lockSha256: locked.lockSha256, selectedPackages: locked.selected.length, excluded: locked.excluded, archives: [], tlsVerificationDisabled: false, onlineFallback: false }; save();
  for (const row of locked.selected) {
    const path = safePath(resolve(directory, row.file), root);
    if (existsSync(path) || existsSync(path + '.partial')) fail('REBUILD_WINDOWS_NEW_TGZ_ALREADY_EXISTS');
    const transfer = { path: row.path, url: row.url, attemptLimit: 3, retryExitCodes: [35], status: 'pending', attempts: [] };
    (manifest.windowsOfflineCache.transfers ??= []).push(transfer); save();
    const downloaded = await boundedWindowsTgzTransfer(async attempt => {
      const partial = path + `.partial-attempt-${attempt}`;
      if (existsSync(partial)) fail('REBUILD_WINDOWS_NEW_TGZ_ALREADY_EXISTS');
      writeFileSync(partial, '', { flag: 'wx', mode: 0o600 });
      const record = await step(`windows-tgz-${receipts.length + 1}-attempt-${attempt}`, manifest.preflight.commands.curl,
        ['--disable', '--fail', '--silent', '--show-error', '--proto', '=https', '--tlsv1.2', '--connect-timeout', '15', '--max-time', '120', '--retry', '0', '--output', partial, row.url], { timeout: 150000 });
      return { partial, record };
    }, { cancelled: () => operatorCancelled, pause: attempt => delay(attempt * 1000), onAttempt: ({ attempt, record, retry }) => {
      transfer.attempts.push({ attempt, step: record?.name ?? null, log: record?.log ?? null, status: record?.status ?? 'failed-before-launch', exitCode: record?.exitCode ?? null, signal: record?.signal ?? null, errorCode: record?.errorCode ?? null, retry });
      if (!retry && record?.status !== 'passed') transfer.status = 'failed'; save();
    } });
    // A completed TLS transfer is not an integrity pass. Any SRI failure stays
    // outside the transport retry policy and never imports content into npm.
    let checked;
    try { checked = verifyWindowsNpmArchive(readFileSync(privateFile(downloaded.partial, root)), row); }
    catch (error) { transfer.status = 'failed-integrity'; save(); throw error; }
    renameSync(downloaded.partial, path); transfer.status = 'passed-transfer-and-SRI'; save();
    receipts.push({ ...row, ...checked, relativePath: path.slice(root.length + 1) });
    manifest.windowsOfflineCache.archives = [...receipts]; save();
  }
  const cacheManifest = resolve(root, '.local/capstone/windows-offline-cache.json'), script = resolve(root, '.local/capstone/windows-offline-cache.ps1');
  const importerDirectory = privateDirectory(resolve(root, '.local/capstone/windows-cache-import'), root), importer = windowsCacacheImporterSource();
  writeFileSync(resolve(importerDirectory, '.project'), 'fullstack-ai/researchdesk/capstone/windows-cache-import/v1\n', { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(importerDirectory, 'package.json'), '{"private":true,"type":"commonjs"}\n', { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(importerDirectory, 'import-cache.cjs'), importer, { flag: 'wx', mode: 0o600 });
  writePrivate(cacheManifest, { project: 'fullstack-ai/researchdesk/capstone/windows-offline-cache/v1', workspace: root, windowsWorkspace: windowsPath(root), uid: manifest.uid, sourceTreeHash: manifest.sourceTreeHash, lockSha256: locked.lockSha256, archives: receipts, importerSha256: sha(importer) }, root, true);
  writeFileSync(script, windowsOfflineCachePowerShell(), { flag: 'wx', mode: 0o600 });
  try { await step('windows-offline-prefill-and-new-client', manifest.preflight.commands['powershell.exe'],
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', windowsPath(script), '-RepoRoot', windowsPath(root), '-ManifestPath', windowsPath(cacheManifest)], { timeout: 12 * 60000 }); }
  finally { secureWindowsClient(client); secureWindowsClient(importerDirectory); }
  const imported = JSON.parse(readFileSync(privateFile(resolve(importerDirectory, 'receipt.json'), root), 'utf8'));
  if (imported.project !== 'fullstack-ai/researchdesk/capstone/windows-cache-import/v1' || imported.workspace !== root || imported.uid !== manifest.uid || imported.sourceTreeHash !== manifest.sourceTreeHash || imported.lockSha256 !== locked.lockSha256 || imported.archives.length !== receipts.length || imported.onlineFallback !== false || imported.tlsVerificationDisabled !== false) fail('REBUILD_WINDOWS_CACHE_IMPORT_RECEIPT');
  chmodSync(resolve(importerDirectory, 'receipt.json'), 0o600);
  manifest.windowsOfflineCache.importReceipt = imported;
  manifest.windowsOfflineCache.status = 'passed'; save();
}

async function bootstrap() {
  await assertFreePorts();
  if (manifest.steps.some(s => s.phase === 'bootstrap' && s.status === 'passed')) fail('REBUILD_BOOTSTRAP_ALREADY_STARTED_REVIEW_PARTIAL_COPY');
  budget();
  const ai = await importAt('environments/ai/native-ai-control.mjs'); ai.prepareEnvironment();
  // This does not re-export explicit snapshots or modify any public lock input.
  await step('conda-create', manifest.preflight.commands.conda, ['create', '--yes', '--prefix', resolve(root, '.local/ai/conda'), '--no-default-packages', '--file', resolve(root, 'environments/ai/conda-linux-64.explicit.txt')], { timeout: 12 * 60000 });
  nativeCondaRecord();
  const python = resolve(root, '.local/ai/conda/bin/python');
  await step('pip-hash-install', python, pipCommandArguments(root, 'install'), { timeout: 12 * 60000 });
  await step('pip-check', python, pipCommandArguments(root, 'check'));
  await step('python-environment-marker', process.execPath, [resolve(root, 'environments/ai/native-ai-control.mjs'), 'mark-environment']);
  for (const name of ['frontend', 'backend', 'e2e']) await step(`npm-${name}`, 'npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: resolve(root, `projects/researchdesk/${name}`), timeout: 10 * 60000 });
  await step('postgres-native-build', 'bash', [resolve(root, 'scripts/install-backend-postgres.sh')], { timeout: 30 * 60000 });
  await step('redis-native-build', 'bash', [resolve(root, 'scripts/install-data-redis.sh')], { timeout: 15 * 60000 });
  await step('caddy-fixed-asset', process.execPath, [resolve(root, 'scripts/install-ops-caddy.mjs')]);
  await step('windows-node-independent-materialization', process.execPath, [resolve(root, 'projects/researchdesk/e2e/windows-client.mjs'), 'prepare-node']);
  await installOfflineWindowsClient();
  await step('windows-edge-short-path-unc-spike', process.execPath, [resolve(root, 'projects/researchdesk/e2e/windows-client.mjs'), 'spike']);
  if (sourceIdentity(root) !== manifest.sourceTreeHash) fail('REBUILD_BOOTSTRAP_SOURCE_DRIFT');
  manifest.bootstrap = 'passed'; manifest.status = 'pending'; manifest.cleanup = 'passed-no-service-start'; save();
}
function serviceArgs(kind, action) {
  return kind === 'postgres' ? [resolve(root, 'environments/backend/native-control.mjs'), action, 'test']
    : [resolve(root, 'environments/data/native-redis-control.mjs'), action, 'test', kind];
}
function serviceEvidence(kind) {
  const file = kind === 'postgres' ? resolve(root, '.local/backend/clusters/test/data/postmaster.pid') : resolve(root, `.local/data/instances/test-${kind}/redis.pid`);
  if (!existsSync(file)) return null;
  const pid = Number(readFileSync(safePath(file, root), 'utf8').split('\n')[0]), birth = processBirth(pid);
  if (!Number.isSafeInteger(pid) || pid <= 1) fail('REBUILD_SERVICE_PID');
  if (!birth) return null;
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8'), fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  if (fields[0] === 'Z') return null;
  const executable = realpathSync(`/proc/${pid}/exe`), expected = kind === 'postgres' ? resolve(root, '.local/backend/postgresql-18.6/bin/postgres') : resolve(root, '.local/data/redis-7.2.14/bin/redis-server');
  if (executable !== expected || lstatSync(`/proc/${pid}`).uid !== process.getuid()) fail('REBUILD_SERVICE_OWNER');
  if (kind === 'postgres') {
    const argv = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
    if (!argv.includes(resolve(root, '.local/backend/clusters/test/data'))) fail('REBUILD_SERVICE_DATA_DIRECTORY');
  }
  return { kind, pid, startTicks: birth, executable };
}
function resourceSocketClaims() {
  const socket = safePath(testPgSocketPath(root), root); let stat;
  try { stat = lstatSync(socket); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const cluster = privateDirectory(safePath(resolve(root, '.local/backend/clusters/test'), root, { existing: true }), root);
  privateDirectory(safePath(resolve(cluster, 'data'), root, { existing: true }), root); privateDirectory(safePath(dirname(socket), root, { existing: true }), root);
  const text = path => readFileSync(privateFile(path, root), 'utf8').trim();
  const evidence = serviceEvidence('postgres');
  if (!evidence) fail('REBUILD_PG_SOCKET_WITHOUT_LIVE_OWNER');
  const claim = postgresSocketClaim({ workspace: root, uid: manifest.uid, marker: text(resolve(cluster, '.project')), version: text(resolve(cluster, 'data/PG_VERSION')),
    pidLines: readFileSync(privateFile(resolve(cluster, 'data/postmaster.pid'), root), 'utf8').split('\n'),
    socketLockLines: readFileSync(privateFile(socket + '.lock', root), 'utf8').split('\n'), evidence,
    processUid: lstatSync(`/proc/${evidence.pid}`).uid, freshBirth: processBirth(evidence.pid),
    argv: readFileSync(`/proc/${evidence.pid}/cmdline`, 'utf8').split('\0'), stat });
  const fresh = lstatSync(socket);
  if (!fresh.isSocket() || fresh.uid !== claim.uid || fresh.dev !== claim.dev || fresh.ino !== claim.ino || processBirth(evidence.pid) !== claim.startTicks) fail('REBUILD_PG_SOCKET_OWNER_CHANGED');
  return [claim];
}
function track(kind) {
  const actual = serviceEvidence(kind); if (!actual) return;
  const old = manifest.services.find(s => s.kind === kind && !s.stopped);
  if (old && JSON.stringify(old.evidence) !== JSON.stringify(actual)) fail('REBUILD_SERVICE_IDENTITY_CHANGED');
  if (!old) manifest.services.push({ kind, evidence: actual, stopped: false }); save();
}
function opsRunDirectory() { return safePath(resolve(root, '.local/ops/runs'), root); }
function existingOpsRunIds() {
  const directory = opsRunDirectory();
  if (!existsSync(directory)) return [];
  privateDirectory(directory, root);
  return readdirSync(directory).filter(name => existsSync(safePath(resolve(directory, name, 'run.json'), root))).sort();
}
async function collectOwnedOpsRuns() {
  if (!manifest.opsRunScope) return [];
  const controller = await importAt('environments/ops/native-ops-control.mjs');
  const lib = await importAt('environments/ops/lib.mjs');
  const tracked = new Map((manifest.ownedOpsRuns ?? []).map(r => [r.runId, r]));
  for (const name of existingOpsRunIds()) {
    const path = resolve(opsRunDirectory(), name, 'run.json');
    const raw = JSON.parse(readFileSync(privateFile(path, root), 'utf8'));
    // Only this copy and this verification's release/synthetic descendant can enter the
    // ledger. Existing/foreign runs are preserved, never swept into a cleanup target.
    if (manifest.opsRunScope.preexistingRunIds.includes(name)) { if (tracked.has(name)) fail('REBUILD_OPS_RUN_PREEXISTING_CONFLICT'); continue; }
    let artifact;
    if (raw.releaseId !== manifest.releaseId) {
      if (!/^bad-[a-f0-9-]{36}$/.test(raw.releaseId ?? '')) { if (tracked.has(name)) fail('REBUILD_OPS_TRACKED_RELEASE_CHANGED'); continue; }
      const artifactPath = safePath(resolve(root, '.local/ops/releases', raw.releaseId, 'manifest.json'), root);
      if (!existsSync(artifactPath)) { if (tracked.has(name)) fail('REBUILD_OPS_TRACKED_ARTIFACT_MISSING'); continue; }
      const header = JSON.parse(readFileSync(privateFile(artifactPath, root), 'utf8'));
      if (header.syntheticBaseReleaseId !== manifest.releaseId) { if (tracked.has(name)) fail('REBUILD_OPS_TRACKED_BAD_BASE_CHANGED'); continue; }
    }
    const run = controller.loadRun(name);
    artifact = lib.verifyManifest(resolve(root, '.local/ops/releases', run.releaseId), { materialized: true, allowUnmaterialized: true });
    assertScopedOpsRun(run, artifact, manifest.opsRunScope, tracked.get(name));
    if (run.runId !== name) fail('REBUILD_OPS_RUN_DIRECTORY_IDENTITY');
    const previous = tracked.get(name);
    const receipt = { runId: run.runId, createdAt: run.createdAt, fixtureOwner: run.fixture?.owner ?? null,
      fixtureOwners: run.fixture?.owners ?? [], lastReleaseId: run.releaseId, sourceTreeHash: artifact.sourceTreeHash,
      artifactCoreHash: artifact.coreHash, cleanup: scopedOpsRunClosed(run) ? 'passed' : previous?.cleanup === 'failed' ? 'failed' : 'pending' };
    tracked.set(name, receipt);
  }
  for (const receipt of tracked.values()) if (!existsSync(resolve(opsRunDirectory(), receipt.runId, 'run.json'))) fail('REBUILD_OPS_TRACKED_RUN_MISSING');
  manifest.ownedOpsRuns = [...tracked.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)); save();
  return manifest.ownedOpsRuns;
}
async function cleanup() {
  // A still-live verifier could create another detached browser/main run after a scan.
  // Do not tear down its native dependencies or release the coordination lock yet.
  if (manifest.childProcesses.some(p => p.startTicks && processBirth(p.pid) === p.startTicks)) fail('REBUILD_PIPELINE_TOOL_STILL_RUNNING');
  const ops = await importAt('environments/ops/native-ops-control.mjs');
  const lib = await importAt('environments/ops/lib.mjs');
  const owned = await collectOwnedOpsRuns(), appFailures = [];
  for (const receipt of [...owned].reverse()) {
    try {
      const run = ops.loadRun(receipt.runId);
      const artifact = lib.verifyManifest(resolve(root, '.local/ops/releases', run.releaseId), { materialized: true, allowUnmaterialized: true });
      assertScopedOpsRun(run, artifact, manifest.opsRunScope, receipt);
      if (!scopedOpsRunClosed(run)) await ops.cleanupStack(receipt.runId, { keepServices: true });
      if (!scopedOpsRunClosed(ops.loadRun(receipt.runId))) fail('REBUILD_OPS_RUN_NOT_CLEANED');
      receipt.cleanup = 'passed'; save();
    } catch (error) { receipt.cleanup = 'failed'; receipt.errorCode = /^[A-Z_]+$/.test(error.message) ? error.message : 'REBUILD_OPS_CLEANUP_FAILED'; appFailures.push(error); save(); }
  }
  // Preserve native state if any app/fixture could not be safely cleaned: it may still
  // be needed for a later exact cleanup, and there must be no false all-stopped claim.
  if (appFailures.length) { manifest.cleanup = 'failed'; save(); throw appFailures[0]; }
  const failures = [];
  for (const record of [...manifest.services].reverse()) {
    if (record.stopped) continue;
    try {
      const actual = serviceEvidence(record.kind);
      if (actual && JSON.stringify(actual) !== JSON.stringify(record.evidence)) fail('REBUILD_CLEANUP_SERVICE_CHANGED');
      if (actual) await step(`stop-${record.kind}`, process.execPath, serviceArgs(record.kind, 'stop'), { timeout: 40000 });
      if (serviceEvidence(record.kind)) fail('REBUILD_CLEANUP_SERVICE_ALIVE');
      record.stopped = true; save();
    } catch (error) { record.cleanup = 'failed'; failures.push(error); save(); }
  }
  if (failures.length) { manifest.cleanup = 'failed'; save(); throw failures[0]; }
  manifest.cleanup = 'passed'; save();
}
function allOwnedWorkStopped() {
  if (manifest.childProcesses.some(p => p.startTicks && processBirth(p.pid) === p.startTicks)) return false;
  const ownedIds = new Set((manifest.ownedOpsRuns ?? []).map(r => r.runId));
  if (manifest.opsRunScope) for (const name of existingOpsRunIds()) {
    if (manifest.opsRunScope.preexistingRunIds.includes(name) || ownedIds.has(name)) continue;
    const run = JSON.parse(readFileSync(privateFile(resolve(opsRunDirectory(), name, 'run.json'), root), 'utf8'));
    if (run.releaseId === manifest.releaseId) return false;
    if (/^bad-[a-f0-9-]{36}$/.test(run.releaseId ?? '')) {
      const path = safePath(resolve(root, '.local/ops/releases', run.releaseId, 'manifest.json'), root);
      if (existsSync(path) && JSON.parse(readFileSync(privateFile(path, root), 'utf8')).syntheticBaseReleaseId === manifest.releaseId) return false;
    }
  }
  for (const receipt of manifest.ownedOpsRuns ?? []) {
    const path = resolve(opsRunDirectory(), receipt.runId, 'run.json');
    if (!existsSync(path)) return false;
    const run = JSON.parse(readFileSync(privateFile(path, root), 'utf8'));
    const artifactFile = resolve(root, '.local/ops/releases', run.releaseId, 'manifest.json');
    if (!existsSync(artifactFile)) return false;
    const artifact = JSON.parse(readFileSync(privateFile(artifactFile, root), 'utf8'));
    assertScopedOpsRun(run, artifact, manifest.opsRunScope, receipt);
    if (!scopedOpsRunClosed(run) || receipt.cleanup !== 'passed') return false;
    for (const p of run.processes) {
      if (processBirth(p.pid) !== p.startTicks) continue;
      const stat = readFileSync(`/proc/${p.pid}/stat`, 'utf8');
      if (!['Z', 'X'].includes(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0])) return false;
    }
  }
  const appLock = resolve(root, '.local/ops/test-run-lock.json');
  if (existsSync(appLock)) return false;
  // Check physical instances even if an earlier record says stopped: an interrupted
  // verifier might have restarted its own service after that observation.
  for (const kind of ['postgres', 'cache', 'queue']) if (serviceEvidence(kind)) return false;
  return true;
}
async function explicitStopLock() {
  const path = `/tmp/rd-capstone-port-lock-${process.getuid()}.json`;
  if (!existsSync(path)) return;
  const claim = JSON.parse(readFileSync(privateFile(path, '/tmp'), 'utf8'));
  assertStopClaim(claim, { workspace: root, uid: process.getuid() });
  if (processBirth(claim.pid) === claim.startTicks) {
    if (realpathSync(`/proc/${claim.pid}/exe`) !== realpathSync(process.execPath) || !readFileSync(`/proc/${claim.pid}/cmdline`, 'utf8').split('\0').includes(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'))) fail('REBUILD_STOP_LOCK_PROCESS_OWNER');
    process.kill(claim.pid, 'SIGTERM');
    const until = Date.now() + 60000;
    while (Date.now() < until && existsSync(path) && processBirth(claim.pid) === claim.startTicks) await delay(100);
    if (processBirth(claim.pid) === claim.startTicks) fail('REBUILD_OPERATOR_STOP_STILL_PENDING');
  }
  // An explicitly requested stop may recover only its own dead coordinator's lock.
  // Exact tracked child births and service identities remain enforced by cleanup below.
  if (existsSync(path)) {
    const current = JSON.parse(readFileSync(privateFile(path, '/tmp'), 'utf8'));
    if (current.token !== claim.token || current.workspace !== root || processBirth(current.pid) === current.startTicks) fail('REBUILD_STOP_LOCK_CHANGED');
    unlinkSync(path);
    manifest.coordinationRecovery = { previousPid: claim.pid, previousStartTicks: claim.startTicks, explicitAction: 'stop', previousOwnerStopped: true };
    save();
  }
}
async function stopRetainedTools() {
  for (const p of manifest.childProcesses.filter(p => !p.completed)) {
    if (!p.startTicks || processBirth(p.pid) !== p.startTicks) { p.completed = true; p.stopObservation = 'original-birth-gone'; save(); continue; }
    assertOwnedTool(p, { startTicks: processBirth(p.pid), executable: realpathSync(`/proc/${p.pid}/exe`), cwd: realpathSync(`/proc/${p.pid}/cwd`), uid: lstatSync(`/proc/${p.pid}`).uid });
    process.kill(-p.pid, 'SIGTERM');
    const until = Date.now() + 8000; while (Date.now() < until && processBirth(p.pid) === p.startTicks) await delay(100);
    if (processBirth(p.pid) === p.startTicks) fail('REBUILD_RETAINED_TOOL_STOP_PENDING');
    p.completed = true; p.stopObservation = 'exact-tool-group-term-observed'; save();
  }
}
async function verify() {
  if (manifest.bootstrap !== 'passed') fail('REBUILD_BOOTSTRAP_REQUIRED');
  if (manifest.services.some(s => !s.stopped)) fail('REBUILD_PREVIOUS_SERVICE_CLEANUP_REQUIRED');
  if (manifest.releaseId) fail('REBUILD_VERIFICATION_ALREADY_ATTEMPTED_EXPORT_NEW_COPY');
  await assertFreePorts(); budget();
  manifest.releaseId = `release-rebuild-${randomUUID()}`; manifest.verifyRunId = null; manifest.verification = 'pending';
  manifest.opsRunScope = { workspace: root, releaseId: manifest.releaseId, sourceTreeHash: manifest.sourceTreeHash, createdAfter: new Date().toISOString(), preexistingRunIds: existingOpsRunIds() };
  manifest.ownedOpsRuns = []; save();
  let verificationFailure;
  try {
    await step('backend-build-for-native-init', 'npm', ['run', 'build'], { cwd: resolve(root, 'projects/researchdesk/backend') });
    try { await step('new-postgres-init', process.execPath, serviceArgs('postgres', 'init')); } finally { track('postgres'); }
    if (!manifest.services.some(s => s.kind === 'postgres' && !s.stopped)) fail('REBUILD_NEW_POSTGRES_REQUIRED');
    await step('test-migrations-0001-0004', process.execPath, [resolve(root, 'projects/researchdesk/backend/dist/src/infrastructure/db-cli.js'), 'migrate', '--target', 'test']);
    await step('vector-new-prefix-build-and-enable', 'bash', [resolve(root, 'scripts/ai-pgvector-setup.sh'), '--target', 'test'], { timeout: 5 * 60000 });
    await step('new-checkpoint-schema', process.execPath, [resolve(root, 'scripts/ai-checkpoint-setup.mjs'), '--target', 'test']);
    for (const kind of ['cache', 'queue']) {
      await step(`new-redis-${kind}-init`, process.execPath, serviceArgs(kind, 'init'));
      try { await step(`new-redis-${kind}-start`, process.execPath, serviceArgs(kind, 'start')); } finally { track(kind); }
      await step(`redis-${kind}-check`, process.execPath, serviceArgs(kind, 'check'));
    }
    await step('new-release-build', process.execPath, [resolve(root, 'scripts/ops-build-release.mjs'), '--reference', '--target=test', `--release-id=${manifest.releaseId}`]);
    await step('new-release-materialize', process.execPath, [resolve(root, 'scripts/ops-build-release.mjs'), `--materialize=${manifest.releaseId}`]);
    // Write a tiny private runner so the original root never imports copy-bound ops modules.
    const script = resolve(root, '.local/capstone/verify-bound-runner.mjs');
    const body = `import { readFileSync, writeFileSync } from 'node:fs';\nimport { verifyRelease } from ${JSON.stringify(pathToFileURL(resolve(root, 'scripts/ops-verify.mjs')).href)};\nconst m=JSON.parse(readFileSync(${JSON.stringify(manifestPath(root))},'utf8'));\nconst r=await verifyRelease(m.releaseId,{client:'windows',keepServices:true,leaveRunning:true,ownedServices:m.services.filter(s=>!s.stopped).map(s=>s.evidence)});\nwriteFileSync(${JSON.stringify(resolve(root, '.local/capstone/verification-result.json'))},JSON.stringify(r)+'\\n',{mode:0o600,flag:'wx'});\n`;
    if (existsSync(script)) fail('REBUILD_VERIFY_SCRIPT_ALREADY_EXISTS');
    writeFileSync(script, body, { flag: 'wx', mode: 0o600 });
    try { await step('new-workspace-full-pipeline', process.execPath, [script], { timeout: 55 * 60000 }); }
    finally {
      const resultPath = resolve(root, '.local/capstone/verification-result.json');
      if (existsSync(resultPath)) { const result = JSON.parse(readFileSync(resultPath, 'utf8')); manifest.verifyRunId = result.runId; manifest.verificationReceipt = result; save(); }
      // Collect browser-round AND main runs even if the verifier was terminated before
      // returning a main receipt. All ownership/source/fixture guards precede cleanup.
      const collected = await collectOwnedOpsRuns();
      if (!manifest.verifyRunId) {
        const mains = collected.filter(r => !r.runId.startsWith('run-browser-'));
        if (mains.length > 1) fail('REBUILD_MULTIPLE_MAIN_RUNS');
        manifest.verifyRunId = mains[0]?.runId ?? null; save();
      }
    }
    const r = manifest.verificationReceipt;
    if (r?.passed !== true || r.releaseId !== manifest.releaseId || r.sourceTreeHash !== manifest.sourceTreeHash || r.client !== 'windows' || Object.values(r.checks).some(s => s !== 'passed')) fail('REBUILD_NEW_RECEIPT_REQUIRED');
    await step('actual-bad-candidate-and-recovery', process.execPath, [resolve(root, 'scripts/ops-drill.mjs'), '--reference', `--run-id=${r.runId}`, `--previous=${manifest.releaseId}`], { timeout: 5 * 60000 });
    const drill = JSON.parse(readFileSync(resolve(root, `.local/ops/runs/${r.runId}/drill-latest.json`), 'utf8'));
    if (!drill.passed || !drill.candidateFailureObserved || drill.actualExitCode !== 42 || drill.recoveredReleaseId !== manifest.releaseId) fail('REBUILD_RECOVERY_RECEIPT_REQUIRED');
    if (sourceIdentity(root) !== manifest.sourceTreeHash) fail('REBUILD_FINAL_SOURCE_DRIFT');
    manifest.drillReceipt = { passed: true, actualExitCode: drill.actualExitCode, runId: r.runId, previousReleaseId: manifest.releaseId, candidateId: drill.candidateId, elapsedMs: drill.elapsedMs };
    manifest.verification = 'passed'; manifest.status = 'pending'; save();
  } catch (error) { verificationFailure = error; manifest.verification = 'failed'; manifest.status = 'failed'; manifest.errorCode = /^[A-Z_]+$/.test(error.message) ? error.message : 'REBUILD_VERIFY_FAILED'; save(); }
  finally { try { await cleanup(); } catch (e) { manifest.status = 'failed'; manifest.cleanup = 'failed'; save(); throw e; } }
  if (verificationFailure) throw verificationFailure;
  try { budget(); manifest.status = 'passed'; manifest.completedAt = new Date().toISOString(); save(); }
  catch (error) { manifest.status = 'failed'; manifest.errorCode = 'REBUILD_FINAL_RESOURCE_CHECK_FAILED'; save(); throw error; }
}
export async function main(argv = process.argv.slice(2)) {
  if (argv.length !== 1 || !['bootstrap', 'verify', 'status', 'stop'].includes(argv[0])) fail('REBUILD_RUNNER_ARGUMENTS');
  context(); phase = argv[0];
  if (phase === 'status') {
    console.info(JSON.stringify({ project, runId: manifest.runId, workspace: root, level: 'R2', status: manifest.status, sourceTreeHash: manifest.sourceTreeHash,
      bootstrap: manifest.bootstrap ?? 'not-run', verification: manifest.verification ?? 'not-run', cleanup: manifest.cleanup, reused: manifest.reused,
      nativeCondaIntegrity: manifest.condaIntegrity?.status ?? manifest.preflight.nativeCondaIntegrity, byteLimit: manifest.byteLimit,
      resources: manifest.resources ?? null, releaseId: manifest.releaseId ?? null, verifyRunId: manifest.verifyRunId ?? null,
      ownedOpsRuns: (manifest.ownedOpsRuns ?? []).map(r => ({ runId: r.runId, cleanup: r.cleanup })),
      services: manifest.services.map(s => ({ kind: s.kind, stopped: s.stopped })), remoteCI: 'not-run', publication: 'not-run', realAI: 'not-run' }, null, 2)); return;
  }
  if (phase === 'stop') { await explicitStopLock(); context(); }
  process.once('SIGTERM', operatorSignal); process.once('SIGINT', operatorSignal);
  await coordinated(async () => {
    preparePrivateNpm();
    if (phase === 'bootstrap') { try { await bootstrap(); } catch (e) { manifest.status = 'failed'; manifest.errorEvidence = rebuildErrorEvidence(e, root); manifest.errorCode = manifest.errorEvidence.code; save(); throw e; } }
    else if (phase === 'verify') await verify();
    else { await stopRetainedTools(); await cleanup(); }
  }, { workspace: root, releasable: allOwnedWorkStopped });
  console.info(JSON.stringify({ workspace: root, runId: manifest.runId, phase, status: manifest.status, bootstrap: manifest.bootstrap ?? 'not-run', verification: manifest.verification ?? 'not-run', cleanup: manifest.cleanup, retained: true }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => {
  console.error(`CAPSTONE ${rebuildErrorEvidence(error, root).code}; private logs/copy retained, no reset/global install.`); process.exitCode = 1;
});
