import type { ResearchApi } from '../../src/api/contract';
import type { DocumentDetail } from '../../src/types';

export const documentA: DocumentDetail = {
  id: 'doc-a', title: '测试资料 A', tags: ['前端'], sourceUrl: 'https://example.invalid/a', content: '内容 A：人工测试资料。',
};
export const documentB: DocumentDetail = {
  id: 'doc-b', title: '测试资料 B', tags: ['异步'], sourceUrl: 'https://example.invalid/b', content: '内容 B：人工测试资料。',
};
export const documents = [documentA, documentB];

export function createStubApi(overrides: Partial<ResearchApi> = {}): ResearchApi {
  return {
    listDocuments: async () => documents,
    getDocument: async (id) => {
      const document = documents.find((item) => item.id === id);
      if (!document) throw new Error('没有该测试资料');
      return document;
    },
    streamSummary: async function* () { yield '第一段。'; yield '第二段。'; },
    ...overrides,
  };
}

export function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
