import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { connect } from '../apps/api/database.ts';
import { serve } from '../apps/api/server.ts';
import { step } from '../apps/api/worker.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';

test('真实 HTTP · 会话轮换、隔离、幂等、审批和 SSE', async () => {
  const db = await connect();
  const app = await serve(db, { worker: false });
  try {
    const call = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
      fetch(app.origin + '/api/' + path, {
        signal: AbortSignal.timeout(5000),
        method: body === undefined ? 'GET' : 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', origin: app.origin, ...headers },
      });
    const first = await call('session');
    const cookie = first.headers.get('set-cookie')!.split(';')[0];
    const headers = { cookie, 'x-csrf-token': (await first.json()).csrf };
    assert.equal((await call('docs')).status, 401);
    assert.equal((await call('docs', {}, { cookie })).status, 403);
    assert.equal((await call('docs', {}, { ...headers, origin: 'https://example.invalid' })).status, 403);
    const userDocs = await (await call('docs', undefined, headers)).json();
    assert.equal(userDocs.length, 5);
    const payload = {
      mode: 'extract',
      strategy: 'lexical',
      question: sampleQuestions[0],
      sources: [{ id: userDocs[0].id, version: 1 }],
    };
    const write = { ...headers, 'idempotency-key': randomUUID() };
    for (const invalid of [
      { owner: 'bob' },
      { question: 'a\0b' },
      { question: 'test\ud800' },
      { sources: [{ id: userDocs[0].id, version: 2147483648 }] },
      { sources: [] },
      { sources: Array(2).fill(payload.sources[0]) },
    ]) {
      assert.equal((await call('jobs', { ...payload, ...invalid }, write)).status, 400);
    }
    assert.equal((await call('jobs', { ...payload, mode: 'ollama' }, write)).status, 422);
    const accepted = await call('jobs', payload, write);
    assert.equal(accepted.status, 202);
    const { id } = await accepted.json();
    assert.equal((await (await call('jobs', payload, write)).json()).id, id);
    const path = 'jobs/' + id;
    const events = await call(path + '/events', undefined, headers);
    assert.match(events.headers.get('content-type')!, /event-stream/);
    await step(db, {});
    const stream = await events.text();
    assert.match(stream, /queued/);
    assert.match(stream, /done/);
    assert.doesNotMatch(stream, /14 天/);
    assert.equal((await call(path + '/approve', { text: '草稿', version: 0 }, headers)).status, 400);
    assert.equal(
      (await call(path + '/approve', { confirmed: true, text: '草稿', version: 0 }, headers)).status,
      200,
    );
    assert.equal((await call(path + '/feedback', { reason: 'missing' }, headers)).status, 200);
    const next = await call('session', { user: 'bob' }, headers);
    const bob = {
      cookie: next.headers.get('set-cookie')!.split(';')[0],
      'x-csrf-token': (await next.json()).csrf,
    };
    assert.equal((await call(path, undefined, headers)).status, 401);
    assert.equal((await call('docs', undefined, { ...headers, cookie: bob.cookie })).status, 403);
    assert.equal((await call('docs', undefined, bob)).status, 200);
    for (const route of [path, path + '/events', 'docs/' + userDocs[0].id + '/1'])
      assert.equal((await call(route, undefined, bob)).status, 404);
    assert.equal((await call(path + '/cancel', {}, bob)).status, 404);
    assert.equal((await call('jobs', payload, { ...bob, 'idempotency-key': randomUUID() })).status, 404);
    assert.deepEqual(await (await call('notes', undefined, bob)).json(), []);
    assert.equal((await fetch(app.origin + '/.local/researchdesk.sqlite')).status, 404);
  } finally {
    await app.close();
  }
});

test('不同端口的两个本地工作台可以同时使用', async () => {
  const first = await serve(await connect(), { worker: false });
  const second = await serve(await connect(), { worker: false });
  try {
    const cookies = await Promise.all(
      [first, second].map(
        async (app) => (await fetch(app.origin + '/api/session')).headers.get('set-cookie')!.split(';')[0],
      ),
    );
    assert.notEqual(cookies[0].split('=')[0], cookies[1].split('=')[0]);
    for (const app of [first, second])
      assert.equal(
        (await fetch(app.origin + '/api/docs', { headers: { cookie: cookies.join('; ') } })).status,
        200,
      );
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});
