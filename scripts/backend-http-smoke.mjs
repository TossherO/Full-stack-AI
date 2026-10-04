import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

// 真实进程重启与Vite代理测试，不是浏览器自动化。只操作测试库与自己的子进程。
const root = fileURLToPath(new URL('../', import.meta.url));
const backend = resolve(root, 'projects/researchdesk/backend');
const frontend = resolve(root, 'projects/researchdesk/frontend');
const config = parseEnv(readFileSync(resolve(root, 'environments/backend/.env.test'), 'utf8'));
const own = new Set();
const delay = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms));
function start(cwd, args, env = {}) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.output = '';
  child.stdout.on('data', chunk => { child.output = (child.output + String(chunk)).slice(-2000); });
  child.diagnostic = '';
  child.stderr.on('data', chunk => { child.diagnostic = (child.diagnostic + String(chunk)).slice(-1500); });
  child.done = new Promise(resolveDone => { child.once('exit', resolveDone); child.once('error', resolveDone); });
  own.add(child); return child;
}
async function stop(child) {
  if (!child) return;
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  const killed = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }, 6500);
  let deadline;
  try {
    await Promise.race([child.done, new Promise((_resolve, reject) => {
      deadline = setTimeout(() => reject(new Error('自己的子进程未在9秒内结束，需要检查该PID；不结束其他服务')), 9000);
    })]);
  } finally { clearTimeout(killed); clearTimeout(deadline); }
  own.delete(child);
}
async function ready(child, url) {
  for (let index = 0; index < 60; index++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('本项目子进程启动失败，可能端口占用；不终止占用者');
    // 先确认自己的子进程报告绑定成功，不能把占用同端口的其他服务当测试目标。
    const bound = url.includes(':3001/') ? child.output.includes('ResearchDesk reference/pg: http://127.0.0.1:3001')
      : child.output.includes(url.includes(':4173/') ? ':4173/' : ':5173/');
    try { if (bound && (await fetch(url, { signal: AbortSignal.timeout(600) })).ok) return; } catch {}
    await delay(100);
  }
  throw new Error('本项目子进程未在有限时间内就绪');
}
let cookie = ''; let token = '';
async function request(base, path, method = 'GET', data, origin = 'http://127.0.0.1:5173') {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (method !== 'GET') { headers.Origin = origin; headers['X-CSRF-Token'] = token; }
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${path}`, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(6000) });
  const setCookie = response.headers.getSetCookie(); if (setCookie.length) cookie = setCookie.map(value => value.split(';')[0]).join('; ');
  const result = response.status === 204 ? undefined : await response.json();
  if (result?.csrfToken) token = result.csrfToken;
  return { status: response.status, result };
}
let api; let vite; let preview; let createdId;
function apiStart(origin) { return start(backend, ['dist/src/server.js', '--reference', '--test-env'], { APP_ORIGIN: origin }); }
try {
  api = apiStart('http://127.0.0.1:5173'); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  vite = start(frontend, ['node_modules/vite/bin/vite.js'], { VITE_BACKEND_MODE: 'reference' });
  await ready(vite, 'http://127.0.0.1:5173/integration-reference.html');
  const base = 'http://127.0.0.1:5173';
  assert.equal((await request(base, '/api/auth/csrf')).status, 200);
  assert.equal((await request(base, '/api/auth/login', 'POST', { username: 'alice', password: config.BACKEND_SEED_PASSWORD })).status, 200);
  const doc = await request(base, '/api/documents', 'POST', { title: '进程重启测试自造资料', sourceUrl: 'https://example.org', tags: [], content: '可删除的测试记录' });
  assert.equal(doc.status, 201); createdId = doc.result.id;
  await stop(api); api = apiStart('http://127.0.0.1:5173'); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  assert.equal((await request(base, '/api/auth/me')).status, 200);
  assert.equal((await request(base, `/api/documents/${createdId}`)).status, 200);
  assert.equal((await request(base, `/api/documents/${createdId}`, 'DELETE')).status, 204); createdId = undefined;
  await stop(vite); vite = undefined; await stop(api);
  api = apiStart('http://127.0.0.1:4173'); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  preview = start(frontend, ['node_modules/vite/bin/vite.js', 'preview'], { VITE_BACKEND_MODE: 'reference' });
  await ready(preview, 'http://127.0.0.1:4173/integration-reference.html');
  assert.equal((await request('http://127.0.0.1:4173', '/api/auth/me')).status, 200);
  assert.equal((await request('http://127.0.0.1:4173', '/api/auth/logout', 'POST', undefined, 'http://127.0.0.1:4173')).status, 204);
  assert.equal((await request('http://127.0.0.1:4173', '/api/auth/me')).status, 401);
  console.info('真实API进程重启、PG持久资料/会话、Vite dev/preview代理、退出失效：通过（非真实浏览器验收）');
} finally {
  if (createdId && api?.exitCode === null) {
    try { await request('http://127.0.0.1:3001', `/api/documents/${createdId}`, 'DELETE'); } catch {}
  }
  for (const child of [...own]) await stop(child);
}
