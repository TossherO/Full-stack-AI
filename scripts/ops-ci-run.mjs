// Optional future GitHub-hosted execution. Importing this module is read-only.
// No CI success is claimed by file presence or by the pure contract tests below.
import { existsSync, readFileSync, readdirSync, lstatSync, realpathSync, mkdirSync, writeFileSync, openSync, closeSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { userInfo } from 'node:os';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { root, local, backend, digest, sourceTreeHash, readPrivate, writePrivate, privateFile, safePath, verifyManifest, entry, failClosed, idPattern } from '../environments/ops/lib.mjs';
import { buildRelease, materialize } from './ops-build-release.mjs';

const ciProject = 'fullstack-ai/researchdesk/ops/ci/v1';
const bootstrapProject = 'fullstack-ai/researchdesk/ops/ci/bootstrap/v1';
const componentKinds = ['postgres', 'cache', 'queue'];
const gates = ['bootstrap', 'fast', 'native-initialize', 'build', 'browser', 'http', 'observe', 'load', 'restore', 'full', 'release', 'cleanup'];
const fail = code => { throw new Error(code); };

/** Pure accident-prevention contract; not a sandbox against malicious repository code. */
export function validateCiContext({ env, platform, arch, uid, username, node, os }) {
  if (env.GITHUB_ACTIONS !== 'true' || env.CI !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted'
      || env.RUNNER_OS !== 'Linux' || env.RUNNER_ARCH !== 'X64' || platform !== 'linux' || arch !== 'x64'
      || !Number.isSafeInteger(uid) || uid <= 0 || username !== 'runner' || node !== 'v24.21.0') fail('CI_HOSTED_CONTEXT_REQUIRED');
  if (!['pull_request', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) || env.ImageOS !== 'ubuntu24'
      || env.GITHUB_SERVER_URL !== 'https://github.com' || !/^ID=["']?ubuntu["']?$/m.test(os)
      || !/^VERSION_ID=["']?24\.04["']?$/m.test(os)) fail('CI_SUPPORTED_IMAGE_REQUIRED');
  if (!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID ?? '') || !/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ATTEMPT ?? '')
      || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.GITHUB_REPOSITORY ?? '')) fail('CI_RUN_IDENTITY');
  const repository = env.GITHUB_REPOSITORY.split('/')[1];
  if (env.GITHUB_WORKSPACE !== `/home/runner/work/${repository}/${repository}` || env.RUNNER_TEMP !== '/home/runner/work/_temp'
      || !/^\/home\/runner\/work\/_temp\/researchdesk-bootstrap\.[A-Za-z0-9]+$/.test(env.OPS_CI_BOOTSTRAP_DIR ?? '')
      || env.PLAYWRIGHT_BROWSERS_PATH !== `${env.GITHUB_WORKSPACE}/.local/ops/browser-cache`) fail('CI_EPHEMERAL_PATH_REQUIRED');
  for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'DEEPSEEK_API_KEY', 'AI_REAL_API_KEY', 'SELENIUM_REMOTE_URL']) {
    if (env[key]) fail('CI_REAL_OR_REMOTE_DISABLED');
  }
  return true;
}

function hostedPath(path, { file = false } = {}) {
  if (!path?.startsWith('/home/runner/work/') || /[\r\n]/.test(path) || realpathSync(path) !== path) fail('CI_HOSTED_PATH');
  for (let cursor = path; cursor !== '/'; cursor = dirname(cursor)) if (lstatSync(cursor).isSymbolicLink()) fail('CI_HOSTED_SYMLINK');
  const info = lstatSync(path);
  if (info.uid !== process.getuid() || (file ? !info.isFile() || Boolean(info.mode & 0o077) : !info.isDirectory())) fail('CI_HOSTED_OWNERSHIP');
  return path;
}

