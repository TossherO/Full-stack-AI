import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPidEvidence, inspectBirthEvidence, stopOwnedProcess, safeFailureClass, cleanupFailureReceipt, stackCleanupFailure, freezeOwnedProcesses, createOwnedChildExitTracker } from './native-ops-control.mjs';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setImmediate as immediate } from 'node:timers/promises';

const record = { component: 'api', pid: 4242, startTicks: '900', binary: '/synthetic/node', argv: ['/synthetic/artifact/server.js', '--test-env'], cwd: '/synthetic/artifact' };
const errno = code => Object.assign(new Error('private error detail deliberately omitted'), { code });
function observer({ states = [{ state: 'R', startTicks: '900' }], argv = [record.binary, ...record.argv], cwd = record.cwd, probeError } = {}) {
  let index = 0;
  return {
    probe() { if (probeError) throw probeError; },
    stat() { const value = states[Math.min(index++, states.length - 1)]; if (value instanceof Error) throw value; return value; },
    argv() { if (argv instanceof Error) throw argv; return argv; },
    cwd() { if (cwd instanceof Error) throw cwd; return cwd; },
  };
}

test('exact live PID identity succeeds and no mock sends a signal', () => {
  assert.equal(inspectPidEvidence(record, observer()), true);
  for (const pid of [1, 0, -1, NaN, '4242']) assert.throws(() => inspectPidEvidence({ ...record, pid }, observer()), /PID/);
});
test('cmdline cleared during exit is false only after same PID start becomes zombie/dead', () => {
  for (const state of ['Z', 'X']) assert.equal(inspectPidEvidence(record, observer({ argv: [], states: [{ state: 'R', startTicks: '900' }, { state, startTicks: '900' }] })), false);
});
test('cmdline cleared and proc reaped returns false, including between observation reads', () => {
  for (const code of ['ENOENT', 'ESRCH']) assert.equal(inspectPidEvidence(record, observer({ argv: [], states: [{ state: 'R', startTicks: '900' }, errno(code)] })), false);
  assert.equal(inspectPidEvidence(record, observer({ argv: errno('ENOENT') })), false);
  assert.equal(inspectPidEvidence(record, observer({ cwd: errno('ENOENT') })), false);
});
test('empty cmdline on a still-live PID is never treated as owned or exited', () => {
  assert.throws(() => inspectPidEvidence(record, observer({ argv: [] })), /PID_OWNERSHIP/);
});
test('PID reuse/startTicks mismatch always rejects, including a zombie or exit-race recheck', () => {
  for (const state of ['R', 'Z', 'X']) assert.throws(() => inspectPidEvidence(record, observer({ states: [{ state, startTicks: '901' }] })), /PID_OWNERSHIP/);
  assert.throws(() => inspectPidEvidence(record, observer({ argv: [], states: [{ state: 'R', startTicks: '900' }, { state: 'Z', startTicks: '901' }] })), /PID_OWNERSHIP/);
});
test('nonempty wrong argv is always rejected, even if a following stat would be zombie', () => {
  assert.throws(() => inspectPidEvidence(record, observer({ argv: ['/synthetic/unrelated-process'], states: [{ state: 'R', startTicks: '900' }, { state: 'Z', startTicks: '900' }] })), /PID_OWNERSHIP/);
});
test('wrong cwd is always rejected, even if a following stat would be zombie', () => {
  assert.throws(() => inspectPidEvidence(record, observer({ cwd: '/synthetic/unrelated', states: [{ state: 'R', startTicks: '900' }, { state: 'Z', startTicks: '900' }] })), /PID_OWNERSHIP/);
});
test('only absent PID is a successful probe-negative; permission and I/O errors stay failures', () => {
  assert.equal(inspectPidEvidence(record, observer({ probeError: errno('ESRCH') })), false);
  for (const code of ['EPERM', 'EACCES']) assert.throws(() => inspectPidEvidence(record, observer({ probeError: errno(code) })), /PID_PERMISSION/);
  assert.throws(() => inspectPidEvidence(record, observer({ argv: errno('EIO') })), error => error.code === 'EIO');
});
test('normal observed owned zombie/dead is not live', () => {
  for (const state of ['Z', 'X']) assert.equal(inspectPidEvidence(record, observer({ states: [{ state, startTicks: '900' }] })), false);
});
test('cleanup classification preserves only bounded safe failure labels, never raw private details', () => {
  assert.equal(safeFailureClass(new Error('STACK_CHILD_EXIT')), 'STACK_CHILD_EXIT');
  assert.equal(safeFailureClass(new Error('PID_OWNERSHIP')), 'PID_OWNERSHIP');
  assert.equal(safeFailureClass(errno('ESRCH')), 'ESRCH');
  for (const error of [new Error('postgresql://private:secret@127.0.0.1/test'), new Error('A'.repeat(81)), { code: 'PRIVATE_UNKNOWN', message: 'path/credential details' }, null]) assert.equal(safeFailureClass(error), 'STACK_FAILURE');
});
test('failed freeze receipt preserves original startup failure separately from cleanup cause', () => {
  assert.deepEqual(cleanupFailureReceipt(new Error('CHILD_EXIT'), new Error('PID_OWNERSHIP')),
    { cleanupFailed: true, failureCode: 'CHILD_EXIT', cleanupFailureCode: 'PID_OWNERSHIP' });
  const privateError = new Error('postgresql://private:secret@127.0.0.1/test');
  assert.deepEqual(cleanupFailureReceipt(privateError, errno('ESRCH')),
    { cleanupFailed: true, failureCode: 'STACK_FAILURE', cleanupFailureCode: 'ESRCH' });
});
test('missing-run cleanup error retains exact in-memory child evidence and safe original classes without reading a run', () => {
  const stopEvidence = { component: 'api', pid: 4242, startTicks: '900' };
  const failure = Object.assign(new Error('CHILD_UNRECORDED_STOP_FAILED'), { stopEvidence });
  const error = stackCleanupFailure(failure, errno('ENOENT'));
  assert.equal(error.message, 'STACK_FAILURE_CLEANUP_FAILED'); assert.equal(error.originalFailureCode, failure.message);
  assert.equal(error.cleanupFailureCode, 'ENOENT'); assert.equal(error.stopEvidence, stopEvidence);
});

