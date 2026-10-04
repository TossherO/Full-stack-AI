import { it, expect } from 'vitest';
import { LearnerRepository } from '../../src/learner/repository.js';
import { MEMORY_USER_ID } from '../../src/app.js';

// 初始故意失败。实现自己的业务后再通过，不要改成期待501，也不要导入reference。
it('learner B2 空列表合同', async () => {
  expect(await new LearnerRepository().listDocuments(MEMORY_USER_ID, 20, 0)).toEqual({ items: [], total: 0, limit: 20, offset: 0 });
});
it('learner B2 创建与读取资料', async () => {
  const repo = new LearnerRepository();
  const doc = await repo.createDocument(MEMORY_USER_ID, { title: '我自己实现的资料', sourceUrl: 'https://example.org', tags: [], content: '' });
  expect(await repo.getDocument(MEMORY_USER_ID, doc.id)).toEqual(doc);
});
