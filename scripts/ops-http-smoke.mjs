import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { local, readPrivate, writePrivate, verifyManifest, argumentsOf, failClosed, entry, delay } from '../environments/ops/lib.mjs';
import { loadRun, saveRun } from '../environments/ops/native-ops-control.mjs';
import { httpClient, submitAi, waitTask } from '../environments/ops/http-client.mjs';
import { pools } from '../environments/ops/fixtures.mjs';

export async function smoke(runId, { restoration = false } = {}) {
  const record = loadRun(runId), descriptor = readPrivate(resolve(local, 'runs', runId, 'browser-public.json'));
  const manifest = verifyManifest(resolve(local, 'releases', record.releaseId), { materialized: true });
  const alice = httpClient(record), bob = httpClient(record, 'bob'), checks = [], start = performance.now();
  await alice.login(); await bob.login();
  assert.equal((await bob.request(`/api/data/v1/documents/${descriptor.documents.alice[0].id}`)).status, 404); checks.push('proxy-owner-404');
  const doc = descriptor.documents.alice[1];
  const data = await alice.request(`/api/data/v1/documents/${doc.id}/tasks`, 'POST', { expectedVersion: doc.version }, `ops_${randomUUID()}`);
  assert.equal(data.status, 202); const until = Date.now() + 10000;
  while (Date.now() < until) { if ((await alice.request(`/api/data/v1/tasks/${data.value.taskId}`)).value.status === 'succeeded') break; await delay(150); }
  assert.equal((await alice.request(`/api/data/v1/tasks/${data.value.taskId}/result`)).status, 200); checks.push('real-data-worker');
  const taskId = await submitAi(alice, doc, 'answer', 'slow'), abort = new AbortController(), phases = [], elapsed = [];
  const stream = await alice.events(taskId, abort.signal); assert.equal(stream.status, 200); assert.match(stream.headers.get('content-type'), /text\/event-stream/);
  const reading = (async () => { const reader = stream.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
    try { for (;;) { const part = await reader.read(); if (part.done) break; buffer += decoder.decode(part.value, { stream: true }); let at;
      while ((at = buffer.indexOf('\n\n')) >= 0) { const frame = buffer.slice(0, at); buffer = buffer.slice(at + 2); const raw = /^data: (.+)$/m.exec(frame)?.[1];
        if (raw) { const value = JSON.parse(raw); if (value.id === taskId) { phases.push(value.phase); elapsed.push(performance.now() - start); } }
      }
    } } finally { reader.releaseLock(); } })();
  try { await waitTask(alice, taskId); await reading; } finally { abort.abort(); await reading.catch(() => {}); }
  assert.ok(new Set(phases).size >= 3); assert.ok(elapsed.at(-1) - elapsed[0] > 5000); checks.push('caddy-sse-real-incremental-over-5s');
  const result = (await alice.request(`/api/ai/v1/tasks/${taskId}/result`)).value;
  const citation = result.output.citations[0]; assert.ok(citation);
  const original = (await alice.request(`/api/ai/v1/sources/${citation.sourceVersionId}`)).value;
  assert.equal([...original.content].slice(citation.start, citation.end).join(''), citation.quote); checks.push('fake-answer-exact-citation');
  const cancelId = await submitAi(alice, doc, 'answer', 'slow');
  const wait = Date.now() + 10000; while (Date.now() < wait) { if ((await alice.request(`/api/ai/v1/tasks/${cancelId}`)).value.phase === 'generate') break; await delay(100); }
  assert.equal((await alice.request(`/api/ai/v1/tasks/${cancelId}/cancel`, 'POST', {})).value.status, 'cancel_requested');
  const cancelled = await waitTask(alice, cancelId, 'cancelled'); assert.equal(cancelled.stopReason, 'ack');
  assert.equal((await alice.request(`/api/ai/v1/tasks/${cancelId}/result`)).status, 409); checks.push('cancel-ack-no-result');
  const disconnectId = await submitAi(alice, doc), disconnect = new AbortController();
  const abandoned = await alice.events(disconnectId, disconnect.signal); await abandoned.body.getReader().read(); disconnect.abort(); await waitTask(alice, disconnectId); checks.push('disconnect-not-cancel');
  const denied = await alice.request('/api/ai/v1/tasks', 'POST', { operation: 'answer', question: '权限', sources: [{ documentId: doc.id, expectedVersion: 1 }] }, `ops_${randomUUID()}`, 'http://127.0.0.1:5173'); assert.equal(denied.status, 403); checks.push('origin-not-rewritten');
  for (const path of ['/.env', '/temp/', '/environments/', '/internal/runs', '/api/not-a-route']) {
    const response = await fetch(descriptor.baseURL + path, { signal: AbortSignal.timeout(3000) }); assert.ok(response.status >= 400); }
  checks.push('private-static-and-internal-denied');
  if (restoration) {
    const waitingId = await submitAi(alice, doc, 'archive_proposal'); await waitTask(alice, waitingId, 'waiting_approval');
    const ticket = (await alice.request(`/api/ai/v1/tasks/${waitingId}/approval`)).value; assert.equal(ticket.decision, null);
    const { admin, app, setup } = await pools();
    try {
      const updated = await admin.query("UPDATE ai_call_reservations SET status='unknown' WHERE task_id=$1 AND status='used' RETURNING id", [disconnectId]); assert.equal(updated.rowCount, 1);
      const ledger = await setup.query('SELECT count(*)::int n FROM ai_call_consumptions WHERE task_id=$1', [disconnectId]); assert.equal(ledger.rows[0].n, 1);
    } finally { await Promise.all([admin.end(), app.end(), setup.end()]); }
    record.restorationFixture = { answer: taskId, waiting: waitingId, unknown: disconnectId, data: data.value.taskId, simulation: 'own-used-reservation-marked-unknown-after-real-consumption' }; saveRun(record); checks.push('restore-fixture-stable-real-interrupt-and-unknown-ledger');
  }
  await alice.request('/api/auth/logout', 'POST'); await bob.request('/api/auth/logout', 'POST');
  const report = { runId, releaseId: record.releaseId, coreHash: manifest.coreHash, sourceTreeHash: manifest.sourceTreeHash, passed: true, checks, phases: [...new Set(phases)], elapsedMs: Math.round(performance.now() - start), transport: 'real-caddy-node-python-pg-redis', browser: 'not-this-check', model: 'fake-v1', supplierCalls: 0 };
  writePrivate(resolve(local, 'runs', runId, 'http-smoke.json'), report); console.info(JSON.stringify(report)); return report;
}
if (entry(import.meta.url)) try { const args = argumentsOf(process.argv.slice(2), ['run-id', 'restore-fixture']); await smoke(args['run-id'], { restoration: Boolean(args['restore-fixture']) }); } catch (e) { failClosed(e); }
