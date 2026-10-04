import { vi } from 'vitest';
import type { DocumentPage, HttpApis, HttpDocument, HttpNote, SafeUser } from '../../src/api/http/contracts';

export const userA: SafeUser = { id: '11111111-1111-4111-8111-111111111111', username: '甲用户' };
export const userB: SafeUser = { id: '22222222-2222-4222-8222-222222222222', username: '乙用户' };
export const documentA: HttpDocument = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ownerId: userA.id, title: '甲的资料', sourceUrl: 'https://example.invalid/a', tags: ['测试'], content: '人工正文 A', createdAt: '2026-10-03T00:00:00.000Z', updatedAt: '2026-10-03T00:00:00.000Z' };
export const documentB: HttpDocument = { ...documentA, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ownerId: userB.id, title: '乙的资料', content: '人工正文 B' };
export const noteA: HttpNote = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', documentId: documentA.id, text: '人工笔记', createdAt: documentA.createdAt, updatedAt: documentA.updatedAt };
export function page(items: HttpDocument[]): DocumentPage { return { items, total: items.length, limit: 5, offset: 0 }; }
export function json(value: unknown, status = 200): Response { return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'x-request-id': 'test-request' } }); }
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
/** 非真实后台，仅用来稳定验证交互；刻意可以替换为不协作的迟到 promise。 */
export function stubApis() {
  const auth = {
    csrf: vi.fn<HttpApis['auth']['csrf']>().mockResolvedValue('test-token'),
    login: vi.fn<HttpApis['auth']['login']>().mockImplementation(async ({ username }) => username === userB.username ? userB : userA),
    me: vi.fn<HttpApis['auth']['me']>().mockResolvedValue(userA),
    logout: vi.fn<HttpApis['auth']['logout']>().mockResolvedValue(undefined),
  };
  const business = {
    listDocuments: vi.fn<HttpApis['business']['listDocuments']>().mockResolvedValue(page([documentA])),
    getDocument: vi.fn<HttpApis['business']['getDocument']>().mockResolvedValue(documentA),
    createDocument: vi.fn<HttpApis['business']['createDocument']>().mockImplementation(async (input) => ({ ...documentA, ...input })),
    updateDocument: vi.fn<HttpApis['business']['updateDocument']>().mockImplementation(async (_id, input) => ({ ...documentA, ...input })),
    deleteDocument: vi.fn<HttpApis['business']['deleteDocument']>().mockResolvedValue(undefined),
    listNotes: vi.fn<HttpApis['business']['listNotes']>().mockResolvedValue([]),
    getNote: vi.fn<HttpApis['business']['getNote']>().mockResolvedValue(noteA),
    createNote: vi.fn<HttpApis['business']['createNote']>().mockImplementation(async (documentId, text) => ({ ...noteA, documentId, text })),
    updateNote: vi.fn<HttpApis['business']['updateNote']>().mockImplementation(async (_id, text) => ({ ...noteA, text })),
    deleteNote: vi.fn<HttpApis['business']['deleteNote']>().mockResolvedValue(undefined),
  };
  return { auth, business, clearSessionState: vi.fn() } satisfies HttpApis;
}
