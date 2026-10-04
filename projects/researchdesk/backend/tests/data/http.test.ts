import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/infrastructure/database.js';
import { assertReadyTestDatabase, cleanupDataFixtures, rememberSession } from './fixtures.js';
import { hashPassword } from '../../src/infrastructure/password.js';
import { testConfiguration } from '../helpers.js';
import { PgRepository } from '../../src/reference/pg-repository.js';
import { LearnerRepository } from '../../src/learner/repository.js';
import { PgIdentityReader } from '../../src/data/infrastructure/identity.js';
import { ReferenceDataRepository } from '../../src/data/reference/repository.js';
import { LearnerDataRepository } from '../../src/data/learner/repository.js';
import { createDataRouter } from '../../src/data/router.js';
import type { DataRepository } from '../../src/data/contracts/index.js';
import { acceptedDto, dataDocumentDto, dataDocumentListDto, dataNoteDto, taskDto } from '../../src/data/contracts/index.js';
const alice = randomUUID(), bob = randomUUID();
const usernames = { alice: `data_a_${alice}`, bob: `data_b_${bob}` };
const sessions = new Set<string>();
const input = { title: 'HTTP合成资料', sourceUrl: 'https://example.org/http', tags: [], content: 'fake only' };
const mode = process.env.DATA_IMPLEMENTATION ?? 'learner';
if (!['learner', 'reference'].includes(mode)) throw new Error('DATA_IMPLEMENTATION仅允许learner/reference');
describe(`${mode} data真实HTTP/共同身份边界`, () => {
  let pool: Pool, migration: Pool, run: ReturnType<typeof createApp>, config: ReturnType<typeof testConfiguration>, repo: DataRepository;
  beforeAll(async () => {
    config = testConfiguration(); pool = createPool(config.databaseUrl); migration = createPool(config.migrationUrl);
    await assertReadyTestDatabase(migration);
    const passwordHash = await hashPassword(config.password), dummyHash = await hashPassword('dummy-data-user');
    await migration.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)', [alice, usernames.alice, passwordHash, bob, usernames.bob]);
    repo = mode === 'reference' ? new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: alice }) : new LearnerDataRepository(pool);
    run = createApp({ repository: mode === 'reference' ? new PgRepository(pool) : new LearnerRepository(pool), identity: new PgIdentityReader(pool),
      dataRouter: createDataRouter(repo), pool, stage: 'pg', implementation: mode as 'learner' | 'reference', appOrigin: config.origin,
      sessionSecret: config.secret, dummyHash, loginLimit: 200 });
  });
  afterAll(async () => { try { if (run) await run.close(); if (migration) await cleanupDataFixtures(migration, [alice, bob], sessions); }
    finally { if (pool) await pool.end(); if (migration) await migration.end(); } });
  const key = () => `http_${randomUUID()}`;
  async function login(username = 'alice') {
    const client = supertest.agent(run.app), anon = await client.get('/api/auth/csrf').expect(200);
    rememberSession(anon.headers, sessions);
    const response = await client.post('/api/auth/login').set('Origin', config.origin).set('X-CSRF-Token', anon.body.csrfToken)
      .send({ username: username === 'bob' ? usernames.bob : usernames.alice, password: config.password }).expect(200);
    rememberSession(response.headers, sessions);
    const token = response.body.csrfToken as string;
    const write = (method: 'post' | 'patch', path: string) => client[method](path).set('Origin', config.origin).set('X-CSRF-Token', token);
    return { client, token, write };
  }
  it('data身份共同安全接线能登录；匿名业务401，旧学员仍TODO', async () => {
    await supertest(run.app).get('/api/data/v1/documents').expect(401);
    const user = await login(); expect((await user.client.get('/api/auth/me').expect(200)).body.user.id).toBe(alice);
    if (mode === 'learner') await user.client.get('/api/documents').expect(501);
    await user.client.get('/api/health/ready').expect(200);
  });
  it('写请求继续要求Origin/CSRF及JSON；幂等键严格', async () => {
    const user = await login();
    await user.client.post('/api/data/v1/imports').set('Idempotency-Key', key()).send(input).expect(403);
    await user.client.post('/api/data/v1/imports').set('Origin', config.origin).set('Idempotency-Key', key()).send(input).expect(403);
    await user.write('post', '/api/data/v1/imports').send(input).expect(400);
    await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', 'bad:key').send(input).expect(400);
    await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', key()).send({ ...input, ownerId: bob }).expect(400);
    await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', key()).set('Content-Type', 'text/plain').send('hello').expect(415);
  });
  it('新导入202只承诺PG受理，DTO严格、幂等重放同任务', async () => {
    const user = await login(), requestKey = key();
    const first = (await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', requestKey).send(input).expect(202)).body;
    expect(acceptedDto.safeParse(first).success).toBe(true);
    const second = (await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', requestKey).send(input).expect(202)).body;
    expect(second).toEqual(first);
    const status = (await user.client.get(`/api/data/v1/tasks/${first.taskId}`).expect(200)).body;
    expect(taskDto.safeParse(status).success).toBe(true); expect(status.status).toBe('pending'); expect(status.attempt).toBe(0);
    await user.client.get(`/api/data/v1/tasks/${first.taskId}/result`).expect(409);
    await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', requestKey).send({ ...input, title: 'changed' }).expect(409);
  });
  it('新详情/游标列表带version，不给旧DTO添加version', async () => {
    const user = await login(); const accepted = (await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', key()).send(input).expect(202)).body;
    const detail = (await user.client.get(`/api/data/v1/documents/${accepted.documentId}`).expect(200)).body;
    expect(dataDocumentDto.safeParse(detail).success).toBe(true); expect(detail.version).toBe(1);
    expect('version' in (await user.client.get(`/api/documents/${accepted.documentId}`).expect(200)).body).toBe(false);
    expect(dataDocumentListDto.safeParse((await user.client.get('/api/data/v1/documents?limit=1').expect(200)).body).success).toBe(true);
    await user.client.get('/api/data/v1/documents?limit=51').expect(400); await user.client.get('/api/data/v1/documents?offset=0').expect(400);
    await user.client.get('/api/data/v1/documents?cursor=invalid').expect(400);
  });
  it('资料/笔记冲突409；unknown expectedVersion拒绝；跨账号404', async () => {
    const a = await login(), b = await login('bob');
    const accepted = (await a.write('post', '/api/data/v1/imports').set('Idempotency-Key', key()).send(input).expect(202)).body;
    const docPath = `/api/data/v1/documents/${accepted.documentId}`;
    const updated = (await a.write('patch', docPath).send({ expectedVersion: 1, title: 'new' }).expect(200)).body; expect(updated.version).toBe(2);
    const conflict = await a.write('patch', docPath).send({ expectedVersion: 1, title: 'old' }).expect(409);
    expect(conflict.body.error.code).toBe('VERSION_CONFLICT'); expect(conflict.body.error.requestId).toBe(conflict.headers['x-request-id']);
    await a.write('patch', docPath).send({ title: 'missing version' }).expect(400); await a.write('patch', docPath).send({ expectedVersion: 2 }).expect(400);
    const noteId = randomUUID(); await migration.query('INSERT INTO notes(id,document_id,text) VALUES($1,$2,$3)', [noteId, accepted.documentId, '人工笔记']);
    const notePath = `/api/data/v1/notes/${noteId}`; expect(dataNoteDto.safeParse((await a.client.get(notePath).expect(200)).body).success).toBe(true);
    await a.write('patch', notePath).send({ expectedVersion: 1, text: '新的笔记' }).expect(200);
    await a.write('patch', notePath).send({ expectedVersion: 1, text: '旧笔记' }).expect(409);
    await b.client.get(docPath).expect(404); await b.write('patch', docPath).send({ expectedVersion: 2, title: 'unauthorized' }).expect(404);
    await b.client.get(notePath).expect(404); await b.client.get(`/api/data/v1/tasks/${accepted.taskId}`).expect(404); await b.client.get(`/api/data/v1/tasks/${accepted.taskId}/result`).expect(404);
    await b.write('post', `/api/data/v1/tasks/${accepted.taskId}/retry`).set('Idempotency-Key', key()).send({ expectedRun: 1 }).expect(404);
  });
  it('提交仅接受当前版本，任务与结果不混淆新正文', async () => {
    const user = await login(), accepted = (await user.write('post', '/api/data/v1/imports').set('Idempotency-Key', key()).send(input).expect(202)).body;
    await user.write('patch', `/api/data/v1/documents/${accepted.documentId}`).send({ expectedVersion: 1, content: 'new input' }).expect(200);
    await user.write('post', `/api/data/v1/documents/${accepted.documentId}/tasks`).set('Idempotency-Key', key()).send({ expectedVersion: 1 }).expect(409);
    const newer = (await user.write('post', `/api/data/v1/documents/${accepted.documentId}/tasks`).set('Idempotency-Key', key()).send({ expectedVersion: 2 }).expect(202)).body;
    expect(newer.taskId).not.toBe(accepted.taskId); expect(newer.documentVersion).toBe(2);
    await user.write('post', `/api/data/v1/tasks/${accepted.taskId}/retry`).set('Idempotency-Key', key()).send({ expectedRun: 1 }).expect(409);
  });
});