function stopContext(states, extra = {}) {
  let clock = 0, signalSent = false, index = 0;
  const signals = [], receipts = [], reads = { argv: 0, cwd: 0 };
  const proc = {
    probe() {},
    stat() { const value = states[Math.min(index++, states.length - 1)]; if (value instanceof Error) throw value; return value; },
    argv() { reads.argv++; assert.equal(signalSent, false, 'No post-signal cmdline read.'); return [record.binary, ...record.argv]; },
    cwd() { reads.cwd++; assert.equal(signalSent, false, 'No post-signal cwd read.'); return record.cwd; },
  };
  return { signals, receipts, reads, options: {
    runId: 'run-pure-stop-123', live: evidence => inspectPidEvidence(evidence, proc), birth: evidence => inspectBirthEvidence(evidence, proc),
    signal(pid, name) { signals.push({ pid, name }); signalSent = true; },
    persist(evidence) { receipts.push(structuredClone(evidence.stopReceipt)); },
    now: () => clock, wait: async ms => { clock += ms; }, timeoutMs: 200, pollMs: 80, ...extra,
  } };
}
const running = { state: 'R', startTicks: '900' }, zombie = { state: 'Z', startTicks: '900' };

test('two-phase stop signals once after exact identity, then R/R/Z is stat-only and privately receipted', async () => {
  const evidence = structuredClone(record), context = stopContext([running, running, running, zombie]);
  await stopOwnedProcess(evidence, context.options);
  assert.deepEqual(context.signals, [{ pid: record.pid, name: 'SIGTERM' }]);
  assert.deepEqual(context.reads, { argv: 1, cwd: 1 }); assert.equal(context.receipts.length, 1);
  assert.equal(context.receipts[0].pid, record.pid); assert.equal(context.receipts[0].startTicks, record.startTicks);
  assert.equal(context.receipts[0].component, record.component); assert.equal(context.receipts[0].runId, context.options.runId);
  assert.equal(context.receipts[0].signal, 'SIGTERM'); assert.equal(context.receipts[0].outcome, 'sent');
});
test('a reaped post-signal birth succeeds, while reused PID is rejected without another signal', async () => {
  const absent = stopContext([running, errno('ENOENT')]); await stopOwnedProcess(structuredClone(record), absent.options);
  assert.equal(absent.signals.length, 1);
  const reused = stopContext([running, { state: 'R', startTicks: '901' }]);
  await assert.rejects(stopOwnedProcess(structuredClone(record), reused.options), /PID_OWNERSHIP/);
  assert.equal(reused.signals.length, 1); assert.deepEqual(reused.reads, { argv: 1, cwd: 1 });
});
test('timeout keeps exact receipt; a later cleanup only observes same birth and never resends', async () => {
  const evidence = structuredClone(record), context = stopContext([running]);
  await assert.rejects(stopOwnedProcess(evidence, context.options), /CHILD_STOP_TIMEOUT/); assert.equal(context.signals.length, 1);
  const resumed = stopContext([running, zombie], {
    live() { assert.fail('An exact stop receipt must not repeat pre-signal inspection.'); },
    signal() { assert.fail('A resumed stop must not resend any signal.'); },
  });
  await stopOwnedProcess(evidence, resumed.options); assert.deepEqual(resumed.reads, { argv: 0, cwd: 0 }); assert.equal(resumed.receipts.length, 0);
});
test('wrong pre-signal argv/cwd/startTicks or live-empty identity sends no signal', async () => {
  for (const variant of [{ argv: ['/synthetic/unknown'] }, { cwd: '/synthetic/unknown' }, { states: [{ state: 'R', startTicks: '901' }] }, { argv: [] }]) {
    let signals = 0;
    await assert.rejects(stopOwnedProcess(structuredClone(record), { runId: 'run-pure-stop-123',
      live: evidence => inspectPidEvidence(evidence, observer(variant)), signal() { signals++; } }), /PID_OWNERSHIP/);
    assert.equal(signals, 0);
  }
});
test('receipt corruption rejects before any observation or signal; reused birth remains refused on resume', async () => {
  const evidence = structuredClone(record), context = stopContext([running, zombie]); await stopOwnedProcess(evidence, context.options);
  for (const patch of [{ project: 'unknown' }, { runId: 'run-other-123' }, { pid: 4243 }, { startTicks: '901' }, { component: 'python' }, { signal: 'SIGKILL' }, { outcome: 'unknown' }, { sentAt: 'invalid' }]) {
    await assert.rejects(stopOwnedProcess({ ...evidence, stopReceipt: { ...evidence.stopReceipt, ...patch } }, { runId: context.options.runId,
      live() { assert.fail('No observation on a corrupt receipt.'); }, birth() { assert.fail('No observation on a corrupt receipt.'); }, signal() { assert.fail('No signal on a corrupt receipt.'); } }), /STOP_RECEIPT_OWNER/);
  }
  const reused = stopContext([{ state: 'Z', startTicks: '901' }], { live() { assert.fail(); }, signal() { assert.fail(); } });
  await assert.rejects(stopOwnedProcess(evidence, reused.options), /PID_OWNERSHIP/);
});
test('signal ESRCH confirms same birth gone; permission errors are not swallowed or receipted', async () => {
  const evidence = structuredClone(record), gone = stopContext([running, errno('ENOENT')], { signal() { throw errno('ESRCH'); } });
  await stopOwnedProcess(evidence, gone.options); assert.equal(evidence.stopReceipt.outcome, 'already-gone');
  for (const code of ['EPERM', 'EACCES']) {
    const denied = structuredClone(record), context = stopContext([running], { signal() { throw errno(code); } });
    await assert.rejects(stopOwnedProcess(denied, context.options), error => error.code === code); assert.equal(denied.stopReceipt, undefined);
  }
});
test('failed persistence still waits for already-signalled owned child; memory-only launch cleanup needs no run read', async () => {
  const evidence = structuredClone(record), failed = stopContext([running, running, zombie], { persist() { throw errno('EPERM'); } });
  await assert.rejects(stopOwnedProcess(evidence, failed.options), error => error.message === 'STOP_RECEIPT_SAVE_FAILED' && error.receiptFailureCode === 'EPERM');
  assert.equal(failed.signals.length, 1); assert.deepEqual(failed.reads, { argv: 1, cwd: 1 });
  const memoryOnly = stopContext([running, zombie]); delete memoryOnly.options.persist;
  await stopOwnedProcess(structuredClone(record), memoryOnly.options); assert.equal(memoryOnly.signals.length, 1); assert.equal(memoryOnly.receipts.length, 0);
});
test('stop cannot widen bounds or unknown component/pid/run scope, and sends no signal', async () => {
  let signals = 0;
  for (const patch of [{ timeoutMs: 9001 }, { timeoutMs: 0 }, { pollMs: 81 }, { pollMs: 0 }])
    await assert.rejects(stopOwnedProcess(structuredClone(record), { runId: 'run-pure-stop-123', signal() { signals++; }, ...patch }), /STOP_LIMITS/);
  for (const patch of [{ component: 'unknown' }, { pid: 1 }, { startTicks: 'invalid' }])
    await assert.rejects(stopOwnedProcess({ ...record, ...patch }, { runId: 'run-pure-stop-123', signal() { signals++; } }), /STOP_OWNER/);
  await assert.rejects(stopOwnedProcess(structuredClone(record), { runId: '../other', signal() { signals++; } }), /STOP_OWNER/);
  assert.equal(signals, 0);
});

