import { describe, it, expect } from 'vitest';
import { documentInput, documentPatch, loginInput, paginationInput } from '../../src/contracts/index.js';
import { hashPassword, verifyPassword, passwordWorkInFlight } from '../../src/infrastructure/password.js';

describe('输入与密码基础设施，不代表学员 CRUD 已完成', () => {
  const doc = { title: '资料', sourceUrl: 'https://example.org/paper', tags: ['中文'], content: '可公开的自造内容' };
  it('拒绝伪造owner/未知字段/不安全URL', () => {
    expect(documentInput.safeParse({ ...doc, ownerId: 'pretend' }).success).toBe(false);
    expect(documentInput.safeParse({ ...doc, sourceUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(documentPatch.safeParse({}).success).toBe(false);
  });
  it('分页严格有界，不接受SQL排序片段', () => {
    expect(paginationInput.parse({})).toEqual({ limit: 20, offset: 0 });
    for (const input of [{ limit: 0 }, { limit: 51 }, { offset: -1 }, { sort: 'id;DROP TABLE users' }])
      expect(paginationInput.safeParse(input).success).toBe(false);
  });
  it('密码按UTF8字节有界，不trim', () => {
    expect(loginInput.parse({ username: 'alice', password: ' 密码 ' }).password).toBe(' 密码 ');
    expect(loginInput.safeParse({ username: 'alice', password: '密'.repeat(400) }).success).toBe(false);
  });
  it('真实scrypt、随机盐、Unicode和错误密码', async () => {
    const first = await hashPassword(' 密码✨ '); const second = await hashPassword(' 密码✨ ');
    expect(first).not.toBe(second);
    expect(await verifyPassword(' 密码✨ ', first)).toBe(true);
    expect(await verifyPassword('密码✨', first)).toBe(false);
    expect(passwordWorkInFlight()).toBe(0);
  });
  it('畸形记录/非法成本/长度安全失败', async () => {
    expect(await verifyPassword('pwd', 'bad-record')).toBe(false);
    expect(await verifyPassword('pwd', 'scrypt$v1$999999999$8$1$bad$bad')).toBe(false);
    await expect(hashPassword('x'.repeat(1025))).rejects.toMatchObject({ status: 400 });
  });
  it('KDF并发有界且直到实际回调才释放', async () => {
    const running = hashPassword('one-real-work');
    expect(passwordWorkInFlight()).toBe(1);
    await expect(hashPassword('second-work')).rejects.toMatchObject({ status: 503, code: 'KDF_BUSY' });
    expect(passwordWorkInFlight()).toBe(1);
    await running; expect(passwordWorkInFlight()).toBe(0);
  });
});
