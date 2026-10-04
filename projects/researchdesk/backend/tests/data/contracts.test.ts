import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { dataDocumentPatch, dataNotePatch, idempotencyKeySchema, textStats, taskDto } from '../../src/data/contracts/index.js';
import { decodeCursor, encodeCursor } from '../../src/data/infrastructure/cursor.js';
import { LearnerDataRepository } from '../../src/data/learner/repository.js';
import type { Pool } from 'pg';
describe('data严格合同和学员边界（不依赖数据库）', () => {
  it('expectedVersion必填，不允许空修改/owner/未知字段', () => {
    expect(dataDocumentPatch.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(dataDocumentPatch.safeParse({ title: '修改' }).success).toBe(false);
    expect(dataDocumentPatch.safeParse({ expectedVersion: 1, title: '修改', ownerId: randomUUID() }).success).toBe(false);
    expect(dataDocumentPatch.safeParse({ expectedVersion: 1, content: '' }).success).toBe(true);
    expect(dataNotePatch.safeParse({ expectedVersion: 1, text: '  ' }).success).toBe(false);
  });
  it('幂等键限制字符和长度', () => {
    expect(idempotencyKeySchema.safeParse('local_test-123').success).toBe(true);
    for (const key of ['short', 'has:colon', 'x'.repeat(81)]) expect(idempotencyKeySchema.safeParse(key).success).toBe(false);
  });
  it('游标保留PG微秒而非JS毫秒', () => {
    const owner = randomUUID(), id = randomUUID(), createdAt = '2026-10-03T10:00:00.123456Z';
    expect(decodeCursor(encodeCursor(owner, createdAt, id), owner)).toEqual({ createdAt, id });
  });
  it('跨用户/非法编码/未知字段游标拒绝', () => {
    const owner = randomUUID(), cursor = encodeCursor(owner, '2026-10-03T10:00:00.000001Z', randomUUID());
    expect(() => decodeCursor(cursor, randomUUID())).toThrow();
    expect(() => decodeCursor(`${cursor}=`, owner)).toThrow();
    expect(() => decodeCursor(Buffer.from(JSON.stringify({ v: 1, owner, createdAt: 'broken', id: randomUUID(), extra: 1 })).toString('base64url'), owner)).toThrow();
  });
  it('结果schema拒绝非法负数/未知字段', () => {
    const valid = { characterCount: 4, wordCount: 1, lineCount: 1, paragraphCount: 1, inputSha256: 'a'.repeat(64) };
    expect(textStats.safeParse(valid).success).toBe(true);
    expect(textStats.safeParse({ ...valid, wordCount: -1 }).success).toBe(false);
    expect(textStats.safeParse({ ...valid, fullInput: '不应出现在结果中' }).success).toBe(false);
    expect(taskDto.safeParse({ status: 'bullmq-stalled' }).success).toBe(false);
  });
  it('学员核心明确501，不能静默回退参考', async () => {
    const repo = new LearnerDataRepository({} as Pool);
    await expect(repo.listDocuments(randomUUID(), 20)).rejects.toMatchObject({ status: 501, code: 'LEARNER_TODO' });
    await expect(repo.claimDispatch()).rejects.toMatchObject({ status: 501, code: 'LEARNER_TODO' });
    await expect(repo.recover()).rejects.toMatchObject({ status: 501, code: 'LEARNER_TODO' });
  });
});