function guard(env) {
  validateCiContext({ env, platform: process.platform, arch: process.arch, uid: process.getuid?.(), username: userInfo().username, node: process.version, os: readFileSync('/etc/os-release', 'utf8') });
  if (root !== env.GITHUB_WORKSPACE) fail('CI_WORKSPACE_IDENTITY');
  hostedPath(root); hostedPath(env.RUNNER_TEMP); hostedPath(env.OPS_CI_BOOTSTRAP_DIR); hostedPath(env.PLAYWRIGHT_BROWSERS_PATH);
  if (lstatSync(env.OPS_CI_BOOTSTRAP_DIR).mode & 0o077 || lstatSync(env.PLAYWRIGHT_BROWSERS_PATH).mode & 0o077) fail('CI_PRIVATE_CACHE_REQUIRED');
  const receipt = JSON.parse(readFileSync(hostedPath(resolve(env.OPS_CI_BOOTSTRAP_DIR, 'bootstrap.json'), { file: true }), 'utf8'));
  const lockPath = resolve(root, 'environments/ops/ci.lock.json'), lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (receipt.schemaVersion !== 1 || receipt.project !== bootstrapProject || receipt.passed !== true || receipt.workspace !== root
      || receipt.runId !== env.GITHUB_RUN_ID || receipt.attempt !== env.GITHUB_RUN_ATTEMPT || receipt.node !== process.version
      || receipt.npm !== '11.19.0' || receipt.ciLockSha256 !== digest(readFileSync(lockPath)) || lock.project !== ciProject) fail('CI_BOOTSTRAP_RECEIPT');
  for (const [path, hash] of Object.entries(lock.locks)) if (digest(readFileSync(resolve(root, path))) !== hash) fail('CI_LOCK_DRIFT');
  const browser = validateBrowserReceipt(JSON.parse(readFileSync(hostedPath(resolve(env.OPS_CI_BOOTSTRAP_DIR, 'browser-bootstrap.json'), { file: true }), 'utf8')));
  privateFile(resolve(local, '.project'));
  if (readFileSync(resolve(local, '.project'), 'utf8').trim() !== 'fullstack-ai/researchdesk/ops/v1') fail('CI_OPS_MARKER');
  for (const path of ['.local/backend/clusters/test', '.local/backend/clusters/dev', '.local/data/instances', '.local/ops/test-run-lock.json']) {
    if (existsSync(resolve(root, path))) fail('CI_EXISTING_RUNTIME_STATE');
  }
  if (readdirSync(resolve(local, 'runs')).length || existsSync(resolve(env.RUNNER_TEMP, 'ops-ci-public'))) fail('CI_EXISTING_RUN_OR_UPLOAD');
  for (const name of ['backend', 'data', 'ai']) for (const suffix of ['.env.dev', '.env.test', '.setup.dev', '.setup.test']) {
    if (existsSync(resolve(root, `environments/${name}/${suffix}`))) fail('CI_EXISTING_CREDENTIALS');
  }
  const fast = readPrivate(resolve(local, 'reports/gate-fast-reference.json'));
  if (fast.passed !== true || fast.level !== 'fast' || fast.mode !== 'reference' || fast.sourceTreeHash !== sourceTreeHash()
      || !fast.checks.length || fast.checks.some(c => c.status !== 'passed')) fail('CI_MATCHING_FAST_REQUIRED');
  return { receipt, browser, fast, lock };
}

export function validateBrowserReceipt(browser) {
  if (browser?.launch !== 'passed' || browser.applicationJourneys !== 'not-run' || browser.playwright !== '1.63.0'
      || browser.revision !== '1243' || browser.version !== '153.0.8010.12' || browser.chromiumSandbox !== true
      || !/^[a-f0-9]{64}$/.test(browser.executableSha256)) fail('CI_BROWSER_LAUNCH_RECEIPT');
  return browser;
}

