import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';

export const MAX_BODY_BYTES = 16 * 1024;

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function send(res, status, payload, requestId) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'x-request-id': requestId,
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function boundedInteger(searchParams, name, fallback, min, max) {
  const raw = searchParams.get(name);
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) throw new HttpError(400, 'BAD_INPUT', `${name} 必须是整数`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new HttpError(400, 'BAD_INPUT', `${name} 超出实验范围`);
  }
  return value;
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    // 仅排空而不收集未接受的正文，避免为未知类型分配无界内存。
    req.resume();
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请发送 application/json');
  }
  return await new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      reject(error);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        fail(new HttpError(413, 'BODY_TOO_LARGE', '正文超过 16KiB'));
        // 不 destroy 输入 socket：此处仍要让客户端收到结构化 413。
        req.resume();
      } else chunks.push(chunk);
    });
    req.once('aborted', () => fail(new HttpError(400, 'REQUEST_ABORTED', '请求正文未完成')));
    req.once('error', fail);
    req.once('end', () => {
      if (settled) return;
      settled = true;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (body === null || Array.isArray(body) || typeof body !== 'object') {
          reject(new HttpError(400, 'BAD_INPUT', '正文必须是 JSON 对象'));
        } else resolve(body);
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', 'JSON 格式不合法'));
      }
    });
  });
}

async function cooperativeWait(req, res, ms, timeoutMs, observe) {
  const controller = new AbortController();
  let reason;
  const cancel = () => {
    // res.close 也可能在正常响应结束后触发；只有未结束的响应才算断开。
    if (res.writableEnded || controller.signal.aborted) return;
    reason = 'client-cancelled';
    controller.abort();
  };
  res.once('close', cancel);
  const deadline = timeoutMs === undefined ? undefined : setTimeout(() => {
    reason = 'deadline-exceeded';
    controller.abort();
  }, timeoutMs);
  observe({ type: 'downstream-started', delayMs: ms });
  try {
    await delay(ms, undefined, { signal: controller.signal });
    observe({ type: 'downstream-completed' });
    return true;
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
    observe({ type: reason, pendingTimerCleared: true });
    if (reason === 'deadline-exceeded') {
      throw new HttpError(504, 'DOWNSTREAM_TIMEOUT', '模拟下游超过期限');
    }
    return false;
  } finally {
    if (deadline !== undefined) clearTimeout(deadline);
    res.removeListener('close', cancel);
  }
}

export function createLabServer(options = {}) {
  const onObservation = options.onObservation ?? (() => {});
  const server = createServer((req, res) => {
    const requestId = randomUUID();
    const observe = (event) => onObservation({ ...event, requestId });
    res.once('finish', () => observe({ type: 'request-finished', status: res.statusCode }));
    const context = { ...options, observe, requestId };
    void handleRequest(req, res, context).catch((error) => {
      const expected = error instanceof HttpError;
      send(res, expected ? error.status : 500, { error: {
        code: expected ? error.code : 'INTERNAL_ERROR',
        message: expected ? error.message : '请求处理失败',
        requestId,
      } }, requestId);
    });
  });
  server.requestTimeout = 2_000;
  server.headersTimeout = 1_000;
  server.keepAliveTimeout = 500;
  return server;
}

async function handleRequest(req, res, { observe, requestId, downstreamDelayMs = 120, downstreamTimeoutMs = 40 }) {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const route = `${req.method} ${url.pathname}`;
  if (route === 'GET /health') {
    observe({ type: 'health' });
    send(res, 200, { ok: true }, requestId);
  } else if (route === 'POST /echo') {
    send(res, 200, { data: await readJson(req) }, requestId);
  } else if (route === 'GET /downstream') {
    const ms = boundedInteger(url.searchParams, 'delayMs', downstreamDelayMs, 0, 500);
    const timeout = boundedInteger(url.searchParams, 'timeoutMs', downstreamTimeoutMs, 5, 500);
    if (await cooperativeWait(req, res, ms, timeout, observe)) {
      send(res, 200, { result: 'simulated-downstream', delayMs: ms }, requestId);
    }
  } else if (route === 'GET /work/io') {
    const ms = boundedInteger(url.searchParams, 'delayMs', 100, 5, 200);
    observe({ type: 'io-started' });
    if (await cooperativeWait(req, res, ms, undefined, observe)) {
      observe({ type: 'io-completed' });
      send(res, 200, { kind: 'io', delayMs: ms }, requestId);
    }
  } else if (route === 'GET /work/cpu') {
    const ms = boundedInteger(url.searchParams, 'durationMs', 40, 5, 120);
    observe({ type: 'cpu-started' });
    const started = performance.now();
    // 故意的教学阻塞：固定上限，不能用于生产，也不能让用户无限指定工作量。
    while (performance.now() - started < ms) { /* bounded busy work */ }
    observe({ type: 'cpu-completed' });
    send(res, 200, { kind: 'cpu', durationMs: ms }, requestId);
  } else {
    throw new HttpError(404, 'NOT_FOUND', '没有这个实验路由');
  }
}