test('actual owned child gone is not frozen until delayed exit receipt is saved; frozen bytes stay stable', async () => {
  const script = 'process.on("message",()=>{});process.send({ready:true});';
  const child = spawn(process.execPath, ['-e', script], { cwd: process.cwd(), stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  const ready = Promise.withResolvers(), observed = Promise.withResolvers(), stopped = Promise.withResolvers(), saved = Promise.withResolvers(), gate = Promise.withResolvers();
  const tracker = createOwnedChildExitTracker();
  child.once('message', () => ready.resolve()); child.once('error', ready.reject);
  let stored, evidence, frozen = false;
  child.once('exit', (exitCode, exitSignal) => {
    observed.resolve();
    void gate.promise.then(() => {
      Object.assign(stored.processes[0], { exitCode, exitSignal, exitedAt: new Date().toISOString() }); saved.resolve();
    }).catch(saved.reject);
  });
  let freezing;
  try {
    await ready.promise;
    const stat = readFileSync(`/proc/${child.pid}/stat`, 'utf8'), tail = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    evidence = { component: 'api', pid: child.pid, startTicks: tail[19], binary: process.execPath, argv: ['-e', script], cwd: process.cwd(), stopped: false };
    stored = { runId: 'run-delayed-exit-123', frozen: false, ready: true, processes: [structuredClone(evidence)] };
    tracker.register(child, evidence, stored.runId, saved.promise.then(() => ({ saved: true })));
    freezing = freezeOwnedProcesses(structuredClone(stored), {
      stop: async (value, options) => { await stopOwnedProcess(value, options); stopped.resolve(); },
      load: () => structuredClone(stored), save: value => { stored = structuredClone(value); }, awaitExit: (value, options) => tracker.wait(value, options),
    }).then(value => { frozen = true; return value; });
    await observed.promise; await stopped.promise; await immediate();
    assert.equal(frozen, false, 'same-birth /proc disappearance must not outrun the delayed owned exit callback');
    assert.equal(stored.frozen, false);
    assert.equal(tracker.pendingCount(), 1);
    gate.resolve(); const final = await freezing;
    assert.equal(final.processes[0].exitSignal, 'SIGTERM'); assert.equal(final.processes[0].exitCode, null);
    assert.equal(final.processes[0].stopped, true); assert.equal(final.frozen, true);
    assert.equal(tracker.pendingCount(), 0); assert.equal(tracker.failureCount(), 0);
    const frozenBytes = JSON.stringify(stored); await immediate(); assert.equal(JSON.stringify(stored), frozenBytes);
  } finally {
    gate.resolve(); if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await observed.promise; await saved.promise; await freezing;
    if (child.connected) child.disconnect();
  }
});

function frozenFixture(tracker, awaitExit = (value, options) => tracker.wait(value, options)) {
  let stored = { runId: 'run-exit-tracker-123', frozen: false, ready: true, processes: [structuredClone(record)] };
  return {
    read: () => structuredClone(stored),
    freeze: () => freezeOwnedProcesses(structuredClone(stored), {
      stop: (value, options) => stopOwnedProcess(value, { ...options, live: () => false }),
      load: () => structuredClone(stored), save: value => { stored = structuredClone(value); }, awaitExit,
    }),
  };
}
test('completed failed owned exit receipt is retained without a child and prevents freezing', async () => {
  const tracker = createOwnedChildExitTracker(), receipt = Promise.withResolvers(), fixture = frozenFixture(tracker);
  tracker.register({ pid: record.pid }, record, fixture.read().runId, receipt.promise);
  receipt.reject(errno('EACCES')); await immediate();
  assert.equal(tracker.pendingCount(), 0); assert.equal(tracker.failureCount(), 1);
  await assert.rejects(fixture.freeze(), error => error.message === 'EXIT_RECEIPT_FAILED' && error.receiptFailureCode === 'EACCES');
  assert.equal(fixture.read().frozen, false); assert.equal(fixture.read().processes[0].stopped, undefined);
});
test('owned exit receipt deadline is bounded and timeout cannot freeze or drop pending completion', async () => {
  const tracker = createOwnedChildExitTracker(), receipt = Promise.withResolvers();
  const fixture = frozenFixture(tracker, (value, options) => tracker.wait(value, { ...options, timeoutMs: 5 }));
  tracker.register({ pid: record.pid }, record, fixture.read().runId, receipt.promise);
  await assert.rejects(fixture.freeze(), /OWNED_CHILD_EXIT_TIMEOUT/);
  assert.equal(fixture.read().frozen, false); assert.equal(tracker.pendingCount(), 1);
  await assert.rejects(tracker.wait(record, { runId: fixture.read().runId, timeoutMs: 9001 }), /EXIT_RECEIPT_LIMITS/);
  receipt.resolve({ saved: true }); await immediate();
  assert.equal(tracker.pendingCount(), 0); assert.equal(tracker.failureCount(), 0);
});
test('owned exit receipt is keyed by run PID birth and rejects a conflicting component', async () => {
  const tracker = createOwnedChildExitTracker(), receipt = Promise.withResolvers(), runId = 'run-exit-identity-123';
  assert.throws(() => tracker.register({ pid: record.pid + 1 }, record, runId, receipt.promise), /EXIT_RECEIPT_OWNER/);
  tracker.register({ pid: record.pid }, record, runId, receipt.promise);
  await assert.rejects(tracker.wait({ ...record, component: 'python' }, { runId }), /EXIT_RECEIPT_OWNER/);
  assert.equal(await tracker.wait(record, { runId: 'run-other-identity-123' }), false);
  assert.equal(await tracker.wait({ ...record, startTicks: '901' }, { runId }), false);
  assert.equal(tracker.pendingCount(), 1);
  receipt.resolve({ saved: true }); await tracker.wait(record, { runId });
  assert.equal(tracker.pendingCount(), 0);
});
test('cross-process freeze uses normal stop proof without inventing an owned exit receipt', async () => {
  const tracker = createOwnedChildExitTracker(), fixture = frozenFixture(tracker);
  assert.equal(await tracker.wait(record, { runId: fixture.read().runId }), false);
  const frozen = await fixture.freeze();
  assert.equal(frozen.frozen, true); assert.equal(frozen.processes[0].stopped, true);
  for (const key of ['exitCode', 'exitSignal', 'exitedAt']) assert.equal(frozen.processes[0][key], undefined);
  assert.equal(tracker.pendingCount(), 0); assert.equal(tracker.failureCount(), 0);
});
