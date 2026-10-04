import { expect, test } from 'vitest';
import { createLearnerDataBusiness } from '../../src/data/learner/exercises';
import { document } from './fixtures';
test('学员D2合同：读取有界游标页（初始TODO失败）', async () => {
  const page = await createLearnerDataBusiness().listDocuments({ limit: 5 }); expect(page.limit).toBe(5); expect(Array.isArray(page.items)).toBe(true);
});
test('学员D3合同：CAS写入返回推进version（初始TODO失败）', async () => {
  const next = await createLearnerDataBusiness().updateDocument(document.id, { expectedVersion: 1, title: '修改' }); expect(next.version).toBe(2);
});
