import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const mode = process.env.LAB_IMPLEMENTATION ?? 'starter';
if (!['starter', 'solution'].includes(mode)) throw new Error('LAB_IMPLEMENTATION 只能是 starter 或 solution');
const { createLabServer, MAX_BODY_BYTES } = await import(`../${mode}/server.mjs`);

async function withServer(run, options = {}) {
  const server = createLabServer(options);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.equal(address.address, '127.0.0.1');
  try { await run(`http://127.0.0.1:${address.port}`, server); }
  finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
}

async function call(base, path, options = {}) {
  const response = await fetch(base + path, { ...options, signal: AbortSignal.timeout(2_000) });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

function postBody(body, contentType = 'application/json') {
  return { method: 'POST', headers: { 'content-type': contentType }, body };
}

function assertSafeError(result, status, code) {
  assert.equal(result.status, status);
  assert.equal(result.body.error.code, code);
  assert.match(result.body.error.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(result.headers.get('x-request-id'), result.body.error.requestId);
  assert.equal('stack' in result.body.error, false);
}

test(`${mode}: health 返回 JSON 与请求 ID`, async () => {
  await withServer(async (base) => {
    const result = await call(base, '/health');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true });
    assert.match(result.headers.get('content-type'), /application\/json/);
    assert.match(result.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
  });
});

test('合法中文 JSON 对象被原样返回', async () => {
  await withServer(async (base) => {
    const data = { title: '研究笔记', count: 2 };
    const result = await call(base, '/echo', postBody(JSON.stringify(data)));
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { data });
  });
});

test('非法 JSON 返回 400，不暴露解析器堆栈', async () => {
  await withServer(async (base) => assertSafeError(await call(base, '/echo', postBody('{broken')), 400, 'INVALID_JSON'));
});

test('JSON null/数组不是本实验对象契约', async () => {
  await withServer(async (base) => {
    for (const input of ['null', '[]']) assertSafeError(await call(base, '/echo', postBody(input)), 400, 'BAD_INPUT');
  });
});

test('不接受 text/plain 正文', async () => {
  await withServer(async (base) => assertSafeError(await call(base, '/echo', postBody('{}', 'text/plain')), 415, 'UNSUPPORTED_MEDIA_TYPE'));
});

test('正文边界按 UTF-8 字节计数，恰好 16KiB 可以接受', async () => {
  await withServer(async (base) => {
    const body = JSON.stringify({ text: 'a'.repeat(MAX_BODY_BYTES - 11) });
    assert.equal(Buffer.byteLength(body), MAX_BODY_BYTES);
    assert.equal((await call(base, '/echo', postBody(body))).status, 200);
  });
});

test('多字节正文超过 16KiB 返回 413', async () => {
  await withServer(async (base) => {
    const body = JSON.stringify({ text: '汉'.repeat(6_000) });
    assert.ok(body.length < MAX_BODY_BYTES);
    assert.ok(Buffer.byteLength(body) > MAX_BODY_BYTES);
    assertSafeError(await call(base, '/echo', postBody(body)), 413, 'BODY_TOO_LARGE');
  });
});

test('分块传输不绕过正文上限', async () => {
  await withServer(async (base) => {
    const result = await new Promise((resolve, reject) => {
      const outgoing = request(base + '/echo', { method: 'POST', headers: { 'content-type': 'application/json' } }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()), headers: new Headers(response.headers) }));
      });
      outgoing.on('error', reject);
      outgoing.write('{"text":"');
      outgoing.write('a'.repeat(9_000));
      outgoing.write('b'.repeat(9_000));
      outgoing.end('"}');
    });
    assertSafeError(result, 413, 'BODY_TOO_LARGE');
  });
});

test('未知路由与方法返回一致 404，不能浏览仓库文件', async () => {
  await withServer(async (base) => {
    for (const path of ['/README.md', '/../../temp/秋招简历.pdf', '/unknown']) {
      assertSafeError(await call(base, path), 404, 'NOT_FOUND');
    }
    assertSafeError(await call(base, '/health', { method: 'POST' }), 404, 'NOT_FOUND');
  });
});

test('正常完成的 GET 请求不因 IncomingMessage.close 被误取消', async () => {
  const events = [];
  await withServer(async (base) => {
    const result = await call(base, '/downstream?delayMs=10&timeoutMs=200');
    assert.equal(result.status, 200);
    assert.equal(result.body.result, 'simulated-downstream');
    assert.ok(events.includes('downstream-completed'));
    assert.equal(events.includes('client-cancelled'), false);
  }, { onObservation: (event) => events.push(event.type) });
});

test('模拟下游超期返回 504 且撤销未完成计时器', async () => {
  const events = [];
  await withServer(async (base) => {
    assertSafeError(await call(base, '/downstream?delayMs=150&timeoutMs=10'), 504, 'DOWNSTREAM_TIMEOUT');
    await delay(170);
    assert.ok(events.some((event) => event.type === 'deadline-exceeded' && event.pendingTimerCleared));
    assert.equal(events.some((event) => event.type === 'downstream-completed'), false);
    assert.equal((await call(base, '/health')).status, 200);
  }, { onObservation: (event) => events.push(event) });
});

test('客户端中途断开，模拟协作任务停止而不冒充完成', async () => {
  let outgoing;
  let observedCancel = false;
  await withServer(async (base) => {
    await new Promise((resolve) => {
      outgoing = request(base + '/downstream?delayMs=200&timeoutMs=400');
      outgoing.on('error', resolve);
      outgoing.end();
      setTimeout(() => { outgoing.destroy(); resolve(); }, 30);
    });
    for (let i = 0; i < 30 && !observedCancel; i += 1) await delay(10);
    assert.equal(observedCancel, true);
    assert.equal((await call(base, '/health')).status, 200);
  }, { onObservation: (event) => { if (event.type === 'client-cancelled') observedCancel = event.pendingTimerCleared; } });
});

test('I/O 等待允许同进程的 health 请求先完成', async () => {
  const events = [];
  let trigger;
  const started = new Promise((resolve) => { trigger = resolve; });
  await withServer(async (base) => {
    const work = call(base, '/work/io?delayMs=150');
    await Promise.race([started, delay(500).then(() => { throw new Error('没有启动 I/O'); })]);
    assert.equal((await call(base, '/health')).status, 200);
    assert.equal((await work).status, 200);
    assert.ok(events.indexOf('health') < events.indexOf('io-completed'));
  }, { onObservation: (event) => { events.push(event.type); if (event.type === 'io-started') trigger(); } });
});

test('有界 CPU 循环不会因 async 外壳变为并行', async () => {
  const events = [];
  let healthPromise;
  let currentBase;
  await withServer(async (base) => {
    currentBase = base;
    const result = await call(base, '/work/cpu?durationMs=40');
    assert.equal(result.status, 200);
    assert.equal((await healthPromise).status, 200);
    assert.ok(events.indexOf('cpu-completed') < events.indexOf('health'));
  }, { onObservation: (event) => {
    events.push(event.type);
    if (event.type === 'cpu-started') {
      // 服务端回调发生在同一事件循环，发送后续 HTTP 请求不意味着它立即被处理。
      healthPromise = call(currentBase, '/health');
    }
  } });
});

test('实验工作量必须有界，拒绝负数、无限工作与非整数', async () => {
  await withServer(async (base) => {
    for (const path of ['/work/cpu?durationMs=100000', '/work/cpu?durationMs=-1', '/work/io?delayMs=NaN', '/downstream?timeoutMs=1']) {
      assertSafeError(await call(base, path), 400, 'BAD_INPUT');
    }
  });
});
