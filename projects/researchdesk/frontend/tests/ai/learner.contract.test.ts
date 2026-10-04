import { expect, test } from 'vitest';
import { acceptRevision, createLearnerAiBusiness, readCitation } from '../../src/ai/learner/exercises';
import { citation, source, task, taskId } from './fixtures';
test('A2 学员实现code point引用', () => { expect(readCitation(source, citation)).toBe(citation.quote); });
test('A3 学员实现任务与revision去重', () => { expect(acceptRevision(task, { ...task, revision: 3 })).toBe(true); expect(acceptRevision(task, { ...task, revision: 1 })).toBe(false); });
test('A3 学员实现持久任务读取；初始TODO真实失败', async () => { await expect(createLearnerAiBusiness().getTask(taskId)).resolves.toMatchObject({ id: taskId }); });
