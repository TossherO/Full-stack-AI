import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readFileSync, unlinkSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { local, readPrivate, writePrivate, argumentsOf, entry, failClosed, delay, digest, idPattern } from '../environments/ops/lib.mjs';
import { httpClient, aiInput } from '../environments/ops/http-client.mjs';
import { liveEvidence } from '../environments/ops/native-ops-control.mjs';
import { metricRun, resources, apiLog, openProbe } from '../environments/ops/metrics-runtime.mjs';
import { validateLimits, distribution, stopReason, parseMemory, comparison, diagnosticSignals } from '../environments/ops/metrics.mjs';

export async function parallelCount(count, concurrency, work) {
  if (!Number.isInteger(count) || count < 0 || count > 60 || ![1, 2].includes(concurrency)) throw new Error('LOAD_LIMITS');
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    for (;;) { const index = next++; if (index >= count) return; await work(index); }
  }));
}
export function requestBudget(policy, now = () => performance.now()) {
  const started = now(); let requests = 0, phaseRequests = 0, phaseStart = null;
  return {
    get count() { return requests; }, get phaseCount() { return phaseRequests; }, get elapsedMs() { return now() - started; },
    phase() { phaseRequests = 0; phaseStart = now(); },
    reserve(cleanup = false) {
      // http-client's fixed six-second abort must finish before the hard deadline.
      if (now() - started + 6500 >= policy.totalMs) throw new Error('TIME_BUDGET');
      if (phaseStart !== null && (phaseRequests >= 60 || (!cleanup && now() - phaseStart + 6500 >= policy.phaseMs))) throw new Error('PHASE_BUDGET');
      if (requests >= policy.totalHttp - (cleanup ? 0 : policy.cleanupReserve)) throw new Error('HTTP_BUDGET');
      requests++; if (phaseStart !== null) phaseRequests++; return requests;
    },
  };
}
export async function load(runId, { compare, policy: inputPolicy = {} } = {}) {
  const policy = validateLimits(inputPolicy), { record, document, manifest } = metricRun(runId);
  if (compare !== undefined && (!idPattern.test(compare) || !compare.startsWith('load-'))) throw new Error('COMPARISON_REPORT');
  const directory = resolve(local, 'runs', runId), nonce = randomUUID(), lockPath = resolve(directory, 'load-in-progress.json');
  writePrivate(lockPath, { runId, pid: process.pid, nonce }, true);
  let probe;
  const started = performance.now(), startedAt = new Date().toISOString(), counter = requestBudget(policy), reportId = `load-${randomUUID()}`;
  const phases = [], active = new Set(), tasks = [], cleanup = [], samples = [];
  const httpOutcomes = { success: 0, clientError: 0, serverError: 0, timeout: 0, transportError: 0 };
  let stopped = null, httpErrors = 0, aiErrors = 0, aiFinished = 0, aiStarted = 0;
  let nextHealthAt = started + 5000, healthInFlight;
  const halt = reason => { stopped ??= reason; };
  let client;
  const request = async (path, method = 'GET', body, key, cleanupRequest = false) => {
    if (!cleanupRequest && stopped) throw new Error('LOAD_STOPPED');
    if (record.processes.some(p => !liveEvidence(p))) { halt('READY_LOST'); throw new Error('READY_LOST'); }
    if (!cleanupRequest) {
      const reason = stopReason({ requests: counter.count, errors: httpErrors,
        availableBytes: parseMemory(readFileSync('/proc/meminfo', 'utf8')), elapsedMs: counter.elapsedMs, policy });
      if (reason) { halt(reason); throw new Error(reason); }
    }
    try { counter.reserve(cleanupRequest); } catch (error) { if (error.message !== 'PHASE_BUDGET') halt(error.message); throw error; }
    const began = performance.now();
    try {
      const response = await client.request(path, method, body, key);
      httpOutcomes[response.status < 400 ? 'success' : response.status < 500 ? 'clientError' : 'serverError']++;
      if (response.status >= 400 && !cleanupRequest) httpErrors++;
      return { ...response, elapsedMs: performance.now() - began };
    } catch (error) { httpOutcomes[['TimeoutError', 'AbortError'].includes(error.name) ? 'timeout' : 'transportError']++; if (!cleanupRequest) httpErrors++; throw error; }
  };
  const ready = async () => {
    let good = false;
    try { good = (await request('/api/health/ready')).status === 200; } catch (error) { if (error.message === 'PHASE_BUDGET') halt('PHASE_BUDGET'); }
    if (!good) { halt('READY_LOST'); throw new Error('READY_LOST'); }
    nextHealthAt = performance.now() + 5000;
  };
  const healthIfDue = async () => {
    if (performance.now() < nextHealthAt) return;
    healthInFlight ??= ready().finally(() => { healthInFlight = undefined; });
    await healthInFlight;
  };
  const cancelOwn = async id => {
    if (!active.has(id)) return;
    try {
      const response = await request(`/api/ai/v1/tasks/${id}/cancel`, 'POST', {}, undefined, true);
      const until = Math.min(performance.now() + 5000, started + policy.totalMs - 3000);
      let status = 'unconfirmed';
      while (performance.now() < until) {
        const task = await probe.task(id); status = task.status;
        if (['succeeded', 'failed', 'cancelled'].includes(status)) { active.delete(id); break; }
        await delay(policy.pollMs);
      }
      cleanup.push({ taskId: id, cancelHttpStatus: response.status, terminalStatus: status });
    } catch { cleanup.push({ taskId: id, terminalStatus: 'unconfirmed' }); }
  };
  let report;
  try {
    client = httpClient(record);
    probe = await openProbe(record);
    const before = { resources: resources(record), dependencies: await probe.snapshot() };
    // Reserve the original per-task three-call maximum, never increase owner80/task3.
    if (before.dependencies.calls.total + policy.aiPerPhase * 2 * 3 > 80) halt('AI_CALL_BUDGET');
    if (!stopped) {
      await ready();
      if ((await request('/api/auth/csrf')).status !== 200) throw new Error('LOGIN_FAILED');
      const { descriptor } = metricRun(runId);
      if ((await request('/api/auth/login', 'POST', descriptor.accounts.alice)).status !== 200) throw new Error('LOGIN_FAILED');
    }
    for (const concurrency of policy.concurrency) {
      if (stopped) break;
      counter.phase(); const phaseStarted = performance.now(), success = [], failures = [], accepted = [], queueWait = [], completed = [];
      const outcomes = { succeeded: 0, failed: 0, timeout: 0, cancelled: 0, rejected: 0 };
      const phase = { concurrency, requested: { http: policy.httpPerPhase, ai: policy.aiPerPhase }, http: {}, ai: {} }; phases.push(phase);
      await ready(); samples.push(resources(record));
      await parallelCount(policy.httpPerPhase, concurrency, async index => {
        if (stopped) return;
        if (index % 8 === 0) { try { await ready(); } catch { return; } }
        const httpStarted = performance.now(), beforeRequests = counter.count;
        try {
          const response = await request('/api/data/v1/documents');
          if (response.status === 200) success.push(response.elapsedMs);
          else { failures.push(response.elapsedMs); if (response.status === 503) halt('READY_LOST'); }
        } catch (error) {
          if (!['LOAD_STOPPED', 'PHASE_BUDGET'].includes(error.message)) { if (counter.count > beforeRequests) failures.push(performance.now() - httpStarted); halt(error.message === 'TIME_BUDGET' ? 'TIME_BUDGET' : 'HTTP_FAILURE'); }
        }
      });
      await parallelCount(policy.aiPerPhase, concurrency, async () => {
        if (stopped || aiStarted >= policy.totalAi || performance.now() - phaseStarted + policy.taskMs >= policy.phaseMs) return;
        const taskStarted = performance.now(); let id, acceptedAt, firstRunningAt = null;
        try {
          aiStarted++;
          const response = await request('/api/ai/v1/tasks', 'POST', aiInput(document), `ops_${randomUUID()}`);
          if (response.status !== 202 || !/^[a-f0-9-]{36}$/.test(response.value?.taskId)) { outcomes.rejected++; aiErrors++; aiFinished++; halt('AI_ERROR_RATIO'); return; }
          accepted.push(response.elapsedMs);
          id = response.value.taskId; active.add(id); acceptedAt = performance.now();
          const trace = { taskId: id, phases: [] }; tasks.push(trace);
          const until = Math.min(taskStarted + policy.taskMs, phaseStarted + policy.phaseMs - 3000, started + policy.totalMs - 10000);
          while (performance.now() + 2600 < until && !stopped) {
            await healthIfDue();
            const task = await probe.task(id), time = performance.now();
            if (trace.phases.at(-1)?.phase !== task.phase) trace.phases.push({ phase: task.phase, observedMs: time - taskStarted });
            if (task.status !== 'queued' && firstRunningAt === null) firstRunningAt = time;
            if (['succeeded', 'failed', 'cancelled'].includes(task.status)) {
              active.delete(id); outcomes[task.status]++; aiFinished++;
              trace.outcome = task.status; trace.completeMs = time - taskStarted;
              trace.queuedUpperBoundMs = (firstRunningAt ?? time) - acceptedAt;
              queueWait.push(trace.queuedUpperBoundMs);
              if (task.status === 'succeeded') completed.push(trace.completeMs); else aiErrors++;
              if (aiErrors / aiFinished > policy.errorRatio) halt('AI_ERROR_RATIO');
              return;
            }
            const reason = stopReason({ requests: counter.count, errors: httpErrors,
              availableBytes: parseMemory(readFileSync('/proc/meminfo', 'utf8')), elapsedMs: counter.elapsedMs, policy });
            if (reason) halt(reason);
            await delay(policy.pollMs);
          }
          const timedOut = !stopped;
          if (timedOut) { outcomes.timeout++; aiErrors++; aiFinished++; halt('AI_ERROR_RATIO'); }
          trace.outcome = timedOut ? 'timeout' : 'stopped';
          await cancelOwn(id);
        } catch (error) {
          outcomes.failed++; aiErrors++; aiFinished++; halt(error.message === 'TIME_BUDGET' ? 'TIME_BUDGET' : 'AI_FAILURE');
          if (id) await cancelOwn(id);
        }
      });
      phase.elapsedMs = performance.now() - phaseStarted;
      phase.http = { success: distribution(success), failure: distribution(failures) };
      phase.ai = { outcomes, accepted202: distribution(accepted), queuedUpperBound: distribution(queueWait), completeSuccess: distribution(completed) };
      if (!stopped) await ready(); samples.push(resources(record));
      phase.http.totalPhaseRequests = counter.phaseCount;
    }
    for (const id of [...active]) await cancelOwn(id);
    if (!stopped) await request('/api/auth/logout', 'POST', undefined, undefined, true);
    if (!stopped && (phases.length !== 2 || phases.some(p => p.http.success.count + p.http.failure.count !== policy.httpPerPhase
      || Object.values(p.ai.outcomes).reduce((a, b) => a + b, 0) !== policy.aiPerPhase))) halt('LOAD_INCOMPLETE');
    const after = { resources: resources(record), dependencies: await probe.snapshot() };
    report = { kind: 'ops-load-v1', reportId, runId, releaseId: record.releaseId, coreHash: manifest.coreHash, sourceTreeHash: manifest.sourceTreeHash, startedAt,
      passed: !stopped && httpErrors === 0 && aiErrors === 0 && active.size === 0,
      conditionHash: digest(JSON.stringify({ releaseId: record.releaseId, document: [document.id, document.version, digest(document.content)], policy, fault: 'none', model: 'fake-v1' })),
      policy, phases, httpRequests: counter.count, httpErrors, httpOutcomes, aiStarted, aiErrors, stopped,
      elapsedMs: performance.now() - started, before, after, samples, tasks, cleanup, unresolvedTasks: [...active], http: apiLog(record),
      model: 'fake-v1', supplierCalls: 0, phaseDelaySeconds: 0.35,
      measurement: 'single-process monotonic clock;PG poll first nonqueued observation is queue-wait upper bound, includes <=500ms sampling plus query delay;HTTP202 is acceptance not completion',
      inference: 'loopback synthetic teaching only;no proven improvement;CPU/RSS/query/queue signals locate hypotheses, not proof of root cause' };
    report.diagnosis = diagnosticSignals(report);
    if (compare) report.comparison = comparison(report, readPrivate(resolve(directory, `${compare}.json`)));
  } catch (error) {
    halt(/^[A-Z_]+$/.test(error.message) ? error.message : 'LOAD_FAILED');
    if (probe) for (const id of [...active]) await cancelOwn(id);
    report = { kind: 'ops-load-v1', reportId, runId, releaseId: record.releaseId, startedAt, passed: false, policy, phases,
      httpRequests: counter.count, httpErrors, httpOutcomes, aiStarted, aiErrors, stopped, elapsedMs: performance.now() - started,
      tasks, cleanup, unresolvedTasks: [...active], inference: 'incomplete-diagnostic-not-success' };
  } finally {
    try { await probe?.close(); } finally {
      const lock = readPrivate(lockPath);
      if (lock.runId !== runId || lock.pid !== process.pid || lock.nonce !== nonce) throw new Error('LOAD_LOCK_OWNER');
      unlinkSync(lockPath); // Only the exact ephemeral lock exclusively created by this invocation.
    }
  }
  writePrivate(resolve(directory, `${reportId}.json`), report, true); writePrivate(resolve(directory, 'load-latest.json'), report);
  const resourceFrames = [report.before?.resources, ...samples, report.after?.resources].filter(Boolean);
  console.info(JSON.stringify({ reportId, runId, releaseId: record.releaseId, passed: report.passed, stopped, httpRequests: counter.count,
    httpErrors, httpOutcomes, aiStarted, aiErrors, phases, unresolvedTaskCount: active.size,
    resources: { peakClientRssMiB: resourceFrames.length ? Math.ceil(Math.max(...resourceFrames.map(r => r.observer.rssBytes)) / 1024 ** 2) : null,
      minimumAvailableMiB: resourceFrames.length ? Math.floor(Math.min(...resourceFrames.map(r => r.availableBytes)) / 1024 ** 2) : null },
    cleanup: { cancelled: cleanup.filter(c => c.terminalStatus === 'cancelled').length, completedDuringCancel: cleanup.filter(c => ['succeeded', 'failed'].includes(c.terminalStatus)).length, unconfirmed: cleanup.filter(c => c.terminalStatus === 'unconfirmed').length },
    comparison: report.comparison, diagnosis: report.diagnosis, model: 'fake-v1', phaseDelaySeconds: 0.35, inference: report.inference }));
  if (!report.passed) process.exitCode = 1;
  return report;
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['run-id', 'compare']); await load(args['run-id'], { compare: args.compare });
} catch (error) { failClosed(error); }
