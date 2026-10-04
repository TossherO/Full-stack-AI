import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { limits, validateLimits, distribution, stopReason, assertMetricRun, parseMemory, parseProc, httpLogStatistics, comparison, diagnosticSignals } from './metrics.mjs';
import { requestBudget, parallelCount } from '../../scripts/ops-load.mjs';

test('fixed teaching workload limits cannot expand request/AI/time/memory/error budgets', () => {
  assert.equal(validateLimits().httpPerPhase, 24); assert.equal(limits.aiPerPhase * 2, 4);
  for (const invalid of [{ httpPerPhase: 61 }, { httpPerPhase: 0 }, { aiPerPhase: 9 }, { concurrency: [4] },
    { totalHttp: 201 }, { totalAi: 17 }, { totalMs: 300001 }, { phaseMs: 60001 }, { errorRatio: 0.3 },
    { minimumAvailableBytes: 1 }, { cleanupReserve: 0 }, { pollMs: 0 }, { taskMs: 36000 }, { unknown: true }]) assert.throws(() => validateLimits(invalid), /LOAD_LIMITS/);
  assert.equal(validateLimits({ httpPerPhase: 60, aiPerPhase: 8 }).aiPerPhase, 8);
});

test('nearest-rank p50/p95 include sample count, and empty data never looks fast', () => {
  assert.deepEqual(distribution([]), { count: 0, p50Ms: null, p95Ms: null, algorithm: 'nearest-rank' });
  assert.deepEqual(distribution([40, 10, 20, 30]), { count: 4, p50Ms: 20, p95Ms: 40, algorithm: 'nearest-rank' });
  assert.throws(() => distribution([NaN])); assert.throws(() => distribution([-1]));
});

test('stop threshold is strictly over20%; readiness, memory, global requests and wall duration fail closed', () => {
  const base = { requests: 10, errors: 2, availableBytes: 1024 ** 3, elapsedMs: 1 };
  assert.equal(stopReason(base), null); assert.equal(stopReason({ ...base, errors: 3 }), 'ERROR_RATIO');
  assert.equal(stopReason({ ...base, ready: false }), 'READY_LOST');
  assert.equal(stopReason({ ...base, availableBytes: 1024 ** 3 - 1 }), 'MEMORY_FLOOR');
  assert.equal(stopReason({ ...base, availableBytes: NaN }), 'MEMORY_FLOOR');
  assert.equal(stopReason({ ...base, requests: 194 }), 'HTTP_BUDGET');
  assert.equal(stopReason({ ...base, elapsedMs: 300000 }), 'TIME_BUDGET');
});

test('HTTP reservation is atomic, includes cleanup, caps each phase60 and total200 before issuing a request', () => {
  let time = 0; const budget = requestBudget(validateLimits(), () => time);
  for (let phase = 0; phase < 3; phase++) { budget.phase(); for (let n = 0; n < 60; n++) budget.reserve(); assert.throws(() => budget.reserve(true), /PHASE_BUDGET/); }
  budget.phase(); for (let n = 0; n < 14; n++) budget.reserve();
  assert.equal(budget.count, 194); assert.throws(() => budget.reserve(), /HTTP_BUDGET/);
  for (let n = 0; n < 6; n++) budget.reserve(true);
  assert.equal(budget.count, 200); assert.throws(() => budget.reserve(true), /HTTP_BUDGET/);
  const timed = requestBudget(validateLimits(), () => time); timed.phase(); time = 54000;
  assert.throws(() => timed.reserve(), /PHASE_BUDGET/); time = 294000;
  assert.throws(() => timed.reserve(true), /TIME_BUDGET/);
});

test('concurrent loops cannot exceed requested count or configured concurrency', async () => {
  let current = 0, peak = 0; const seen = [];
  await parallelCount(24, 2, async index => { current++; peak = Math.max(peak, current); seen.push(index); await Promise.resolve(); current--; });
  assert.equal(peak, 2); assert.equal(seen.length, 24); assert.equal(new Set(seen).size, 24);
  await assert.rejects(parallelCount(61, 2, () => {}), /LOAD_LIMITS/);
  await assert.rejects(parallelCount(1, 3, () => {}), /LOAD_LIMITS/);
});

