import type { DataApis, DataDocument, DataNote, DataResult, DataTask } from '../../src/data/contracts';
import { vi } from 'vitest';
export { deferred, json } from '../integration/fixtures';
export const user = { id: '11111111-1111-4111-8111-111111111111', username: 'alice' };
export const otherUser = { id: '22222222-2222-4222-8222-222222222222', username: 'bob' };
export const document: DataDocument = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ownerId: user.id, title: '并发练习', sourceUrl: 'https://example.invalid/data', tags: ['学习'], content: 'alpha beta', createdAt: '2026-10-03T01:00:00.000Z', updatedAt: '2026-10-03T01:00:00.000Z', version: 1 };
export const note: DataNote = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', documentId: document.id, text: '原笔记', createdAt: document.createdAt, updatedAt: document.updatedAt, version: 1 };
export const task: DataTask = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', documentId: document.id, documentVersion: 1, operation: 'text-statistics', processorVersion: 'fake-v1', status: 'succeeded', dispatchState: 'dispatched', dispatchGeneration: 1, attempt: 1, maxAttempts: 3, run: 1, lastError: null, createdAt: document.createdAt, updatedAt: document.updatedAt };
export const result: DataResult = { taskId: task.id, documentId: document.id, documentVersion: 1, processorVersion: 'fake-v1', completedAt: document.updatedAt, stats: { characterCount: 10, wordCount: 2, lineCount: 1, paragraphCount: 1, inputSha256: 'a'.repeat(64) } };
export const accepted = { documentId: document.id, taskId: task.id, documentVersion: 1 };
export const makeApi = (): DataApis => ({
  auth: { csrf: vi.fn().mockResolvedValue('token'), me: vi.fn().mockResolvedValue(user), login: vi.fn().mockResolvedValue(user), logout: vi.fn().mockResolvedValue(undefined) },
  business: {
    listDocuments: vi.fn().mockResolvedValue({ items: [document], limit: 5, nextCursor: null }), getDocument: vi.fn().mockResolvedValue(document),
    listNotes: vi.fn().mockResolvedValue([note]), getNote: vi.fn().mockResolvedValue(note), updateDocument: vi.fn().mockResolvedValue({ ...document, version: 2 }), updateNote: vi.fn().mockResolvedValue({ ...note, version: 2 }),
    importDocument: vi.fn().mockResolvedValue(accepted), submitTask: vi.fn().mockResolvedValue(accepted), getTask: vi.fn().mockResolvedValue(task), getResult: vi.fn().mockResolvedValue(result), retryTask: vi.fn().mockResolvedValue(accepted),
  }, createPracticeNote: vi.fn().mockResolvedValue(note), clearSessionState: vi.fn(),
});
