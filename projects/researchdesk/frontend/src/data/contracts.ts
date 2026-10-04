import type { RequestOptions } from '../api/contract';
import type { AuthApi, DocumentInput, HttpDocument, HttpNote } from '../api/http/contracts';

/** 与旧 DTO 严格分开，不改变 B0–B5 接口。 */
export interface DataDocument extends HttpDocument { version: number }
export interface DataNote extends HttpNote { version: number }
export interface CursorPage { items: DataDocument[]; limit: number; nextCursor: string | null }
export interface TaskAccepted { documentId: string; taskId: string; documentVersion: number }
export interface DataTask {
  id: string; documentId: string; documentVersion: number;
  operation: 'text-statistics'; processorVersion: 'fake-v1';
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  dispatchState: 'pending' | 'dispatching' | 'dispatched';
  dispatchGeneration: number; attempt: number; maxAttempts: number; run: number;
  lastError: { code: string; message: string } | null;
  createdAt: string; updatedAt: string;
}
export interface DataResult {
  taskId: string; documentId: string; documentVersion: number; processorVersion: 'fake-v1'; completedAt: string;
  stats: { characterCount: number; wordCount: number; lineCount: number; paragraphCount: number; inputSha256: string };
}
export interface DataBusinessApi {
  listDocuments(page: { limit: number; cursor?: string }, options?: RequestOptions): Promise<CursorPage>;
  getDocument(id: string, options?: RequestOptions): Promise<DataDocument>;
  listNotes(documentId: string, options?: RequestOptions): Promise<DataNote[]>;
  getNote(id: string, options?: RequestOptions): Promise<DataNote>;
  updateDocument(id: string, input: Partial<DocumentInput> & { expectedVersion: number }, options?: RequestOptions): Promise<DataDocument>;
  updateNote(id: string, input: { expectedVersion: number; text: string }, options?: RequestOptions): Promise<DataNote>;
  importDocument(input: DocumentInput, key: string, options?: RequestOptions): Promise<TaskAccepted>;
  submitTask(id: string, expectedVersion: number, key: string, options?: RequestOptions): Promise<TaskAccepted>;
  getTask(id: string, options?: RequestOptions): Promise<DataTask>;
  getResult(id: string, options?: RequestOptions): Promise<DataResult>;
  retryTask(id: string, expectedRun: number, key: string, options?: RequestOptions): Promise<TaskAccepted>;
}
export interface DataApis {
  auth: AuthApi; business: DataBusinessApi;
  /** 仅参考页的笔记夹具准备：明确调用旧 B 章节 CRUD，不改变新 namespace。 */
  createPracticeNote(documentId: string, text: string, options?: RequestOptions): Promise<DataNote>;
  clearSessionState(): void;
}