export function validateVerification(report, { releaseId, sourceHash, coreHash }) {
  if (report?.passed !== true || report.releaseId !== releaseId || report.sourceTreeHash !== sourceHash
      || report.coreHash !== coreHash || !idPattern.test(report.runId ?? '')) fail('CI_REQUIRED_REPORT_FAILED');
  for (const name of ['browser', 'http', 'observe', 'load', 'restore', 'full', 'release']) {
    if (report.checks?.[name] !== 'passed') fail('CI_REQUIRED_CHECK_PENDING');
  }
  return report;
}

function processEvidence(kind) {
  const directory = kind === 'postgres' ? resolve(root, '.local/backend/clusters/test/data') : resolve(root, `.local/data/instances/test-${kind}`);
  const file = resolve(directory, kind === 'postgres' ? 'postmaster.pid' : 'redis.pid');
  if (!existsSync(file)) return null;
  safePath(file, root);
  const pid = Number(readFileSync(file, 'utf8').split('\n')[0]);
  if (!Number.isSafeInteger(pid) || pid <= 1) fail('CI_SERVICE_PID');
  if (!existsSync(`/proc/${pid}/stat`)) return null;
  const text = readFileSync(`/proc/${pid}/stat`, 'utf8'), fields = text.slice(text.lastIndexOf(')') + 2).split(' ');
  if (['Z', 'X'].includes(fields[0])) return null;
  const executable = kind === 'postgres' ? resolve(root, '.local/backend/postgresql-18.6/bin/postgres') : resolve(root, '.local/data/redis-7.2.14/bin/redis-server');
  if (realpathSync(`/proc/${pid}/exe`) !== executable || lstatSync(`/proc/${pid}`).uid !== process.getuid()) fail('CI_SERVICE_PID_OWNERSHIP');
  return { kind, pid, startTicks: fields[19], executable };
}

function serviceArguments(kind, action) {
  return [resolve(root, kind === 'postgres' ? 'environments/backend/native-control.mjs' : 'environments/data/native-redis-control.mjs'), action, 'test', ...(kind === 'postgres' ? [] : [kind])];
}

async function freePorts() {
  for (const port of [15433, 16381, 16382, 3001, 18002, 4173]) await new Promise((done, reject) => {
    const server = createServer(); server.once('error', () => reject(new Error('CI_PORT_BUSY')));
    server.listen(port, '127.0.0.1', () => server.close(done));
  });
}