test('only exact test reference manifest/fixture/document/random queue identity is accepted', () => {
  const owner = randomUUID(), document = { id: randomUUID(), version: 1, content: 'synthetic' };
  const processes = ['api', 'python', 'caddy', 'data-worker', 'data-dispatcher', 'ai-worker', 'ai-dispatcher'].map(component => ({ component, stopped: false }));
  const record = { target: 'test', mode: 'reference', frozen: false, ready: true, runId: 'run-testing-123', releaseId: 'release-testing-123', processes,
    fixture: { marker: 'synthetic-ops-v1', owner, owners: [owner], documents: [document.id] }, queues: { ai: `test-ai-${randomUUID()}`, data: `test-ops-${randomUUID()}` } };
  const descriptor = { target: 'test', mode: 'reference', runId: record.runId, releaseId: record.releaseId, baseURL: 'http://127.0.0.1:4173', documents: { alice: [document, document] } };
  assert.equal(assertMetricRun(record, descriptor), document);
  for (const patch of [{ target: 'dev' }, { mode: 'learner' }, { frozen: true }, { ready: false }, { processes: [] }, { queues: { ai: 'ai-tasks', data: 'text-statistics' } }]) assert.throws(() => assertMetricRun({ ...record, ...patch }, descriptor));
  for (const patch of [{ baseURL: 'https://example.org' }, { releaseId: 'different' }, { documents: { alice: [] } }]) assert.throws(() => assertMetricRun(record, { ...descriptor, ...patch }));
});

test('log parsing filters release and finite operation labels, never forwards secret/unbounded fields', () => {
  const good = { releaseId: 'release-test', requestId: randomUUID(), operation: 'ai-task', status: 202, elapsedMs: 12, question: 'do-not-publish', cookie: 'private-cookie' };
  const text = [JSON.stringify(good), JSON.stringify({ ...good, releaseId: 'different' }), JSON.stringify({ ...good, operation: '/api/secret-owner' }),
    JSON.stringify({ ...good, status: 503, elapsedMs: 5001, code: 'REQUEST_DEADLINE' }), 'startup banner', 'null'].join('\n');
  const result = httpLogStatistics(text, 'release-test');
  assert.equal(result.count, 2); assert.equal(result.ignored, 4);
  assert.equal(result.groups[0].operation, 'ai-task'); assert.equal(result.groups[1].outcome, 'timeout');
  assert.ok(!JSON.stringify(result).includes('do-not-publish')); assert.ok(!JSON.stringify(result).includes('private-cookie'));
});

test('Linux resource parsers expose memory/raw ticks only, not process argv or environment', () => {
  assert.equal(parseMemory('MemAvailable: 1048576 kB\n'), 1024 ** 3); assert.throws(() => parseMemory('missing'));
  const tail = Array(22).fill('0'); tail[0] = 'S'; tail[11] = '10'; tail[12] = '5';
  assert.deepEqual(parseProc(`123 (component name) ${tail.join(' ')}`, 'VmRSS: 1024 kB\nThreads: 3\n'), { rssBytes: 1024 ** 2, threads: 3, cpuTicks: 15 });
});

test('comparison refuses different/incomplete conditions and can report a slower diagnostic result', () => {
  const phases = [1, 2].map(concurrency => ({ concurrency, http: { success: distribution([10]) }, ai: { completeSuccess: distribution([100]) } }));
  const previous = { kind: 'ops-load-v1', reportId: 'load-before', runId: 'run-testing', releaseId: 'release-testing', conditionHash: 'same', phases, stopped: null };
  const current = { ...previous, phases: phases.map(p => ({ ...p, http: { success: distribution([20]) } })) };
  assert.equal(comparison(current, previous).phases[0].httpP95DeltaMs, 10);
  assert.equal(comparison(current, previous).claim, 'diagnostic-only-no-proven-improvement');
  for (const patch of [{ conditionHash: 'changed' }, { runId: 'changed' }, { stopped: 'TIME_BUDGET' }, { phases: [] }]) assert.throws(() => comparison(current, { ...previous, ...patch }), /COMPARISON_CONDITIONS/);
});

test('diagnosis is bounded, names uncertainty and permits a failed optimization hypothesis', () => {
  const normal = { after: { dependencies: { queryLatency: distribution([1]) } }, phases: [{ http: { success: distribution([10]) }, ai: { queuedUpperBound: distribution([100]) } }] };
  assert.equal(diagnosticSignals(normal)[0].hypothesis, 'no-demonstrated-bottleneck');
  const slow = { after: { dependencies: { queryLatency: distribution([300]) } }, phases: [{ http: { success: distribution([2000]) }, ai: { queuedUpperBound: distribution([2000]) } }] };
  assert.equal(diagnosticSignals(slow).length, 3);
  assert.match(JSON.stringify(diagnosticSignals(slow)), /upper bound/);
});
