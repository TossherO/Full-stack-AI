import { percentile, uuidPattern, idPattern } from './lib.mjs';

export const limits = Object.freeze({ concurrency: Object.freeze([1, 2]), httpPerPhase: 24, aiPerPhase: 2,
  phaseMs: 60000, totalMs: 300000, totalHttp: 200, totalAi: 16, errorRatio: 0.2,
  minimumAvailableBytes: 1024 ** 3, taskMs: 35000, pollMs: 500, cleanupReserve: 6 });
export const operations = Object.freeze(['health', 'auth', 'ai-task', 'ai-source', 'data-task', 'data-document', 'note', 'document', 'other']);
export function validateLimits(input = {}) {
  const value = { ...limits, ...input };
  if (Object.keys(input).some(k => !Object.hasOwn(limits, k))
    || JSON.stringify(value.concurrency) !== '[1,2]'
    || !Number.isInteger(value.httpPerPhase) || value.httpPerPhase < 1 || value.httpPerPhase > 60
    || !Number.isInteger(value.aiPerPhase) || value.aiPerPhase < 1 || value.aiPerPhase > 8
    || value.aiPerPhase * 2 > value.totalAi || value.totalAi !== 16
    || value.phaseMs < 1 || value.phaseMs > 60000 || value.totalMs < 1 || value.totalMs > 300000
    || value.totalHttp !== 200 || value.errorRatio !== 0.2 || value.minimumAvailableBytes !== 1024 ** 3
    || value.taskMs < 1 || value.taskMs > 35000 || value.pollMs < 100 || value.pollMs > 1000
    || value.cleanupReserve !== 6 || ![value.phaseMs, value.totalMs, value.taskMs, value.pollMs].every(Number.isInteger)) throw new Error('LOAD_LIMITS');
  return value;
}
export function distribution(samples) { return { count: samples.length, p50Ms: percentile(samples, 0.5), p95Ms: percentile(samples, 0.95), algorithm: 'nearest-rank' }; }
export function stopReason({ requests, errors, availableBytes, ready = true, elapsedMs, policy = limits }) {
  if (!ready) return 'READY_LOST';
  if (!Number.isFinite(availableBytes) || availableBytes < policy.minimumAvailableBytes) return 'MEMORY_FLOOR';
  if (requests > 0 && errors / requests > policy.errorRatio) return 'ERROR_RATIO';
  if (requests >= policy.totalHttp - policy.cleanupReserve) return 'HTTP_BUDGET';
  if (elapsedMs >= policy.totalMs) return 'TIME_BUDGET';
  return null;
}
export function assertMetricRun(record, descriptor) {
  const required = ['api', 'python', 'caddy', 'data-worker', 'data-dispatcher', 'ai-worker', 'ai-dispatcher'];
  if (record.target !== 'test' || record.mode !== 'reference' || record.frozen || !record.ready
    || !idPattern.test(record.runId) || !idPattern.test(record.releaseId)
    || record.fixture?.marker !== 'synthetic-ops-v1' || !uuidPattern.test(record.fixture.owner)
    || !Array.isArray(record.fixture.owners) || record.fixture.owners[0] !== record.fixture.owner
    || !Array.isArray(record.processes) || record.processes.length !== required.length
    || required.some(c => record.processes.filter(p => p.component === c && !p.stopped).length !== 1)
    || descriptor.target !== 'test' || descriptor.mode !== 'reference' || descriptor.runId !== record.runId
    || descriptor.releaseId !== record.releaseId || descriptor.baseURL !== 'http://127.0.0.1:4173'
    || !/^test-ai-[a-zA-Z0-9_-]{1,60}$/.test(record.queues?.ai)
    || !/^test-[a-zA-Z0-9_-]{1,70}$/.test(record.queues?.data)) throw new Error('METRIC_RUN_SCOPE');
  const document = descriptor.documents?.alice?.[1];
  if (!document || !uuidPattern.test(document.id) || !record.fixture.documents.includes(document.id)
    || !Number.isInteger(document.version) || document.version < 1 || typeof document.content !== 'string') throw new Error('METRIC_DOCUMENT_SCOPE');
  return document;
}
export function parseMemory(text) {
  const match = /^MemAvailable:\s+(\d+) kB$/m.exec(text);
  if (!match || !Number.isSafeInteger(Number(match[1]) * 1024)) throw new Error('MEMORY_SAMPLE');
  return Number(match[1]) * 1024;
}
export function parseProc(stat, status) {
  const tail = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  const rss = /^VmRSS:\s+(\d+) kB$/m.exec(status), threads = /^Threads:\s+(\d+)$/m.exec(status);
  if (!rss || !threads || !/^\d+$/.test(tail[11]) || !/^\d+$/.test(tail[12])) throw new Error('PROCESS_SAMPLE');
  return { rssBytes: Number(rss[1]) * 1024, threads: Number(threads[1]), cpuTicks: Number(tail[11]) + Number(tail[12]) };
}
export function httpLogStatistics(text, releaseId) {
  const buckets = new Map(), events = []; let ignored = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let value; try { value = JSON.parse(line); } catch { ignored++; continue; }
    if (!value || typeof value !== 'object' || value.releaseId !== releaseId || !operations.includes(value.operation)
      || !Number.isInteger(value.status) || value.status < 100 || value.status > 599
      || !Number.isFinite(value.elapsedMs) || value.elapsedMs < 0 || !uuidPattern.test(value.requestId)) { ignored++; continue; }
    const outcome = value.status < 400 ? 'success' : value.code === 'REQUEST_DEADLINE' ? 'timeout' : value.status < 500 ? 'client-error' : 'server-error';
    const key = `${value.operation}/${outcome}`;
    if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(value.elapsedMs);
    events.push({ requestId: value.requestId, operation: value.operation, outcome, status: value.status, elapsedMs: value.elapsedMs });
  }
  return { count: events.length, ignored, groups: [...buckets].map(([key, samples]) => {
    const [operation, outcome] = key.split('/'); return { operation, outcome, ...distribution(samples) };
  }), events };
}
export function comparison(current, previous) {
  if (!previous || current.conditionHash !== previous.conditionHash || current.runId !== previous.runId
    || current.releaseId !== previous.releaseId || previous.kind !== 'ops-load-v1' || current.stopped || previous.stopped
    || current.phases.length !== 2 || previous.phases?.length !== 2) throw new Error('COMPARISON_CONDITIONS');
  return { sameDeclaredConditions: true, stateWasNotReset: true, previousReportId: previous.reportId,
    caveat: 'same release/document/workload;terminal task history and consumed permits can grow;not proof of causal improvement',
    claim: 'diagnostic-only-no-proven-improvement',
    phases: current.phases.map((p, index) => ({ concurrency: p.concurrency,
      httpP95DeltaMs: p.http.success.p95Ms === null || previous.phases[index]?.http.success.p95Ms === null ? null : p.http.success.p95Ms - previous.phases[index].http.success.p95Ms,
      aiP95DeltaMs: p.ai.completeSuccess.p95Ms === null || previous.phases[index]?.ai.completeSuccess.p95Ms === null ? null : p.ai.completeSuccess.p95Ms - previous.phases[index].ai.completeSuccess.p95Ms })) };
}
export function diagnosticSignals(report) {
  const signals = [], query = report.after?.dependencies.queryLatency.p95Ms;
  if (query !== null && query > 250) signals.push({ hypothesis: 'scoped-PG-observer-query-path', evidence: 'observer SELECT p95 over250ms', limit: 'observer latency is not the application connection pool or a query plan' });
  if (report.phases.some(p => p.ai.queuedUpperBound.p95Ms !== null && p.ai.queuedUpperBound.p95Ms > 1000)) signals.push({ hypothesis: 'dispatch-or-worker-wait-plus-polling', evidence: 'first-nonqueued observation p95 over1000ms', limit: '500ms polling and query delay make this an upper bound, not exact queue duration' });
  if (report.phases.some(p => p.http.success.p95Ms !== null && p.http.success.p95Ms > 1000)) signals.push({ hypothesis: 'HTTP-proxy-API-or-client-pressure', evidence: 'HTTP success p95 over1000ms', limit: 'check client CPU/RSS and fixed-operation API logs before attributing a server bottleneck' });
  if (!signals.length) signals.push({ hypothesis: 'no-demonstrated-bottleneck', evidence: 'no bounded threshold crossed in this small sample', limit: 'fake0.35s phase delay and small synthetic workload cannot establish production capacity' });
  return signals.slice(0, 3);
}
