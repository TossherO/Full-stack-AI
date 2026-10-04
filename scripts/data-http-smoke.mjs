import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

// 显式重置专用 test 库。真实 API/Vite/dispatcher/worker 进程；不是浏览器自动化。
// 故障注入只结束本次 spawn 的子进程；Redis控制器另行核验本项目目录/PID/端口。
const root = fileURLToPath(new URL('../', import.meta.url));
const backend = resolve(root, 'projects/researchdesk/backend');
const frontend = resolve(root, 'projects/researchdesk/frontend');
const moduleAt = name => import(pathToFileURL(resolve(backend, 'dist/src', name)).href);
const { createPool } = await moduleAt('infrastructure/database.js');
const { assertTestDatabase, migrateDatabase, resetTestDatabase } = await moduleAt('infrastructure/migrations.js');
const { hashPassword } = await moduleAt('infrastructure/password.js');
const { loadDataEnvironment } = await moduleAt('data/infrastructure/runtime.js');
const { createProducer } = await moduleAt('data/infrastructure/queue.js');
const { ReferenceDataRepository } = await moduleAt('data/reference/repository.js');
const { processText } = await moduleAt('data/infrastructure/processor.js');
const environment = await loadDataEnvironment('test');
const configuration = parseEnv(readFileSync(resolve(root, 'environments/backend/.env.test'), 'utf8'));
const pool = createPool(environment.databaseUrl), migration = createPool(configuration.MIGRATION_DATABASE_URL);
const repository = new ReferenceDataRepository(pool);
const owner = randomUUID(), other = randomUUID(), queueName = `test-process-${randomUUID()}`;
const own = new Set(), sessions = new Set(), accepted = [];
const delay = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let api, vite, preview, dispatcher, worker, producer;
let cacheStopped = false, queueStopped = false, fixturesCreated = false;

