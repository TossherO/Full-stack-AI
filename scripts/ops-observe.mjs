import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { local, writePrivate, argumentsOf, entry, failClosed } from '../environments/ops/lib.mjs';
import { metricRun, resources, apiLog, openProbe } from '../environments/ops/metrics-runtime.mjs';

export async function observe(runId) {
  const { record, manifest } = metricRun(runId), probe = await openProbe(record);
  try {
    const reportId = `observe-${randomUUID()}`, report = { kind: 'ops-observe-v1', reportId, runId,
      releaseId: record.releaseId, coreHash: manifest.coreHash, sourceTreeHash: manifest.sourceTreeHash, sampledAt: new Date().toISOString(), resources: resources(record),
      http: apiLog(record), dependencies: await probe.snapshot(), model: 'fake-v1', supplierCalls: 0,
      limits: 'single snapshot;no admin endpoint;no setup role;bounded last-1MiB log',
      caution: 'loopback synthetic teaching signals;raw CPU ticks are not utilization or root cause' };
    report.passed = report.http.count > 0;
    writePrivate(resolve(local, 'runs', runId, `${reportId}.json`), report, true);
    writePrivate(resolve(local, 'runs', runId, 'observe-latest.json'), report);
    const { events, ...http } = report.http;
    console.info(JSON.stringify({ reportId, runId, releaseId: record.releaseId, passed: report.passed, http,
      dependencies: report.dependencies, availableMiB: Math.floor(report.resources.availableBytes / 1024 ** 2),
      observerRssMiB: Math.ceil(report.resources.observer.rssBytes / 1024 ** 2),
      componentMemoryMiB: report.resources.processes.map(p => ({ component: p.component, rssMiB: Math.ceil(p.rssBytes / 1024 ** 2) })),
      model: 'fake-v1', inference: 'diagnostic-only-not-production' }));
    if (!report.passed) process.exitCode = 1;
    return report;
  } finally { await probe.close(); }
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['run-id']); await observe(args['run-id']);
} catch (error) { failClosed(error); }
