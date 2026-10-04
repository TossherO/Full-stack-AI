import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, openSync, closeSync, realpathSync, lstatSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { root, local, project, aiPython, caddy, prepare, privateFile, safePath, readPrivate, writePrivate, digest, command, delay, idPattern, verifyManifest, argumentsOf, entry, failClosed } from './lib.mjs';
import { materialize } from '../../scripts/ops-build-release.mjs';
import { createFixture, cleanupFixture, assertFixtureDatabase } from './fixtures.mjs';

const lockPath = resolve(local, 'test-run-lock.json');
/** Only in-process launch handles are tracked; this never grants authority to signal a PID. */
export function createOwnedChildExitTracker() {
  const pending = new Map(), failures = new Map();
  function identity(evidence, runId) {
    if (!idPattern.test(runId) || !Number.isSafeInteger(evidence.pid) || evidence.pid <= 1
      || !/^[0-9]+$/.test(evidence.startTicks ?? '') || typeof evidence.component !== 'string') throw new Error('EXIT_RECEIPT_OWNER');
    return `${runId}/${evidence.pid}/${evidence.startTicks}`;
  }
  function failure(code) { const error = new Error('EXIT_RECEIPT_FAILED'); error.receiptFailureCode = code; return error; }
  return {
    register(child, evidence, runId, receipt) {
      const key = identity(evidence, runId);
      if (child.pid !== evidence.pid || pending.has(key) || failures.has(key)) throw new Error('EXIT_RECEIPT_OWNER');
      const component = evidence.component;
      // Resolve failures as data: an exit callback can run before anybody awaits it.
      const completion = Promise.resolve(receipt).then(outcome => {
        if (outcome?.saved !== true) failures.set(key, { component, code: safeFailureClass({ message: outcome?.failureCode }) });
        pending.delete(key);
      }, error => {
        failures.set(key, { component, code: safeFailureClass(error) }); pending.delete(key);
      });
      pending.set(key, { component, completion });
    },
    async wait(evidence, { runId, timeoutMs = 9000 } = {}) {
      const key = identity(evidence, runId);
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 9000) throw new Error('EXIT_RECEIPT_LIMITS');
      const savedFailure = failures.get(key), entry = pending.get(key);
      if ((savedFailure && savedFailure.component !== evidence.component) || (entry && entry.component !== evidence.component)) throw new Error('EXIT_RECEIPT_OWNER');
      if (savedFailure) throw failure(savedFailure.code);
      if (!entry) return false; // Cross-process controller: /proc proof only, never invent an exit receipt.
      let timer;
      try {
        await Promise.race([entry.completion, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('OWNED_CHILD_EXIT_TIMEOUT')), timeoutMs); })]);
      } finally { clearTimeout(timer); }
      const error = failures.get(key); if (error) throw failure(error.code);
      return true;
    },
    pendingCount: () => pending.size,
    failureCount: () => failures.size,
  };
}
const ownedChildExits = createOwnedChildExitTracker();
function runPath(runId) { if (!idPattern.test(runId)) throw new Error('RUN_ID'); return safePath(resolve(local, 'runs', runId, 'run.json')); }
export function loadRun(runId) {
  prepare(); const record = readPrivate(runPath(runId));
  if (record.project !== project || record.runId !== runId || record.target !== 'test' || !['learner', 'reference'].includes(record.mode) || !idPattern.test(record.releaseId)) throw new Error('RUN_MARKER');
  return record;
}
export function saveRun(record) { writePrivate(runPath(record.runId), record); }
function procStat(pid) {
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8'), tail = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  if (!/^[0-9]+$/.test(tail[19] ?? '')) throw new Error('PID_STAT');
  return { state: tail[0], startTicks: tail[19] };
}
const procObserver = {
  probe: pid => process.kill(pid, 0), stat: procStat,
  argv: pid => readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').filter(Boolean),
  cwd: pid => realpathSync(`/proc/${pid}/cwd`),
};
/** Pure injectable observation path; the public controller uses only real /proc below. */
export function inspectPidEvidence(record, observer) {
  if (!Number.isSafeInteger(record.pid) || record.pid <= 1) throw new Error('PID');
  try { observer.probe(record.pid); } catch (e) { if (e.code === 'ESRCH') return false; throw new Error('PID_PERMISSION'); }
  try {
    const before = observer.stat(record.pid);
    if (before.startTicks !== record.startTicks) throw new Error('PID_OWNERSHIP');
    if (['Z', 'X'].includes(before.state)) return false;
    const argv = observer.argv(record.pid);
    // Linux can clear mm/cmdline between a live stat read and zombie/reaping.
    // An empty argv alone is never proof of ownership or permission to signal.
    if (!argv.length) {
      const after = observer.stat(record.pid);
      if (after.startTicks !== record.startTicks) throw new Error('PID_OWNERSHIP');
      if (['Z', 'X'].includes(after.state)) return false;
      throw new Error('PID_OWNERSHIP');
    }
    // Nonempty mismatches always fail; a later exit cannot excuse an unknown PID.
    if (JSON.stringify(argv) !== JSON.stringify([record.binary, ...record.argv]) || observer.cwd(record.pid) !== record.cwd) throw new Error('PID_OWNERSHIP');
    return true;
  } catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') return false; throw error; }
}
export function liveEvidence(record) { return inspectPidEvidence(record, procObserver); }
/** After an owned SIGTERM, only observe the same birth; never inspect or signal a different PID. */
export function inspectBirthEvidence(record, observer = procObserver) {
  if (!Number.isSafeInteger(record.pid) || record.pid <= 1 || !/^[0-9]+$/.test(record.startTicks ?? '')) throw new Error('PID');
  try {
    const stat = observer.stat(record.pid);
    if (stat.startTicks !== record.startTicks) throw new Error('PID_OWNERSHIP');
    return !['Z', 'X'].includes(stat.state);
  } catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') return false; throw error; }
}
export function assertStopReceipt(evidence, runId) {
  const receipt = evidence.stopReceipt;
  if (receipt?.schemaVersion !== 1 || receipt.project !== project || receipt.runId !== runId
    || receipt.pid !== evidence.pid || receipt.startTicks !== evidence.startTicks || receipt.component !== evidence.component
    || receipt.signal !== 'SIGTERM' || !['sent', 'already-gone'].includes(receipt.outcome)
    || typeof receipt.sentAt !== 'string' || !Number.isFinite(Date.parse(receipt.sentAt))) throw new Error('STOP_RECEIPT_OWNER');
  return receipt;
}
/** Two phases: exact live identity before one signal, then bounded same-birth observation only. */
export async function stopOwnedProcess(evidence, { runId, live = liveEvidence, birth = inspectBirthEvidence,
  signal = (pid, name) => process.kill(pid, name), persist = () => {}, now = () => performance.now(), wait = delay,
  timeoutMs = 9000, pollMs = 80 } = {}) {
  if (!idPattern.test(runId) || !['python', 'api', 'data-worker', 'data-dispatcher', 'ai-worker', 'ai-dispatcher', 'caddy'].includes(evidence.component)
    || !Number.isSafeInteger(evidence.pid) || evidence.pid <= 1 || !/^[0-9]+$/.test(evidence.startTicks ?? '')) throw new Error('STOP_OWNER');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 9000 || !Number.isSafeInteger(pollMs) || pollMs < 1 || pollMs > 80) throw new Error('STOP_LIMITS');
  let receiptFailureCode;
  if (evidence.stopReceipt !== undefined) assertStopReceipt(evidence, runId);
  else {
    if (!live(evidence)) return; // No signal for a missing/dead original process.
    let outcome = 'sent';
    try { signal(evidence.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; outcome = 'already-gone'; }
    evidence.stopReceipt = { schemaVersion: 1, project, runId, component: evidence.component,
      pid: evidence.pid, startTicks: evidence.startTicks, signal: 'SIGTERM', outcome, sentAt: new Date().toISOString() };
    // A failed receipt write must not abandon a process we have already signalled.
    try { await persist(evidence); } catch (error) { receiptFailureCode = safeFailureClass(error); }
  }
  const deadline = now() + timeoutMs, maxPolls = Math.ceil(timeoutMs / pollMs) + 1;
  for (let attempt = 0; attempt <= maxPolls; attempt++) {
    if (!birth(evidence)) {
      if (receiptFailureCode) { const error = new Error('STOP_RECEIPT_SAVE_FAILED'); error.receiptFailureCode = receiptFailureCode; throw error; }
      return;
    }
    const remaining = deadline - now();
    if (remaining <= 0 || attempt === maxPolls) throw new Error('CHILD_STOP_TIMEOUT');
    await wait(Math.min(pollMs, remaining));
  }
}
export function safeFailureClass(error) {
  if (/^[A-Z_]{1,80}$/.test(error?.message ?? '')) return error.message;
  if (['ENOENT', 'ESRCH', 'EACCES', 'EPERM', 'EIO'].includes(error?.code)) return error.code;
  return 'STACK_FAILURE';
}
export function cleanupFailureReceipt(failure, cleanupError) {
  return { cleanupFailed: true, failureCode: safeFailureClass(failure), cleanupFailureCode: safeFailureClass(cleanupError) };
}
export function stackCleanupFailure(failure, cleanupError) {
  const receipt = cleanupFailureReceipt(failure, cleanupError), error = new Error('STACK_FAILURE_CLEANUP_FAILED');
  error.originalFailureCode = receipt.failureCode; error.cleanupFailureCode = receipt.cleanupFailureCode;
  if (failure?.stopEvidence) error.stopEvidence = failure.stopEvidence;
  return error;
}
function restartStageError(failure, stage) {
  const error = new Error(safeFailureClass(failure)); error.restartStage = stage;
  for (const key of ['originalFailureCode', 'cleanupFailureCode']) if (failure?.[key] !== undefined) error[key] = safeFailureClass({ message: failure[key] });
  if (failure?.stopEvidence) error.stopEvidence = failure.stopEvidence;
  return error;
}
async function portFree(port) {
  await new Promise((done, reject) => { const s = createServer(); s.once('error', () => reject(new Error('PORT_UNAVAILABLE'))); s.listen(port, '127.0.0.1', () => s.close(done)); });
}
function acquire(record) {
  if (existsSync(lockPath)) throw new Error('TEST_RUN_LOCKED');
  writePrivate(lockPath, { project, runId: record.runId }, true);
}
function release(record) {
  const lock = readPrivate(lockPath);
  if (lock.project !== project || lock.runId !== record.runId) throw new Error('LOCK_OWNER');
  unlinkSync(lockPath); // Only this run's exact ephemeral lock, not a data/archive directory.
}
async function launch(record, component, binary, argv, cwd, env = {}) {
  const logPath = safePath(resolve(local, 'runs', record.runId, `${component}.log`));
  if (existsSync(logPath)) privateFile(logPath); const fd = openSync(logPath, 'a', 0o600);
  const child = spawn(binary, argv, { cwd, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1', ...env }, detached: true, stdio: ['ignore', fd, fd] });
  let evidence, observedExit, receiptFailure = false;
  const exitReceipt = Promise.withResolvers();
  child.once('exit', (code, signal) => {
    observedExit = { exitCode: code, exitSignal: signal, exitedAt: new Date().toISOString() };
    // Early exit is included in the initial evidence save before registration below.
    if (!evidence) { exitReceipt.resolve({ saved: true }); return; }
    Object.assign(evidence, observedExit);
    try {
      const latest = loadRun(record.runId);
      const match = [...latest.processes, ...(latest.processHistory ?? [])].find(p => p.pid === evidence.pid && p.startTicks === evidence.startTicks && p.component === component);
      if (!match) throw new Error('EXIT_RECEIPT_OWNER');
      Object.assign(match, observedExit); saveRun(latest);
    } catch { receiptFailure = true; }
    exitReceipt.resolve({ saved: !receiptFailure, failureCode: receiptFailure ? 'EXIT_RECEIPT_FAILED' : undefined });
  });
  try { await new Promise((done, reject) => { child.once('spawn', done); child.once('error', () => reject(new Error('CHILD_START'))); }); }
  finally { closeSync(fd); }
  child.unref();
  if (!existsSync(`/proc/${child.pid}/stat`)) {
    await delay(80); record.failedChildren ??= []; record.failedChildren.push({ component, pid: child.pid, binary, argv, cwd, ...observedExit }); saveRun(record); throw new Error('CHILD_EXIT');
  }
  const tail = readFileSync(`/proc/${child.pid}/stat`, 'utf8').slice(readFileSync(`/proc/${child.pid}/stat`, 'utf8').lastIndexOf(')') + 2).split(' ');
  evidence = { component, pid: child.pid, startTicks: tail[19], binary, argv, cwd, stopped: false, ...observedExit };
  record.processes.push(evidence);
  try { saveRun(record); } catch {
    try { await stopOwnedProcess(evidence, { runId: record.runId }); } catch (cleanupError) {
      const error = new Error('CHILD_UNRECORDED_STOP_FAILED'); error.cleanupFailureCode = safeFailureClass(cleanupError);
      // Exact in-memory evidence only: no scan, new authority or dependence on a missing run file.
      error.stopEvidence = { component, pid: evidence.pid, startTicks: evidence.startTicks, stopReceipt: evidence.stopReceipt }; throw error;
    }
    throw new Error('CHILD_RECORD_FAILED');
  }
  ownedChildExits.register(child, evidence, record.runId, exitReceipt.promise);
  await delay(40);
  if (receiptFailure) throw new Error('EXIT_RECEIPT_FAILED');
  if (!liveEvidence(evidence)) throw new Error('CHILD_EXIT');
}
async function freezeAfterFailure(runId, failure) {
  try { await freezeStack(runId); } catch (cleanupError) {
    const error = stackCleanupFailure(failure, cleanupError);
    try { const latest = loadRun(runId); Object.assign(latest, cleanupFailureReceipt(failure, cleanupError)); saveRun(latest); }
    catch (receiptError) { error.failureReceiptCode = safeFailureClass(receiptError); }
    throw error;
  }
  throw failure;
}
async function waitHealth(record) {
  const port = record.mode === 'reference' ? 3001 : 3000, until = Date.now() + 15000;
  while (Date.now() < until) {
    if (record.processes.some(p => !liveEvidence(p))) throw new Error('STACK_CHILD_EXIT');
    try {
      const [api, py, staticPage] = await Promise.all([
        fetch(`http://127.0.0.1:${port}/api/health/ready`, { signal: AbortSignal.timeout(600) }),
        fetch('http://127.0.0.1:18002/health', { signal: AbortSignal.timeout(600) }),
        fetch(`http://127.0.0.1:4173/ai${record.mode === 'reference' ? '-reference' : ''}.html`, { signal: AbortSignal.timeout(600) }),
      ]);
      const health = await py.json();
      if (api.ok && staticPage.ok && health.target === 'test' && health.implementation === record.mode && health.model === 'fake-v1' && health.realEnabled === false) return;
    } catch { /* bounded startup, never treat health as a business smoke */ }
    await delay(100);
  }
  throw new Error('READY_TIMEOUT');
}
function serviceEvidence(kind) {
  const path = kind === 'postgres' ? resolve(root, '.local/backend/clusters/test/data/postmaster.pid') : resolve(root, `.local/data/instances/test-${kind}/redis.pid`);
  if (!existsSync(path)) return null;
  const pid = Number(readFileSync(path, 'utf8').split('\n')[0]);
  if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error('SERVICE_PID');
  if (!existsSync(`/proc/${pid}/stat`)) return null;
  const text = readFileSync(`/proc/${pid}/stat`, 'utf8'), tail = text.slice(text.lastIndexOf(')') + 2).split(' ');
  if (tail[0] === 'Z') return null;
  const expected = kind === 'postgres' ? resolve(root, '.local/backend/postgresql-18.6/bin/postgres') : resolve(root, '.local/data/redis-7.2.14/bin/redis-server');
  if (realpathSync(`/proc/${pid}/exe`) !== expected || lstatSync(`/proc/${pid}`).uid !== process.getuid()) throw new Error('SERVICE_PID_IDENTITY');
  return { kind, pid, startTicks: tail[19], executable: expected };
}
export function recordOwnService(record, kind, expectedPid) {
  if (!['postgres', 'cache', 'queue'].includes(kind)) throw new Error('SERVICE_KIND');
  const evidence = serviceEvidence(kind);
  if (!evidence || evidence.pid !== expectedPid) throw new Error('SERVICE_PID_CHANGED');
  record.serviceEvidence ??= {}; record.serviceEvidence[kind] = evidence;
  if (!record.ownedServices.includes(kind)) record.ownedServices.push(kind); saveRun(record);
}
async function startService(record, kind, script, args) {
  const status = JSON.parse(command(process.execPath, [script, 'status', ...args], { quiet: true }));
  if (!status.running) {
    record.pendingServiceStart = kind; saveRun(record);
    try { command(process.execPath, [script, 'start', ...args]); }
    finally {
      const evidence = serviceEvidence(kind);
      if (evidence) recordOwnService(record, kind, evidence.pid);
      record.pendingServiceStart = null; saveRun(record);
    }
  }
}
async function services(record) {
  await startService(record, 'postgres', resolve(root, 'environments/backend/native-control.mjs'), ['test']);
  for (const kind of ['cache', 'queue']) {
    await startService(record, kind, resolve(root, 'environments/data/native-redis-control.mjs'), ['test', kind]);
    command(process.execPath, [resolve(root, 'environments/data/native-redis-control.mjs'), 'check', 'test', kind], { quiet: true });
  }
}
export async function startStack({ releaseId, mode = 'learner', runId = `run-${randomUUID()}`, fixture = null } = {}) {
  prepare(); if (!idPattern.test(runId) || !idPattern.test(releaseId) || !['learner', 'reference'].includes(mode)) throw new Error('START_PROFILE');
  const directory = safePath(resolve(local, 'releases', releaseId)), manifest = verifyManifest(directory, { materialized: true, allowUnmaterialized: true });
  if (manifest.target !== 'test' || manifest.mode !== mode) throw new Error('RELEASE_PROFILE');
  if (!existsSync(caddy) || command(caddy, ['version'], { quiet: true }).split(' ')[0] !== 'v2.11.7') throw new Error('CADDY_VERSION');
  const caddyReceipt = readPrivate(resolve(local, 'tools/caddy-installation.json'));
  if (caddyReceipt.version !== '2.11.7' || caddyReceipt.binaryHash !== digest(readFileSync(caddy))) throw new Error('CADDY_BINARY_DRIFT');
  const record = { schemaVersion: 1, project, runId, releaseId, target: 'test', mode, implementation: mode, frozen: false, createdAt: new Date().toISOString(), processes: [], ownedServices: [], queues: { ai: `test-ai-${randomUUID()}`, data: `test-ops-${randomUUID()}` }, fixture: null, sessionIds: [] };
  acquire(record);
  const runDirectory = safePath(resolve(local, 'runs', runId));
  if (existsSync(runDirectory)) { release(record); throw new Error('RUN_EXISTS'); }
  mkdirSync(runDirectory, { mode: 0o700 }); saveRun(record);
  try {
    await Promise.all([4173, 18002, mode === 'reference' ? 3001 : 3000].map(portFree));
    materialize(releaseId); await services(record);
    if (mode !== 'reference') throw new Error('LEARNER_FIXTURE_TODO'); // Fail visibly; never silently run a reference product.
    const data = fixture ?? await createFixture(runId, releaseId, mode); record.fixture = data.fixture; saveRun(record);
    writePrivate(resolve(runDirectory, 'browser-public.json'), { ...data.descriptor, runId, releaseId });
    const common = { RESEARCHDESK_WORKSPACE_ROOT: root, RESEARCHDESK_RELEASE_ID: releaseId,
      DATA_TEST_SCOPE_OWNER: record.fixture.owner, DATA_TEST_QUEUE_NAME: record.queues.data, AI_TEST_SCOPE_OWNER: record.fixture.owner, AI_TEST_QUEUE_NAME: record.queues.ai };
    const b = resolve(directory, 'projects/researchdesk/backend'), a = resolve(directory, 'projects/researchdesk/ai-service');
    await launch(record, 'python', aiPython, ['-m', 'researchdesk_ai.cli', '--target', 'test', '--implementation', mode, '--port', '18002'], a, { ...common, PYTHONPATH: resolve(a, 'src'), PYTHONUNBUFFERED: '1' });
    const flags = [...(mode === 'reference' ? ['--reference'] : []), '--test-env'];
    for (const [component, path, extra] of [['api', 'server.js', ['--ai']], ['data-worker', 'data/worker.js', []], ['data-dispatcher', 'data/dispatcher.js', []], ['ai-worker', 'ai/worker.js', []], ['ai-dispatcher', 'ai/dispatcher.js', []]])
      await launch(record, component, process.execPath, [resolve(b, 'dist/src', path), ...flags, ...extra], b, { ...common, APP_ORIGIN: 'http://127.0.0.1:4173' });
    await launch(record, 'caddy', caddy, ['run', '--config', resolve(directory, `environments/ops/Caddyfile.${mode}`), '--adapter', 'caddyfile'], runDirectory, { OPS_FRONTEND_ROOT: resolve(directory, 'projects/researchdesk/frontend/dist') });
    await waitHealth(record); record.ready = true; saveRun(record);
    console.info(JSON.stringify({ runId, releaseId, mode, target: 'test', origin: 'http://127.0.0.1:4173', readyLayers: ['process', 'pg-migrations', 'redis-identity', 'python-fake', 'proxy-static'], businessSmoke: 'not-run' }));
    return record;
  } catch (e) { await freezeAfterFailure(record.runId, e); }
}
/** Injectable loop; production freeze below retains real /proc and private run IO. */
export async function freezeOwnedProcesses(record, { stop = stopOwnedProcess, load = loadRun, save = saveRun, awaitExit = (evidence, options) => ownedChildExits.wait(evidence, options) } = {}) {
  const runId = record.runId;
  for (const evidence of [...record.processes].reverse()) {
    const stoppingAt = performance.now();
    if (!evidence.stopped) await stop(evidence, { runId, persist: () => save(record) });
    await awaitExit(evidence, { runId, timeoutMs: Math.max(1, 9000 - Math.ceil(performance.now() - stoppingAt)) });
    // Re-read after save completion, including other children that exited during this stop.
    const latest = load(runId); if (latest.runId !== runId) throw new Error('EXIT_RECEIPT_OWNER');
    for (const item of [...record.processes, ...(record.processHistory ?? [])]) {
      const exit = [...latest.processes, ...(latest.processHistory ?? [])].find(p => p.pid === item.pid && p.startTicks === item.startTicks && p.component === item.component);
      for (const key of ['exitCode', 'exitSignal', 'exitedAt']) if (exit?.[key] !== undefined) item[key] = exit[key];
    }
    evidence.stopped = true; save(record);
  }
  record.frozen = true; record.ready = false; save(record); return record;
}
export async function freezeStack(runId) {
  return freezeOwnedProcesses(loadRun(runId));
}
export async function cleanupStack(runId, { keepServices = false } = {}) {
  const record = await freezeStack(runId);
  if (record.fixture && !record.cleaned) {
    await assertFixtureDatabase(); // Validate physical test DB/migrations before any queue/data deletion.
    const sessionReceipt = resolve(local, 'runs', record.runId, 'browser-sessions.json');
    if (existsSync(sessionReceipt)) {
      privateFile(sessionReceipt); const receipt = readPrivate(sessionReceipt);
      if (Object.keys(receipt).sort().join() !== 'runId,sessionIds' || receipt.runId !== runId || !Array.isArray(receipt.sessionIds) || receipt.sessionIds.length > 500 || receipt.sessionIds.some(s => !/^[a-zA-Z0-9_-]{16,128}$/.test(s))) throw new Error('BROWSER_SESSION_RECEIPT');
      record.sessionIds = [...new Set([...record.sessionIds, ...receipt.sessionIds])]; saveRun(record);
    }
    const { moduleAt } = await import('./lib.mjs');
    const { loadDataEnvironment } = await moduleAt('data/infrastructure/runtime.js'), env = await loadDataEnvironment('test');
    for (const [path, factory, name] of [['ai/infrastructure/queue.js', 'createAiProducer', record.queues.ai], ['data/infrastructure/queue.js', 'createProducer', record.queues.data]]) {
      const producer = await (await moduleAt(path))[factory](env.queueUrl, 'test', record.mode, name);
      try { await producer.queue.obliterate({ force: true }); } finally { await producer.close(); }
    }
    const result = await cleanupFixture(record); record.cleaned = true; record.cleanup = result; saveRun(record);
  }
  if (!keepServices) for (const kind of [...record.ownedServices].reverse()) {
    const current = serviceEvidence(kind), expected = record.serviceEvidence?.[kind];
    if (current && (!expected || current.pid !== expected.pid || current.startTicks !== expected.startTicks || current.executable !== expected.executable)) throw new Error('SERVICE_OWNERSHIP_CHANGED');
    const path = kind === 'postgres' ? 'environments/backend/native-control.mjs' : 'environments/data/native-redis-control.mjs';
    command(process.execPath, [resolve(root, path), 'stop', 'test', ...(kind === 'postgres' ? [] : [kind])]);
  }
  if (existsSync(lockPath) && readPrivate(lockPath).runId === runId) release(record);
  console.info(JSON.stringify({ runId, frozen: true, cleaned: record.cleaned ?? false, existingServicesPreserved: true }));
  return record;
}
export function activeRun() {
  prepare(); if (!existsSync(lockPath)) throw new Error('NO_ACTIVE_RUN');
  return loadRun(readPrivate(lockPath).runId);
}
export async function restartStack(runId, releaseId) {
  let record = loadRun(runId);
  const lock = readPrivate(lockPath);
  if (lock.runId !== runId || record.mode !== 'reference' || !record.fixture || record.cleaned) throw new Error('RESTART_OWNER');
  const directory = resolve(local, 'releases', releaseId); let manifest;
  try { manifest = materialize(releaseId); } catch (error) { throw restartStageError(error, 'candidate-materialization'); }
  if (manifest.target !== 'test' || manifest.mode !== record.mode) throw new Error('RESTART_PROFILE');
  try { await freezeStack(runId); } catch (error) { throw restartStageError(error, 'baseline-freeze'); }
  record = loadRun(runId);
  record.processHistory ??= []; record.processHistory.push(...record.processes); record.processes = [];
  record.releaseId = releaseId; record.frozen = false; record.ready = false; saveRun(record);
  const descriptorPath = resolve(local, 'runs', runId, 'browser-public.json'), descriptor = readPrivate(descriptorPath);
  descriptor.releaseId = releaseId; writePrivate(descriptorPath, descriptor);
  const common = { RESEARCHDESK_WORKSPACE_ROOT: root, RESEARCHDESK_RELEASE_ID: releaseId, DATA_TEST_SCOPE_OWNER: record.fixture.owner, DATA_TEST_QUEUE_NAME: record.queues.data, AI_TEST_SCOPE_OWNER: record.fixture.owner, AI_TEST_QUEUE_NAME: record.queues.ai };
  const b = resolve(directory, 'projects/researchdesk/backend'), a = resolve(directory, 'projects/researchdesk/ai-service'), flags = ['--reference', '--test-env'];
  try {
    await Promise.all([4173, 18002, 3001].map(portFree));
    await launch(record, 'python', aiPython, ['-m', 'researchdesk_ai.cli', '--target', 'test', '--implementation', 'reference', '--port', '18002'], a, { ...common, PYTHONPATH: resolve(a, 'src'), PYTHONUNBUFFERED: '1' });
    for (const [component, path, extra] of [['api', 'server.js', ['--ai']], ['data-worker', 'data/worker.js', []], ['data-dispatcher', 'data/dispatcher.js', []], ['ai-worker', 'ai/worker.js', []], ['ai-dispatcher', 'ai/dispatcher.js', []]]) await launch(record, component, process.execPath, [resolve(b, 'dist/src', path), ...flags, ...extra], b, { ...common, APP_ORIGIN: 'http://127.0.0.1:4173' });
    await launch(record, 'caddy', caddy, ['run', '--config', resolve(directory, 'environments/ops/Caddyfile.reference'), '--adapter', 'caddyfile'], resolve(local, 'runs', runId), { OPS_FRONTEND_ROOT: resolve(directory, 'projects/researchdesk/frontend/dist') });
    await waitHealth(record); record.ready = true; saveRun(record); return record;
  } catch (e) {
    try { await freezeAfterFailure(runId, e); } catch (failure) { throw restartStageError(failure, 'candidate-start'); }
  }
}
if (entry(import.meta.url)) try {
  const [action, ...argv] = process.argv.slice(2), args = argumentsOf(argv, ['reference', 'release-id', 'run-id', 'keep-services']);
  if (action === 'start') await startStack({ releaseId: args['release-id'], runId: args['run-id'], mode: args.reference ? 'reference' : 'learner' });
  else if (action === 'status') { const r = args['run-id'] ? loadRun(args['run-id']) : activeRun(); console.info(JSON.stringify({ runId: r.runId, releaseId: r.releaseId, mode: r.mode, frozen: r.frozen, processes: r.processes.map(p => ({ component: p.component, running: liveEvidence(p) })) })); }
  else if (action === 'freeze') console.info(JSON.stringify({ runId: (await freezeStack(args['run-id'])).runId, frozen: true }));
  else if (action === 'stop') await cleanupStack(args['run-id'], { keepServices: Boolean(args['keep-services']) });
  else throw new Error('ACTION');
} catch (e) { failClosed(e); }