function start(cwd, args, env = {}) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  child.output = ''; child.messages = [];
  // 输出留在内存，不打印 cookies、配置或进程内部错误。
  child.stdout.on('data', chunk => { child.output = (child.output + String(chunk)).slice(-4000); });
  child.stderr.on('data', () => {});
  child.on('message', message => child.messages.push(message));
  child.done = new Promise(done => { child.once('exit', done); child.once('error', done); });
  own.add(child); return child;
}
async function stop(child, crash = false) {
  if (!child) return;
  if (child.exitCode === null && child.signalCode === null) child.kill(crash ? 'SIGKILL' : 'SIGTERM');
  const forced = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }, 6500);
  let deadline;
  try { await Promise.race([child.done, new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('本次子进程未在9秒内结束')), 9000); })]); }
  finally { clearTimeout(forced); clearTimeout(deadline); own.delete(child); }
}
async function eventually(check, milliseconds = 10000) {
  const deadline = Date.now() + milliseconds;
  do { if (await check()) return; await delay(50); } while (Date.now() < deadline);
  throw new Error('有界等待未达到预期状态');
}
async function ready(child, url) {
  await eventually(async () => {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('自己的服务启动失败；不结束端口占用者');
    const bound = url.includes(':3001/') ? child.output.includes('ResearchDesk reference/pg: http://127.0.0.1:3001')
      : child.output.includes(url.includes(':4173/') ? ':4173/' : ':5173/');
    if (!bound) return false;
    try { return (await fetch(url, { signal: AbortSignal.timeout(600) })).ok; } catch { return false; }
  });
}
async function ipc(child, type, stage) {
  await eventually(async () => {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('自己的任务子进程提前退出');
    return child.messages.some(message => message?.type === type && (!stage || message.stage === stage));
  });
  return child.messages.find(message => message?.type === type && (!stage || message.stage === stage));
}
function startApi(origin) { return start(backend, ['dist/src/server.js', '--data', '--reference', '--test-env'], { APP_ORIGIN: origin }); }
function startTask(component, stage) {
  return start(backend, [`dist/src/data/${component}.js`, '--reference', '--test-env'],
    { DATA_TEST_QUEUE_NAME: queueName, DATA_TEST_CHECKPOINT: stage ?? '' });
}
async function redisControl(command, kind) {
  const child = start(root, ['environments/data/native-redis-control.mjs', command, 'test', kind]);
  await child.done; own.delete(child);
  assert.equal(child.exitCode, 0, `专用 test-${kind} 控制命令失败`);
}
function client() {
  let cookie = '', token = '';
  return async (base, path, method = 'GET', data, key, origin = 'http://127.0.0.1:5173') => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (method !== 'GET') { headers.Origin = origin; headers['X-CSRF-Token'] = token; }
    if (key) headers['Idempotency-Key'] = key;
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${base}${path}`, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(6000) });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) {
      cookie = cookies.map(value => value.split(';')[0]).join('; ');
      for (const value of cookies) {
        const signed = decodeURIComponent(value.split(';')[0].slice(value.indexOf('=') + 1));
        if (signed.startsWith('s:')) sessions.add(signed.slice(2, signed.lastIndexOf('.')));
      }
    }
    const result = response.status === 204 ? undefined : await response.json();
    if (result?.csrfToken) token = result.csrfToken;
    return { status: response.status, result };
  };
}
const request = client(), second = client(), base = 'http://127.0.0.1:5173';
const password = 'Synthetic-Smoke-2026!';
const input = suffix => ({ title: `进程验收-${suffix}`, sourceUrl: 'https://example.invalid/data-smoke', tags: ['自造'], content: 'one two\nthree\n\n中文段落' });
async function importOne(suffix) {
  const response = await request(base, '/api/data/v1/imports', 'POST', input(suffix), `smoke_${randomUUID()}`);
  assert.equal(response.status, 202); accepted.push(response.result); return response.result;
}
async function assertResult(item) {
  await eventually(async () => (await repository.getTask(owner, item.taskId))?.status === 'succeeded');
  const response = await request(base, `/api/data/v1/tasks/${item.taskId}/result`);
  assert.equal(response.status, 200); assert.deepEqual(response.result.stats, processText(input('').content));
  assert.equal((await pool.query('SELECT count(*)::int n FROM processing_results WHERE task_id=$1', [item.taskId])).rows[0].n, 1);
}
try {
  console.info('开始：明确重置并使用专用 test 库；不操作 dev。');
  await assertTestDatabase(migration); await migrateDatabase(migration); await resetTestDatabase(migration);
  const hash = await hashPassword(password);
  await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)',
    [owner, `smoke_a_${owner.slice(0, 8)}`, hash, other, `smoke_b_${other.slice(0, 8)}`]); fixturesCreated = true;
  api = startApi(base); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  vite = start(frontend, ['node_modules/vite/bin/vite.js'], { VITE_BACKEND_MODE: 'reference' });
  await ready(vite, `${base}/data-reference.html`);
  assert.equal((await request(base, '/api/auth/csrf')).status, 200);
  assert.equal((await request(base, '/api/auth/login', 'POST', { username: `smoke_a_${owner.slice(0, 8)}`, password })).status, 200);
  // 登录会旋转 session，重新取得 token；不沿用匿名 token。
  assert.equal((await request(base, '/api/auth/csrf')).status, 200);
  assert.equal((await second(base, '/api/auth/csrf')).status, 200);
  assert.equal((await second(base, '/api/auth/login', 'POST', { username: `smoke_b_${other.slice(0, 8)}`, password })).status, 200);
  assert.equal((await second(base, '/api/auth/csrf')).status, 200);
  const first = await importOne('持久性');
  assert.equal((await second(base, `/api/data/v1/documents/${first.documentId}`)).status, 404);
  assert.equal((await second(base, `/api/data/v1/tasks/${first.taskId}`)).status, 404);
  assert.equal((await request(base, `/api/data/v1/tasks/${first.taskId}/result`)).status, 409);
  const repeatKey = `smoke_${randomUUID()}`;
  const original = await request(base, `/api/data/v1/documents/${first.documentId}/tasks`, 'POST', { expectedVersion: 1 }, repeatKey);
  assert.equal(original.status, 202); assert.equal(original.result.taskId, first.taskId);
  assert.deepEqual((await request(base, `/api/data/v1/documents/${first.documentId}/tasks`, 'POST', { expectedVersion: 1 }, repeatKey)).result, original.result);
  const edited = await request(base, `/api/data/v1/documents/${first.documentId}`, 'PATCH', { expectedVersion: 1, title: '版本二' });
  assert.equal(edited.status, 200); assert.equal(edited.result.version, 2);
  assert.equal((await request(base, `/api/data/v1/documents/${first.documentId}`, 'PATCH', { expectedVersion: 1, title: '迟到编辑' })).status, 409);
  const note = await request(base, `/api/documents/${first.documentId}/notes`, 'POST', { text: '自造并发笔记' });
  assert.equal(note.status, 201);
  const noteEdit = await request(base, `/api/data/v1/notes/${note.result.id}`, 'PATCH', { expectedVersion: 1, text: '版本二笔记' });
  assert.equal(noteEdit.status, 200); assert.equal(noteEdit.result.version, 2);
  assert.equal((await request(base, `/api/data/v1/notes/${note.result.id}`, 'PATCH', { expectedVersion: 1, text: '迟到笔记' })).status, 409);
  // 旧 DTO 不加 version，但旧更新也必须推动新版本。
  const oldEdit = await request(base, `/api/documents/${first.documentId}`, 'PATCH', { title: '旧API更新' });
  assert.equal(oldEdit.status, 200); assert.equal('version' in oldEdit.result, false);
  assert.equal((await request(base, `/api/data/v1/documents/${first.documentId}`)).result.version, 3);
  await stop(api); api = startApi(base); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  assert.equal((await request(base, '/api/auth/me')).status, 200);
  assert.equal((await request(base, `/api/data/v1/tasks/${first.taskId}`)).result.status, 'pending');
  await redisControl('stop', 'cache'); cacheStopped = true;
  const fallback = await request(base, `/api/data/v1/documents/${first.documentId}`);
  assert.equal(fallback.status, 200); assert.equal(fallback.result.version, 3);
  await redisControl('start', 'cache'); cacheStopped = false;
  await redisControl('stop', 'queue'); queueStopped = true;
  const queuedOffline = await importOne('队列停机');
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  await delay(2200);
  assert.equal((await repository.getTask(owner, queuedOffline.taskId)).status, 'pending');
  assert.equal((await repository.getTask(owner, queuedOffline.taskId)).attempt, 0);
  await redisControl('start', 'queue'); queueStopped = false;
  worker = startTask('worker'); await ipc(worker, 'ready');
  await assertResult(first); await assertResult(queuedOffline);
  await stop(worker); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  console.info('通过：同源dev代理、CAS/owner、旧API版本兼容、API重启/会话持久、真实cache停机回退、queue停机受理与补发。');
  producer = await createProducer(environment.queueUrl, 'test', 'reference', queueName);
  // 崩溃窗口一：入队成功、PG标记前退出，稳定 jobId 复用。
  const enqueued = await importOne('入队后退出');
  dispatcher = startTask('dispatcher', 'after-enqueue');
  const point = await ipc(dispatcher, 'checkpoint', 'after-enqueue'); assert.equal(point.taskId, enqueued.taskId);
  await stop(dispatcher, true); dispatcher = undefined;
  assert.equal((await repository.getTask(owner, enqueued.taskId)).dispatchState, 'dispatching');
  await migration.query("UPDATE processing_tasks SET dispatch_lease_at=clock_timestamp()-interval '1 minute' WHERE id=$1", [enqueued.taskId]);
  await repository.recover();
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  worker = startTask('worker'); await ipc(worker, 'ready'); await assertResult(enqueued);
  assert.equal((await repository.getTask(owner, enqueued.taskId)).dispatchGeneration, 1);
  await stop(worker); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  // 崩溃窗口二：取得执行租约后退出。租约过期再派发，不接纳旧token。
  const claimed = await importOne('执行中退出');
  worker = startTask('worker', 'claimed'); await ipc(worker, 'ready');
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  assert.equal((await ipc(worker, 'checkpoint', 'claimed')).taskId, claimed.taskId);
  await stop(worker, true); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  await migration.query("UPDATE processing_tasks SET execution_lease_at=clock_timestamp()-interval '1 minute' WHERE id=$1", [claimed.taskId]);
  await repository.recover();
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  worker = startTask('worker'); await ipc(worker, 'ready'); await assertResult(claimed);
  assert.equal((await repository.getTask(owner, claimed.taskId)).attempt, 2);
  await stop(worker); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  // 崩溃窗口三：结果已提交、BullMQ确认前退出。显式重投同一payload验证业务幂等。
  const committed = await importOne('提交后退出');
  worker = startTask('worker', 'after-result'); await ipc(worker, 'ready');
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  assert.equal((await ipc(worker, 'checkpoint', 'after-result')).taskId, committed.taskId);
  await stop(worker, true); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  await assertResult(committed);
  const replayId = `redelivery-${randomUUID()}`;
  await producer.queue.add('text-statistics', { taskId: committed.taskId, generation: 1 }, { jobId: replayId });
  worker = startTask('worker'); await ipc(worker, 'ready');
  await eventually(async () => (await (await producer.queue.getJob(replayId))?.getState()) === 'completed');
  await assertResult(committed); assert.equal((await repository.getTask(owner, committed.taskId)).attempt, 1);
  await stop(worker); worker = undefined;
  console.info('通过：三个真实 SIGKILL 故障窗口、派发/执行租约恢复、提交后再次投递只有一份业务结果（不承诺exactly-once）。');
  // 正常关闭也要能取消冻结，不用SIGKILL兜底冒充SIGTERM成功。
  const cancelled = await importOne('正常关闭冻结');
  worker = startTask('worker', 'claimed'); await ipc(worker, 'ready');
  dispatcher = startTask('dispatcher'); await ipc(dispatcher, 'ready');
  assert.equal((await ipc(worker, 'checkpoint', 'claimed')).taskId, cancelled.taskId);
  const closingWorker = worker, shutdownStarted = Date.now();
  await stop(closingWorker); worker = undefined;
  assert.equal(closingWorker.exitCode, 0); assert.equal(closingWorker.signalCode, null);
  assert.ok(Date.now() - shutdownStarted < 6000, 'SIGTERM正常退出不得依赖控制器SIGKILL兜底');
  worker = startTask('worker'); await ipc(worker, 'ready'); await assertResult(cancelled);
  await stop(worker); worker = undefined; await stop(dispatcher); dispatcher = undefined;
  console.info('通过：冻结中的worker收到SIGTERM后取消等待/心跳、正常exit0，持久任务恢复完成。');
  await stop(vite); vite = undefined; await stop(api);
  api = startApi('http://127.0.0.1:4173'); await ready(api, 'http://127.0.0.1:3001/api/health/ready');
  preview = start(frontend, ['node_modules/vite/bin/vite.js', 'preview'], { VITE_BACKEND_MODE: 'reference' });
  await ready(preview, 'http://127.0.0.1:4173/data-reference.html');
  assert.equal((await request('http://127.0.0.1:4173', `/api/data/v1/tasks/${committed.taskId}/result`)).status, 200);
  assert.equal((await request('http://127.0.0.1:4173', '/api/auth/logout', 'POST', undefined, undefined, 'http://127.0.0.1:4173')).status, 204);
  assert.equal((await request('http://127.0.0.1:4173', '/api/data/v1/documents')).status, 401);
  console.info('通过：preview同源代理、退出失效；尚未真实Edge验收。');
} finally {
  for (const child of [...own]) await stop(child);
  if (cacheStopped) await redisControl('start', 'cache');
  if (queueStopped) await redisControl('start', 'queue');
  if (producer) {
    // 仅显式test环境、本次随机命名队列，全部自己的worker已停止。
    assert.match(queueName, /^test-process-[a-f0-9-]{36}$/);
    try { await producer.queue.obliterate({ force: true }); } finally { await producer.close(); }
  }
  if (fixturesCreated) {
    await assertTestDatabase(migration);
    await migration.query('DELETE FROM session WHERE sid=ANY($1::text[]) OR sess->\'passport\'->>\'user\'=ANY($2::text[])', [[...sessions], [owner, other]]);
    await migration.query('DELETE FROM data_requests WHERE owner_id=ANY($1::uuid[])', [[owner, other]]);
    await migration.query('DELETE FROM processing_results WHERE task_id IN (SELECT id FROM processing_tasks WHERE owner_id=ANY($1::uuid[]))', [[owner, other]]);
    await migration.query('DELETE FROM processing_tasks WHERE owner_id=ANY($1::uuid[])', [[owner, other]]);
    await migration.query('DELETE FROM notes WHERE document_id IN (SELECT id FROM documents WHERE owner_id=ANY($1::uuid[]))', [[owner, other]]);
    await migration.query('DELETE FROM documents WHERE owner_id=ANY($1::uuid[])', [[owner, other]]);
    await migration.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[owner, other]]);
  }
  await pool.end(); await migration.end();
}
