import type { DocumentDetail, ResearchDocument } from '../types';

export interface RequestOptions {
  signal?: AbortSignal;
}

/** 可替换数据层：本阶段 Mock 与将来 HTTP 实现共享这个前端草案。 */
export interface ResearchApi {
  listDocuments(options?: RequestOptions): Promise<ResearchDocument[]>;
  getDocument(id: string, options?: RequestOptions): Promise<DocumentDetail>;
  streamSummary(id: string, options?: RequestOptions): AsyncIterable<string>;
}
