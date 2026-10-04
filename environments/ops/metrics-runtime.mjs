import { readFileSync, openSync, readSync, closeSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { backend, local, project, aiPython, caddy, moduleAt, backendConfig, privateFile, readPrivate, uuidPattern, verifyManifest } from './lib.mjs';
import { loadRun, liveEvidence } from './native-ops-control.mjs';
import { assertMetricRun, parseMemory, parseProc, httpLogStatistics, distribution } from './metrics.mjs';

export function metricRun(runId) {
  const record = loadRun(runId), descriptor = readPrivate(resolve(local, 'runs', runId, 'browser-public.json'));
  const document = assertMetricRun(record, descriptor), lock = readPrivate(resolve(local, 'test-run-lock.json'));
  if (lock.project !== project || lock.runId !== runId || record.processes.some(p => !liveEvidence(p))) throw new Error('METRIC_LIVE_RUN');
  const release = resolve(local, 'releases', record.releaseId), manifest = verifyManifest(release, { materialized: true });
  if (manifest.target !== 'test' || manifest.mode !== 'reference') throw new Error('METRIC_RELEASE_SCOPE');
  const b = resolve(release, 'projects/researchdesk/backend'), a = resolve(release, 'projects/researchdesk/ai-service');
  const expected = {
    api: [process.execPath, [resolve(b, 'dist/src/server.js'), '--reference', '--test-env', '--ai'], b],
    python: [aiPython, ['-m', 'researchdesk_ai.cli', '--target', 'test', '--implementation', 'reference', '--port', '18002'], a],
    caddy: [caddy, ['run', '--config', resolve(release, 'environments/ops/Caddyfile.reference'), '--adapter', 'caddyfile'], resolve(local, 'runs', runId)],
  };
  for (const component of ['data-worker', 'data-dispatcher', 'ai-worker', 'ai-dispatcher']) {
    const [kind, action] = component.split('-'); expected[component] = [process.execPath, [resolve(b, `dist/src/${kind}/${action}.js`), '--reference', '--test-env'], b];
  }
  for (const evidence of record.processes) {
    const [binary, argv, cwd] = expected[evidence.component];
    if (evidence.binary !== binary || evidence.cwd !== cwd || JSON.stringify(evidence.argv) !== JSON.stringify(argv)) throw new Error('METRIC_PROCESS_SCOPE');
  }
  return { record, descriptor, document, manifest };
}
export function resources(record) {
  if (record.processes.some(p => !liveEvidence(p))) throw new Error('METRIC_LIVE_RUN');
  const memory = process.memoryUsage();
  return { availableBytes: parseMemory(readFileSync('/proc/meminfo', 'utf8')),
    observer: { pid: process.pid, rssBytes: memory.rss, heapUsedBytes: memory.heapUsed, cpuMicros: process.cpuUsage() },
    processes: record.processes.map(p => ({ component: p.component, pid: p.pid,
      ...parseProc(readFileSync(`/proc/${p.pid}/stat`, 'utf8'), readFileSync(`/proc/${p.pid}/status`, 'utf8')) })) };
}
export function apiLog(record) {
  const path = privateFile(resolve(local, 'runs', record.runId, 'api.log')), info = lstatSync(path);
  const maxBytes = 1024 ** 2, start = Math.max(0, info.size - maxBytes), buffer = Buffer.alloc(Math.min(info.size, maxBytes));
  const fd = openSync(path, 'r'); let bytes;
  try { bytes = readSync(fd, buffer, 0, buffer.length, start); } finally { closeSync(fd); }
  const text = buffer.subarray(0, bytes).toString('utf8');
  const parsed = httpLogStatistics(start ? text.slice(text.indexOf('\n') + 1) : text, record.releaseId);
  return { ...parsed, bytesRead: bytes, truncated: start > 0, window: 'last-at-most-1MiB-release-filtered' };
}
/** Only application-role SELECTs and the current random Redis queue's read commands. */
export async function openProbe(record) {
  const { createPool } = await moduleAt('infrastructure/database.js');
  const { databaseStatus } = await moduleAt('infrastructure/migrations.js');
  const { loadDataEnvironment } = await moduleAt('data/infrastructure/runtime.js');
  const pool = createPool(backendConfig('test').DATABASE_URL), durations = [];
  let redis;
  const query = async (sql, values) => { const start = performance.now();
    try { return await pool.query(sql, values); } finally { durations.push(performance.now() - start); } };
  try {
    const status = await databaseStatus(pool);
    if (status.target !== 'test' || status.role !== 'researchdesk_test_app' || status.pending.length) throw new Error('METRIC_DATABASE_SCOPE');
    const env = await loadDataEnvironment('test'), { Redis } = createRequire(resolve(backend, 'package.json'))('ioredis');
    redis = new Redis(env.queueUrl, { lazyConnect: true, enableReadyCheck: false, disableClientInfo: true,
      enableOfflineQueue: false, maxRetriesPerRequest: 1, retryStrategy: () => null, connectTimeout: 500, commandTimeout: 1500 });
    redis.on('error', () => {}); await redis.connect();
    if (await redis.get('rd:test:queue:environment') !== 'fullstack-ai/researchdesk/data/v1/test/queue') throw new Error('METRIC_QUEUE_SCOPE');
    const owner = record.fixture.owner;
    return {
      async task(id) {
        if (!uuidPattern.test(id)) throw new Error('METRIC_TASK_SCOPE');
        const result = await query("SELECT id,status,phase,error_code FROM ai_tasks WHERE id=$1 AND owner_id=$2 AND implementation='reference'", [id, owner]);
        if (result.rowCount !== 1) throw new Error('METRIC_TASK_SCOPE');
        return result.rows[0];
      },
      async calls() {
        const r = await query("SELECT count(*)::int total,count(*) FILTER(WHERE b.status='unknown')::int unknown FROM ai_call_reservations b JOIN ai_tasks t ON t.id=b.task_id WHERE t.owner_id=$1 AND t.implementation='reference'", [owner]);
        return r.rows[0];
      },
      async snapshot() {
        const [ai, data, calls, connections] = await Promise.all([
          query("SELECT status,count(*)::int count FROM ai_tasks WHERE owner_id=$1 AND implementation='reference' GROUP BY status ORDER BY status", [owner]),
          query('SELECT status,count(*)::int count FROM processing_tasks WHERE owner_id=$1 GROUP BY status ORDER BY status', [owner]),
          this.calls(), query("SELECT count(*)::int total,count(*) FILTER(WHERE state='active')::int active,count(*) FILTER(WHERE wait_event IS NOT NULL)::int waiting FROM pg_stat_activity WHERE datname=current_database() AND usename=current_user AND application_name='fullstack-ai-researchdesk'"),
        ]);
        const queues = {};
        for (const [component, prefix, name] of [['ai', 'rd:test:queue:reference:ai', record.queues.ai], ['data', 'rd:test:queue:reference', record.queues.data]]) {
          const key = `${prefix}:${name}`;
          const [waiting, active, delayed, failed, completed] = await Promise.all([redis.llen(`${key}:wait`), redis.llen(`${key}:active`), redis.zcard(`${key}:delayed`), redis.zcard(`${key}:failed`), redis.zcard(`${key}:completed`)]);
          queues[component] = { waiting, active, delayed, failed, completed };
        }
        return { tasks: { ai: ai.rows, data: data.rows }, calls, queues, connections: connections.rows[0],
          observerPool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }, queryLatency: distribution(durations),
          scope: 'current-fixture-owner-only;connection-counts-same-app-role-including-observer' };
      },
      async close() { redis.disconnect(); await pool.end(); },
    };
  } catch { redis?.disconnect(); await pool.end(); throw new Error('METRIC_PROBE_UNAVAILABLE'); }
}
