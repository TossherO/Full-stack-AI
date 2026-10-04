import { afterEach, describe, it, expect } from 'vitest';
import supertest from 'supertest';
import { createApp, MEMORY_USER_ID } from '../../src/app.js';
import { MemoryRepository } from '../../src/reference/memory-repository.js';
import { LearnerRepository } from '../../src/learner/repository.js';
import { hashPassword } from '../../src/infrastructure/password.js';

const origin = 'http://127.0.0.1:5173';
const closes: (() => Promise<void>)[] = [];
async function setup(repository = new MemoryRepository(), deadlineMs = 5000) {
  const running = createApp({ repository, stage: 'memory', implementation: 'reference', allowDevIdentity: true,
    dummyHash: await hashPassword('dummy-account'), sessionSecret: 'memory-test-secret-at-least-32-bytes', appOrigin: origin, deadlineMs });
  closes.push(running.close);
  const client = supertest.agent(running.app);
  const response = await client.get('/api/auth/csrf').expect(200);
  const token = response.body.csrfToken as string;
  const write = (method: 'post' | 'patch' | 'delete', path: string) => client[method](path).set('Origin', origin).set('X-CSRF-Token', token);
  return { ...running, repository, client, token, write };
}
afterEach(async () => { for (const close of closes.splice(0)) await close(); });
const input = { title: '自造资料', sourceUrl: 'https://example.org/research', tags: ['中文'], content: '不含公司资料' };
describe('reference 内存API；不是真实PG/认证验收', () => {
  it('文档/笔记CRUD与含笔记删除409', async () => {
    const run = await setup();
    expect((await run.client.get('/api/documents').expect(200)).body.total).toBe(0);
    const doc = (await run.write('post', '/api/documents').send(input).expect(201)).body;
    expect((await run.client.get(`/api/documents/${doc.id}`).expect(200)).body.title).toBe(input.title);
    await run.write('patch', `/api/documents/${doc.id}`).send({ title: '更新标题' }).expect(200);
    const note = (await run.write('post', `/api/documents/${doc.id}/notes`).send({ text: '第一条笔记' }).expect(201)).body;
    await run.client.get(`/api/notes/${note.id}`).expect(200);
    expect((await run.client.get(`/api/documents/${doc.id}/notes`).expect(200)).body.items).toHaveLength(1);
    await run.write('patch', `/api/notes/${note.id}`).send({ text: '更新笔记' }).expect(200);
    await run.write('delete', `/api/documents/${doc.id}`).expect(409);
    await run.write('delete', `/api/notes/${note.id}`).expect(204);
    const removed = await run.write('delete', `/api/documents/${doc.id}`).expect(204);
    expect(removed.text).toBe(''); await run.client.get(`/api/documents/${doc.id}`).expect(404);
    expect(run.metrics.activeTimers).toBe(0);
  });
  it('400/413/415/Origin与CSRF拒绝', async () => {
    const run = await setup();
    await run.write('post', '/api/documents').send({ ...input, ownerId: MEMORY_USER_ID }).expect(400);
    await run.client.get('/api/documents?limit=100').expect(400);
    await run.client.get('/api/documents/not-a-uuid').expect(400);
    await run.write('post', '/api/documents').set('Content-Type', 'application/json').send('{broken').expect(400);
    await run.write('post', '/api/documents').set('Content-Type', 'text/plain').send('hello').expect(415);
    await run.write('post', '/api/documents').send({ ...input, content: 'x'.repeat(18000) }).expect(413);
    await run.client.post('/api/documents').set('Origin', origin).send(input).expect(403);
    await run.client.post('/api/documents').set('X-CSRF-Token', run.token).send(input).expect(403);
    await run.client.post('/api/documents').set('Origin', 'null').set('X-CSRF-Token', run.token).send(input).expect(403);
  });
  it('内存也必须受对象归属约束', async () => {
    const run = await setup();
    const other = await run.repository.createDocument('22222222-2222-4222-8222-222222222222', input);
    await run.client.get(`/api/documents/${other.id}`).expect(404);
    await run.write('post', `/api/documents/${other.id}/notes`).send({ text: '不能写' }).expect(404);
    expect((await run.client.get('/api/documents').expect(200)).body.items).toEqual([]);
  });
  it('未知代码异常500、不泄漏内部细节且timer回收', async () => {
    const repo = new MemoryRepository(); repo.listDocuments = async () => { throw new Error('SECRET_DB_PASSWORD'); };
    const run = await setup(repo);
    const failed = await run.client.get('/api/documents').expect(500);
    expect(failed.body.error.code).toBe('INTERNAL_ERROR');
    expect(failed.body.error.requestId).toBe(failed.headers['x-request-id']);
    expect(JSON.stringify(failed.body)).not.toContain('SECRET'); expect(run.metrics.activeTimers).toBe(0);
  });
  it('截止后不发送迟到成功、释放自身timer', async () => {
    const repo = new MemoryRepository();
    repo.listDocuments = async () => { await new Promise(resolve => setTimeout(resolve, 90)); return { items: [], total: 0, limit: 20, offset: 0 }; };
    const run = await setup(repo, 45);
    const response = await run.client.get('/api/documents').expect(503);
    expect(response.body.error.code).toBe('REQUEST_DEADLINE');
    await new Promise(resolve => setTimeout(resolve, 110)); expect(run.metrics.activeTimers).toBe(0);
  });
  it('默认学员骨架不回退参考实现（基础设施证据，不是学员通关）', async () => {
    const running = createApp({ repository: new LearnerRepository(), stage: 'memory', implementation: 'learner', allowDevIdentity: true,
      dummyHash: await hashPassword('dummy-account'), sessionSecret: 'learner-test-secret-at-least-32-bytes', appOrigin: origin });
    closes.push(running.close);
    const response = await supertest(running.app).get('/api/documents').expect(501);
    expect(response.body.error.code).toBe('LEARNER_TODO');
  });
});
