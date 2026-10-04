import { vi } from 'vitest';
import type { AiApis, AiApproval, AiCitation, AiResult, AiSource, AiTask } from '../../src/ai/contracts';
import type { DataDocument } from '../../src/data/contracts';
export const documentId = '00000000-0000-4000-8000-000000000001';
export const taskId = '00000000-0000-4000-8000-000000000002';
export const sourceId = '00000000-0000-4000-8000-000000000003';
export const date = '2026-10-03T08:00:00.000Z';
export const user = { id: '00000000-0000-4000-8000-000000000004', username: 'alice' };
export const document: DataDocument = { id: documentId, ownerId: user.id, title: '原创资料', sourceUrl: 'https://example.invalid/ai', tags: [], content: '甲😀乙\r\n资料', createdAt: date, updatedAt: date, version: 1 };
export const task: AiTask = { id: taskId, operation: 'answer', status: 'running', phase: 'retrieve', revision: 2, generation: 1, createdAt: date, updatedAt: date, deadlineAt: '2026-10-03T08:20:00.000Z', cancelEpoch: 0, stopReason: null, error: null };
export const citation: AiCitation = { sourceVersionId: sourceId, chunkId: '00000000-0000-4000-8000-000000000005', documentId, documentVersion: 1, start: 1, end: 4, quote: '😀乙\r' };
export const source: AiSource = { id: sourceId, documentId, documentVersion: 1, currentVersion: 2, title: document.title, content: document.content, contentHash: 'a'.repeat(64), archivedFromAi: false };
export const result: AiResult = { taskId, runId: '00000000-0000-4000-8000-000000000006', createdAt: date, output: { operation: 'answer', answer: '资料说：甲😀乙。', insufficientEvidence: false, citations: [citation] }, usage: { inputTokens: null, outputTokens: null, costStatus: 'fake', costMicros: 0 } };
export const approval: AiApproval = { id: '00000000-0000-4000-8000-000000000007', taskId, revision: 1, action: 'archive_ai_documents', targets: [{ documentId, expectedVersion: 1, title: document.title }], rationale: '只从AI检索范围归档', actionHash: 'b'.repeat(64), expiresAt: '2026-10-03T08:15:00.000Z', decision: null, executed: false };
export function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
export function makeApi(): AiApis {
  return { clearSessionState: vi.fn(), auth: { csrf: vi.fn().mockResolvedValue('test-csrf'), me: vi.fn().mockResolvedValue(user), login: vi.fn().mockResolvedValue(user), logout: vi.fn().mockResolvedValue(undefined) }, business: {
    listDocuments: vi.fn().mockResolvedValue({ items: [document], limit: 20, nextCursor: null }), createDocument: vi.fn().mockResolvedValue(document), createTask: vi.fn().mockResolvedValue({ taskId, status: 'queued' }),
    getTask: vi.fn().mockResolvedValue(task), getResult: vi.fn().mockResolvedValue(result), getSource: vi.fn().mockResolvedValue(source), getApproval: vi.fn().mockResolvedValue(approval), decideApproval: vi.fn().mockResolvedValue({ ...task, revision: 3, status: 'cancelled', stopReason: 'APPROVAL_REJECTED' }), cancelTask: vi.fn().mockResolvedValue({ ...task, revision: 3, cancelEpoch: 1, status: 'cancel_requested' }), subscribe: vi.fn().mockReturnValue(vi.fn()),
  } };
}
