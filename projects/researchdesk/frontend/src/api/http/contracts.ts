import type { DocumentDetail, Note } from '../../types';
import type { RequestOptions } from '../contract';

/** HTTP DTO 不替代旧 Mock 契约；ownerId 只用于展示，不能作为授权依据。 */
export interface HttpDocument extends DocumentDetail {
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}
export interface HttpNote extends Note {
  createdAt: string;
  updatedAt: string;
}
export interface SafeUser { id: string; username: string }
export interface DocumentPage { items: HttpDocument[]; total: number; limit: number; offset: number }
export interface DocumentInput { title: string; sourceUrl: string; tags: string[]; content: string }
export interface Pagination { limit: number; offset: number }
export interface AuthApi {
  csrf(options?: RequestOptions): Promise<string>;
  login(credentials: { username: string; password: string }, options?: RequestOptions): Promise<SafeUser>;
  me(options?: RequestOptions): Promise<SafeUser>;
  logout(options?: RequestOptions): Promise<void>;
}
export interface BusinessApi {
  listDocuments(page: Pagination, options?: RequestOptions): Promise<DocumentPage>;
  getDocument(id: string, options?: RequestOptions): Promise<HttpDocument>;
  createDocument(input: DocumentInput, options?: RequestOptions): Promise<HttpDocument>;
  updateDocument(id: string, input: Partial<DocumentInput>, options?: RequestOptions): Promise<HttpDocument>;
  deleteDocument(id: string, options?: RequestOptions): Promise<void>;
  listNotes(documentId: string, options?: RequestOptions): Promise<HttpNote[]>;
  getNote(id: string, options?: RequestOptions): Promise<HttpNote>;
  createNote(documentId: string, text: string, options?: RequestOptions): Promise<HttpNote>;
  updateNote(id: string, text: string, options?: RequestOptions): Promise<HttpNote>;
  deleteNote(id: string, options?: RequestOptions): Promise<void>;
}
export interface HttpApis {
  auth: AuthApi;
  business: BusinessApi;
  /** 仅清客户端 token/异步代次，不声称撤销服务器 session。 */
  clearSessionState(): void;
}
