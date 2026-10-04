import { randomUUID } from 'node:crypto';
import { local, readPrivate, writePrivate, delay } from './lib.mjs';
import { resolve } from 'node:path';
import { saveRun, liveEvidence } from './native-ops-control.mjs';
import { validateDescriptorScope } from '../../projects/researchdesk/e2e/fixtures/report-contract.mjs';

export function httpClient(record, account = 'alice') {
  if (record.frozen || record.target !== 'test' || record.mode !== 'reference' || record.processes.some(p => !liveEvidence(p))) throw new Error('TEST_STACK_REQUIRED');
  const descriptor = readPrivate(resolve(local, 'runs', record.runId, 'browser-public.json'));
  validateDescriptorScope(descriptor, record);
  const base = descriptor.baseURL; let cookie = '', token = '', requests = 0;
  const permitted = /^\/api\/(?:health\/(?:live|ready)|auth\/(?:csrf|login|logout|me)|documents(?:\/[a-f0-9-]{36}\/notes)?|data\/v1\/(?:documents|tasks|notes|imports)(?:\/[a-f0-9-]{36}(?:\/(?:tasks|result|notes|retry))?)?|ai\/v1\/(?:tasks|sources)(?:\/[a-f0-9-]{36}(?:\/(?:events|cancel|approval|result))?)?)$/;
  const receive = headers => {
    const incoming = headers.getSetCookie(); if (incoming.length) cookie = incoming.map(s => s.split(';')[0]).join('; ');
    for (const line of incoming) {
      try { const value = decodeURIComponent(line.split(';')[0].split('=').slice(1).join('='));
        const sid = /^s:([a-zA-Z0-9_-]{16,128})\./.exec(value)?.[1];
        if (sid && !record.sessionIds.includes(sid)) { record.sessionIds.push(sid); saveRun(record); }
      } catch { /* malformed cookie cannot become a cleanup target */ }
    }
  };
  return {
    get requestCount() { return requests; },
    async request(path, method = 'GET', body, key, origin = base) {
      if (!permitted.test(path) || !['GET', 'POST', 'PATCH'].includes(method) || ++requests > 1000) throw new Error('HTTP_SCOPE');
      const headers = { Cookie: cookie };
      if (method !== 'GET') { headers.Origin = origin; headers['X-CSRF-Token'] = token; }
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (key) headers['Idempotency-Key'] = key;
      const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(6000), redirect: 'error' });
      receive(response.headers); const value = response.status === 204 ? null : await response.json();
      if (value?.csrfToken) token = value.csrfToken;
      return { status: response.status, value, requestId: response.headers.get('x-request-id') };
    },
    async login() {
      if ((await this.request('/api/auth/csrf')).status !== 200 || (await this.request('/api/auth/login', 'POST', descriptor.accounts[account])).status !== 200) throw new Error('LOGIN_FAILED');
    },
    async events(taskId, signal) {
      if (!/^[a-f0-9-]{36}$/.test(taskId)) throw new Error('TASK_ID');
      return fetch(`${base}/api/ai/v1/tasks/${taskId}/events`, { headers: { Cookie: cookie }, signal, redirect: 'error' });
    },
  };
}
export async function waitTask(client, id, status = 'succeeded', ms = 35000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const response = await client.request(`/api/ai/v1/tasks/${id}`);
    if (response.status !== 200) throw new Error('TASK_READ');
    if (response.value.status === status) return response.value;
    if (['failed', 'cancelled', 'succeeded'].includes(response.value.status)) throw new Error('TASK_UNEXPECTED_TERMINAL');
    await delay(200);
  }
  throw new Error('TASK_TIMEOUT');
}
export function aiInput(document, operation = 'answer', fault = 'none') {
  return { operation, question: document.content.slice(0, 60), sources: [{ documentId: document.id, expectedVersion: document.version }], config: { model: 'fake-v1', embedding: 'mock-v1', chunkSize: 400, overlap: 80, topK: 5, fault } };
}
export async function submitAi(client, document, operation = 'answer', fault = 'none') {
  const r = await client.request('/api/ai/v1/tasks', 'POST', aiInput(document, operation, fault), `ops_${randomUUID()}`);
  if (r.status !== 202) throw new Error('TASK_SUBMIT'); return r.value.taskId;
}