function runner(directory) {
  let sequence = 0;
  return async (name, binary, args, { timeout = 120000, cwd = root } = {}) => {
    if (!/^[a-z][a-z0-9-]+$/.test(name)) fail('CI_STEP_NAME');
    const path = safePath(resolve(directory, `${String(++sequence).padStart(2, '0')}-${name}.log`));
    const fd = openSync(path, 'wx', 0o600);
    try {
      await new Promise((done, reject) => {
        const child = spawn(binary, args, { cwd, env: { ...process.env, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' }, stdio: ['ignore', fd, fd] });
        let expired = false;
        const timer = setTimeout(() => { expired = true; child.kill('SIGTERM'); }, timeout);
        child.once('error', () => { clearTimeout(timer); reject(new Error('CI_STEP_START_FAILED')); });
        child.once('exit', code => { clearTimeout(timer); if (code === 0 && !expired) done(); else reject(new Error(expired ? 'CI_STEP_TIMEOUT' : 'CI_STEP_FAILED')); });
      });
    } finally { closeSync(fd); }
    console.info(`CI step ${name}: passed; raw output retained privately, not uploaded.`);
  };
}

/** Only explicit labels/booleans/public code hashes ever leave private CI state. */
export function publicSummary(input) {
  if (!Array.isArray(input.stages) || input.stages.some(s => !gates.includes(s.name) || !['passed', 'failed', 'pending'].includes(s.status))) fail('CI_PUBLIC_ALLOWLIST');
  const result = { schemaVersion: 1, project: ciProject, status: input.passed === true ? 'passed' : 'failed',
    runtime: 'ubuntu-24.04/native-node-conda-postgres-redis-caddy', mode: 'reference', target: 'test',
    stages: input.stages.map(s => ({ name: s.name, status: s.status })), model: 'fake-v1', supplierCalls: 0,
    browser: { playwright: '1.63.0', revision: '1243', version: '153.0.8010.12', channel: 'bundled-headless-chromium' },
    deployment: 'not-run', realModelQuality: 'not-run', rawArtifactsUploaded: false };
  if (input.releaseId !== undefined) { if (!idPattern.test(input.releaseId)) fail('CI_PUBLIC_RELEASE_ID'); result.releaseId = input.releaseId; }
  for (const key of ['sourceTreeHash', 'coreHash']) if (input[key] !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(input[key])) fail('CI_PUBLIC_HASH'); result[key] = input[key];
  }
  if (input.browserExecutableHash !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(input.browserExecutableHash)) fail('CI_PUBLIC_HASH'); result.browser.executableSha256 = input.browserExecutableHash;
  }
  if (input.errorCode !== undefined) result.errorCode = /^[A-Z_]{1,80}$/.test(input.errorCode) ? input.errorCode : 'CI_FAILED';
  if (input.passed && (input.stages.length !== gates.length || gates.some(name => input.stages.find(s => s.name === name)?.status !== 'passed'))) fail('CI_PUBLIC_MISSING_GATE');
  return result;
}

export async function runCiReference(argv = process.argv.slice(2)) {
  if (argv.length !== 1 || argv[0] !== '--reference') fail('CI_EXPLICIT_REFERENCE_ONLY');
  const verified = guard(process.env); // No mutation, download, init or service signal occurs before this guard.
  const sourceHash = sourceTreeHash(), stages = gates.map(name => ({ name, status: 'pending' }));
  const mark = (name, status = 'passed') => { stages.find(s => s.name === name).status = status; };
  mark('bootstrap'); mark('fast');
  const publicDirectory = resolve(process.env.RUNNER_TEMP, 'ops-ci-public'); mkdirSync(publicDirectory, { mode: 0o700 });
  const journalDirectory = safePath(resolve(local, 'reports', `ci-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`));
  if (existsSync(journalDirectory)) fail('CI_JOURNAL_EXISTS'); mkdirSync(journalDirectory, { mode: 0o700 });
  const step = runner(journalDirectory), services = new Map();
  let manifest, failure, cleanupFailure, currentGate = 'native-initialize';
  const journal = () => writePrivate(resolve(journalDirectory, 'initialization.json'), { project: ciProject, target: 'test', services: [...services.values()] });
  const track = kind => { const evidence = processEvidence(kind); if (evidence) {
    const previous = services.get(kind); if (previous && JSON.stringify(previous) !== JSON.stringify(evidence)) fail('CI_SERVICE_EVIDENCE_CHANGED');
    services.set(kind, evidence); journal();
  } };
  try {
    await freePorts();
    try { await step('postgres-init', process.execPath, serviceArguments('postgres', 'init')); } finally { track('postgres'); }
    if (!services.has('postgres')) fail('CI_NEW_POSTGRES_NOT_RUNNING');
    await step('test-migrations', process.execPath, [resolve(backend, 'dist/src/infrastructure/db-cli.js'), 'migrate', '--target', 'test']);
    await step('test-vector', 'bash', [resolve(root, 'scripts/ai-pgvector-setup.sh'), '--target', 'test'], { timeout: 300000 });
    await step('test-checkpoints', process.execPath, [resolve(root, 'scripts/ai-checkpoint-setup.mjs'), '--target', 'test']);
    for (const kind of ['cache', 'queue']) {
      await step(`redis-${kind}-init`, process.execPath, serviceArguments(kind, 'init'));
      try { await step(`redis-${kind}-start`, process.execPath, serviceArguments(kind, 'start')); } finally { track(kind); }
      if (!services.has(kind)) fail('CI_NEW_REDIS_NOT_RUNNING');
      await step(`redis-${kind}-check`, process.execPath, serviceArguments(kind, 'check'));
    }
    mark('native-initialize');
    currentGate = 'build';
    manifest = await buildRelease({ mode: 'reference', target: 'test', releaseId: `ci-release-${randomUUID().replaceAll('-', '')}` });
    materialize(manifest.releaseId); mark('build');
    if (manifest.sourceTreeHash !== sourceHash || sourceTreeHash() !== sourceHash) fail('CI_SOURCE_DRIFT');
    // Same local/CI verification semantics: no second browser/restore implementation in CI.
    // This shared helper owns its round/main fixtures and application processes in a finally block.
    currentGate = 'full';
    const { verifyRelease } = await import('./ops-verify.mjs');
    const verification = validateVerification(await verifyRelease(manifest.releaseId, { client: 'linux', keepServices: true, ownedServices: [...services.values()] }),
      { releaseId: manifest.releaseId, sourceHash, coreHash: manifest.coreHash });
    for (const name of ['browser', 'http', 'observe', 'load', 'restore', 'full', 'release']) mark(name, verification.checks[name]);
    const full = readPrivate(resolve(local, 'reports', `full-${manifest.releaseId}.json`));
    if (full.passed !== true || full.mode !== 'reference' || full.level !== 'full' || full.releaseId !== manifest.releaseId
        || full.sourceTreeHash !== sourceHash || full.coreHash !== manifest.coreHash || full.checks.some(c => c.status !== 'passed')) fail('CI_FULL_RECEIPT');
    currentGate = 'release';
    const release = readPrivate(resolve(local, 'reports/gate-release-reference.json'));
    if (release.passed !== true || release.level !== 'release' || release.releaseId !== manifest.releaseId || release.coreHash !== manifest.coreHash || sourceTreeHash() !== sourceHash) fail('CI_RELEASE_RECEIPT');
    verifyManifest(resolve(local, 'releases', manifest.releaseId), { materialized: true });
  } catch (error) {
    failure = error; mark(currentGate, 'failed');
  } finally {
    try {
      // Services were absent before this CI invocation. Never signal an unverified/recycled PID.
      if (existsSync(resolve(local, 'test-run-lock.json'))) fail('CI_APP_CLEANUP_INCOMPLETE');
      for (const kind of [...componentKinds].reverse()) {
        if (!services.has(kind)) continue;
        const current = processEvidence(kind), expected = services.get(kind);
        if (current && JSON.stringify(current) !== JSON.stringify(expected)) fail('CI_CLEANUP_PID_CHANGED');
        if (current) await step(`stop-${kind}`, process.execPath, serviceArguments(kind, 'stop'));
      }
      mark('cleanup');
    } catch (error) { cleanupFailure = error; mark('cleanup', 'failed'); }
    const error = failure ?? cleanupFailure;
    const summary = publicSummary({ stages, passed: !error && stages.every(s => s.status === 'passed'), releaseId: manifest?.releaseId,
      sourceTreeHash: sourceHash, coreHash: manifest?.coreHash, browserExecutableHash: verified.browser.executableSha256, errorCode: error?.message });
    const output = resolve(publicDirectory, 'summary.json');
    if (existsSync(output) || realpathSync(publicDirectory) !== publicDirectory || lstatSync(publicDirectory).uid !== process.getuid()) fail('CI_PUBLIC_OUTPUT_IDENTITY');
    writeFileSync(output, JSON.stringify(summary, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    console.info(JSON.stringify(summary));
  }
  if (failure || cleanupFailure) throw failure ?? cleanupFailure;
  return readFileSync(resolve(publicDirectory, 'summary.json'), 'utf8');
}

if (entry(import.meta.url)) runCiReference().catch(failClosed);
