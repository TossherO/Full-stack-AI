import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import supertest from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { createApp } from '../../src/app.js';
import { createPool, closePool, query } from '../../src/infrastructure/database.js';
import { assertReadyTestDatabase, cleanupDataFixtures, rememberSession } from '../data/fixtures.js';
import { hashPassword } from '../../src/infrastructure/password.js';
import { PgRepository } from '../../src/reference/pg-repository.js';
import { LearnerRepository } from '../../src/learner/repository.js';
import { testConfiguration } from '../helpers.js';
import { documentDto, noteDto, documentListDto } from '../../src/contracts/index.js';

const input = { title: '自造中文论文', sourceUrl: 'https://example.org/paper', tags: ['测试'], content: '不含真实个人或公司数据' };
type Run = ReturnType<typeof createApp>;
function cookies(response: { headers: Record<string, string | undefined> }): string {
  const value = response.headers['set-cookie'];
  if (!value) throw new Error('响应没有预期的会话Cookie');
  return value;
}
// 两种实现各自guard/随机fixture/精确清理，不reset、不依赖参考遗留数据。
const selected = process.env.BACKEND_TEST_IMPLEMENTATION;
if (selected && selected !== 'learner' && selected !== 'reference') throw new Error('数据库测试模式只能是learner/reference');
const implementations: ('learner' | 'reference')[] = selected === 'learner' ? ['learner'] : selected === 'reference' ? ['reference'] : ['learner', 'reference'];
for (const implementation of implementations) {
const aliceId = randomUUID(), bobId = randomUUID();
const usernames = { alice: `api_a_${aliceId}`, bob: `api_b_${bobId}` };
const sessions = new Set<string>();
describe(`${implementation} 真实PostgreSQL/持久会话接口`, () => {
  let pool: Pool; let migration: Pool; let run: Run; let config: ReturnType<typeof testConfiguration>; let dummyHash: string;
  const extra: Run[] = [];
  beforeAll(async () => {
    config = testConfiguration(); pool = createPool(config.databaseUrl); migration = createPool(config.migrationUrl);
    await assertReadyTestDatabase(migration);
    const passwordHash = await hashPassword(config.password); dummyHash = await hashPassword('dummy-account');
    await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)', [aliceId, usernames.alice, passwordHash, bobId, usernames.bob]);
    run = createApp({ repository: makeRepository(), pool, stage: 'pg', implementation,
      appOrigin: config.origin, sessionSecret: config.secret, dummyHash, loginLimit: 200 });
  });
  afterAll(async () => {
    try {
      for (const other of extra) await other.close(); if (run) await run.close();
      if (migration) await cleanupDataFixtures(migration, [aliceId, bobId], sessions);
    } finally { if (pool) await closePool(pool); if (migration) await closePool(migration); }
  });
  function makeRepository() { return implementation === 'reference' ? new PgRepository(pool) : new LearnerRepository(pool); }
  async function loggedIn(username = 'alice', target = run) {
    const client = supertest.agent(target.app);
    const anon = await client.get('/api/auth/csrf').expect(200);
    rememberSession(anon.headers, sessions);
    const login = await client.post('/api/auth/login').set('Origin', config.origin).set('X-CSRF-Token', anon.body.csrfToken)
      .send({ username: username === 'bob' ? usernames.bob : usernames.alice, password: config.password }).expect(200);
    rememberSession(login.headers, sessions);
    const token = login.body.csrfToken as string;
    const write = (method: 'post' | 'patch' | 'delete', path: string) => client[method](path).set('Origin', config.origin).set('X-CSRF-Token', token);
    return { client, login, anon, token, write };
  }
  it('live/ready与未登录401', async () => {
    await supertest(run.app).get('/api/health/live').expect(200);
    expect((await supertest(run.app).get('/api/health/ready').expect(200)).body.persistent).toBe(true);
    await supertest(run.app).get('/api/documents').expect(401);
    await supertest(run.app).get('/api/auth/me').expect(401);
  });
  it('用户名与密码错误统一失败', async () => {
    const client = supertest.agent(run.app); const anon = await client.get('/api/auth/csrf'); rememberSession(anon.headers, sessions);
    const token = anon.body.csrfToken;
    const login = (username: string) => client.post('/api/auth/login').set('Origin', config.origin).set('X-CSRF-Token', token).send({ username, password: 'incorrect' });
    const first = await login(usernames.alice).expect(401); const second = await login(`unknown_${randomUUID()}`).expect(401);
    expect(first.body.error.code).toBe(second.body.error.code); expect(first.body.error.message).toBe(second.body.error.message);
  });
  it('登录更新SID/token，旧匿名Cookie不恢复身份', async () => {
    const session = await loggedIn();
    const before = cookies(session.anon); const after = cookies(session.login);
    expect(after).not.toEqual(before); expect(session.token).not.toBe(session.anon.body.csrfToken);
    await supertest(run.app).get('/api/auth/me').set('Cookie', before).expect(401);
    await session.client.post('/api/documents').set('Origin', config.origin).set('X-CSRF-Token', session.anon.body.csrfToken).send(input).expect(403);
    expect((await session.client.get('/api/auth/me').expect(200)).body.user).toEqual({ id: aliceId, username: usernames.alice });
  });
  it('文档创建详情修改与DTO合同', async () => {
    const user = await loggedIn();
    const created = (await user.write('post', '/api/documents').send(input).expect(201)).body;
    expect(documentDto.safeParse(created).success).toBe(true); expect(created.ownerId).toBe(aliceId);
    expect((await user.client.get(`/api/documents/${created.id}`).expect(200)).body).toEqual(created);
    expect((await user.write('patch', `/api/documents/${created.id}`).send({ title: '新标题' }).expect(200)).body.title).toBe('新标题');
  });
  it('分页合同有界且列表只属于当前用户', async () => {
    const user = await loggedIn('bob');
    const response = await user.client.get('/api/documents?limit=1&offset=0').expect(200);
    expect(documentListDto.safeParse(response.body).success).toBe(true); expect(response.body.items).toEqual([]);
    await user.client.get('/api/documents?offset=-1').expect(400);
    await user.client.get('/api/documents?sort=title').expect(400);
  });
  it('非法JSON/未知owner/ID/空PATCH拒绝', async () => {
    const user = await loggedIn();
    await user.write('post', '/api/documents').send({ ...input, ownerId: bobId }).expect(400);
    await user.write('post', '/api/documents').set('Content-Type', 'application/json').send('{broken').expect(400);
    await user.client.get('/api/documents/not-id').expect(400);
    await user.write('patch', `/api/documents/${randomUUID()}`).send({}).expect(400);
    await user.write('post', '/api/documents').send({ ...input, title: '   ' }).expect(400);
  });
  it('输入大小/Content-Type与无bodyDELETE规则', async () => {
    const user = await loggedIn();
    await user.write('post', '/api/documents').send({ ...input, content: 'x'.repeat(18000) }).expect(413);
    await user.write('post', '/api/documents').set('Content-Type', 'text/plain').send('hello').expect(415);
    await user.write('delete', `/api/documents/${randomUUID()}`).send({ extra: 1 }).expect(400);
  });
  it('不存在与跨用户资料读写统一404', async () => {
    const a = await loggedIn(); const b = await loggedIn('bob');
    const doc = (await a.write('post', '/api/documents').send(input)).body;
    await b.client.get(`/api/documents/${doc.id}`).expect(404);
    await b.write('patch', `/api/documents/${doc.id}`).send({ title: '恶意修改' }).expect(404);
    await b.write('delete', `/api/documents/${doc.id}`).expect(404);
    await b.client.get(`/api/documents/${randomUUID()}`).expect(404);
  });
  it('笔记CRUD继承资料权限', async () => {
    const a = await loggedIn(); const b = await loggedIn('bob');
    const doc = (await a.write('post', '/api/documents').send(input)).body;
    const note = (await a.write('post', `/api/documents/${doc.id}/notes`).send({ text: '笔记' }).expect(201)).body;
    expect(noteDto.safeParse(note).success).toBe(true);
    await b.client.get(`/api/documents/${doc.id}/notes`).expect(404);
    await b.write('post', `/api/documents/${doc.id}/notes`).send({ text: '越权' }).expect(404);
    await b.client.get(`/api/notes/${note.id}`).expect(404);
    await b.write('patch', `/api/notes/${note.id}`).send({ text: '越权' }).expect(404);
    await b.write('delete', `/api/notes/${note.id}`).expect(404);
    await a.write('patch', `/api/notes/${note.id}`).send({ text: '正常修改' }).expect(200);
    await a.write('patch', `/api/notes/${note.id}`).send({ text: '移动', documentId: randomUUID() }).expect(400);
  });
  it('关联/RESTRICT约束，删除笔记后才能删除资料', async () => {
    const a = await loggedIn(); const doc = (await a.write('post', '/api/documents').send(input)).body;
    const note = (await a.write('post', `/api/documents/${doc.id}/notes`).send({ text: '不能隐式丢失' })).body;
    await a.write('delete', `/api/documents/${doc.id}`).expect(409);
    await a.write('delete', `/api/notes/${note.id}`).expect(204);
    expect((await a.write('delete', `/api/documents/${doc.id}`).expect(204)).text).toBe('');
    await a.write('post', `/api/documents/${randomUUID()}/notes`).send({ text: '悬空' }).expect(404);
  });
  it('SQL注入式文本是值，表仍可查询', async () => {
    const a = await loggedIn(); const title = "'; DROP TABLE users; --";
    const doc = (await a.write('post', '/api/documents').send({ ...input, title }).expect(201)).body;
    expect((await a.client.get(`/api/documents/${doc.id}`)).body.title).toBe(title);
    expect(Number((await pool.query('SELECT count(*) FROM users WHERE id=ANY($1::uuid[])', [[aliceId, bobId]])).rows[0].count)).toBe(2);
  });
  it('CSRF/来源缺失、错误、null均拒绝，正确写入可用', async () => {
    const a = await loggedIn();
    await a.client.post('/api/documents').set('Origin', config.origin).send(input).expect(403);
    await a.client.post('/api/documents').set('Origin', config.origin).set('X-CSRF-Token', 'wrong').send(input).expect(403);
    for (const origin of ['null', 'http://evil.example']) await a.client.post('/api/documents').set('Origin', origin).set('X-CSRF-Token', a.token).send(input).expect(403);
    await a.client.post('/api/documents').set('X-CSRF-Token', a.token).send(input).expect(403);
  });
  it('退出受CSRF保护，退出后旧Cookie失效', async () => {
    const a = await loggedIn(); const oldCookie = cookies(a.login);
    await a.client.post('/api/auth/logout').set('Origin', config.origin).expect(403);
    await a.write('post', '/api/auth/logout').expect(204);
    await a.client.get('/api/auth/me').expect(401);
    await supertest(run.app).get('/api/auth/me').set('Cookie', oldCookie).expect(401);
  });
  it('数据库到期记录即使未prune也不能恢复', async () => {
    const a = await loggedIn('bob');
    await migration.query("UPDATE session SET expire=now()-interval '1 minute' WHERE sess->'passport'->>'user'=$1", [bobId]);
    await a.client.get('/api/auth/me').expect(401);
  });
  it('绝对8小时与异常authIssuedAt拒绝', async () => {
    for (const value of [Date.now() - 9 * 3600000, 'corrupt']) {
      const a = await loggedIn('bob');
      await migration.query("UPDATE session SET sess=jsonb_set(sess::jsonb,'{authIssuedAt}',$1::jsonb)::json WHERE sess->'passport'->>'user'=$2", [JSON.stringify(value), bobId]);
      await a.client.get('/api/auth/me').expect(401);
    }
  });
  it('应用重建后数据和持久会话仍可恢复', async () => {
    const a = await loggedIn(); const doc = (await a.write('post', '/api/documents').send(input)).body;
    const restarted = createApp({ repository: makeRepository(), pool, stage: 'pg', implementation,
      sessionSecret: config.secret, appOrigin: config.origin, dummyHash }); extra.push(restarted);
    const oldCookie = cookies(a.login);
    await supertest(restarted.app).get('/api/auth/me').set('Cookie', oldCookie).expect(200);
    const response = await supertest(restarted.app).get(`/api/documents/${doc.id}`).set('Cookie', oldCookie).expect(200);
    expect(response.body.title).toBe(doc.title);
  });
  it('账号/IP限流返回429（独立limiter不污染其他用例）', async () => {
    const limited = createApp({ repository: makeRepository(), pool, stage: 'pg', implementation,
      sessionSecret: config.secret, appOrigin: config.origin, dummyHash, loginLimit: 1 }); extra.push(limited);
    const client = supertest.agent(limited.app); const anon = await client.get('/api/auth/csrf'); rememberSession(anon.headers, sessions);
    const token = anon.body.csrfToken;
    const post = () => client.post('/api/auth/login').set('Origin', config.origin).set('X-CSRF-Token', token).send({ username: usernames.alice, password: 'wrong' });
    await post().expect(401); await post().expect(429);
  });
  it('错误requestId可追踪且不暴露SQL/密码/堆栈', async () => {
    const a = await loggedIn(); const failed = await a.client.get('/api/documents/not-id').expect(400);
    expect(failed.body.error.requestId).toBe(failed.headers['x-request-id']);
    expect(JSON.stringify(failed.body)).not.toMatch(/password|SELECT|stack|\.local/);
    expect(failed.headers['cache-control']).toBe('no-store');
  });
  it('连接失败live仍200/ready503，不无限等待', async () => {
    const unreachable = createPool('postgresql://unreachable:dummy@127.0.0.1:15439/missing');
    const failed = createApp({ repository: new PgRepository(unreachable), pool: unreachable, stage: 'pg', implementation,
      sessionSecret: config.secret, appOrigin: config.origin, dummyHash });
    try {
      await supertest(failed.app).get('/api/health/live').set('Cookie', 'researchdesk.reference.sid=invalid').expect(200);
      await supertest(failed.app).get('/api/health/ready').expect(503);
    } finally { await failed.close(); await closePool(unreachable); }
  });
  it('服务器语句超时后连接可用，池等待也有界', async () => {
    await expect(query(pool, 'SELECT pg_sleep(2)')).rejects.toMatchObject({ code: '57014' });
    expect((await query(pool, 'SELECT 1 AS ok')).rows[0]?.ok).toBe(1);
    const clients = []; try {
      for (let index = 0; index < 5; index++) clients.push(await pool.connect());
      await expect(query(pool, 'SELECT 1')).rejects.toBeDefined();
    } finally { for (const client of clients) client.release(); }
    expect((await query(pool, 'SELECT 1 AS ok')).rows[0]?.ok).toBe(1);
    expect(run.metrics.activeTimers).toBe(0);
  });
});
}
