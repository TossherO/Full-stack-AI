import { z } from 'zod';

export const idSchema = z.string().uuid();
const urlSchema = z.string().max(2048).url().refine(value => /^https?:\/\//i.test(value));
export const documentInput = z.object({
  title: z.string().min(1).max(120).refine(value => value.trim().length > 0), sourceUrl: urlSchema,
  tags: z.array(z.string().min(1).max(30)).max(8), content: z.string().max(8000),
}).strict();
export const documentPatch = documentInput.partial().refine(value => Object.keys(value).length > 0);
export const noteInput = z.object({ text: z.string().min(1).max(2000).refine(value => value.trim().length > 0) }).strict();
export const loginInput = z.object({
  username: z.string().min(1).max(64).regex(/^[a-z0-9_-]+$/),
  password: z.string().min(1).refine(value => Buffer.byteLength(value, 'utf8') <= 1024),
}).strict();
export const paginationInput = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
}).strict();
export const userDto = z.object({ id: idSchema, username: z.string() }).strict();
export const documentDto = documentInput.extend({
  id: idSchema, ownerId: idSchema, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
}).strict();
export const noteDto = noteInput.extend({
  id: idSchema, documentId: idSchema, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
}).strict();
export const documentListDto = z.object({
  items: z.array(documentDto), total: z.number().int().nonnegative(),
  limit: z.number().int(), offset: z.number().int(),
}).strict();
export const noteListDto = z.object({ items: z.array(noteDto) }).strict();
export type DocumentInput = z.infer<typeof documentInput>;
export type DocumentPatch = z.infer<typeof documentPatch>;
export type Document = z.infer<typeof documentDto>;
export type Note = z.infer<typeof noteDto>;
export type SafeUser = z.infer<typeof userDto>;
export interface UserRecord extends SafeUser { passwordHash: string }
export interface DocumentPage { items: Document[]; total: number; limit: number; offset: number }

/** 同一业务合同；学员/参考由启动者显式注入，不能自动回退。 */
export interface Repository {
  findUser(username: string): Promise<UserRecord | null>;
  getUser(id: string): Promise<SafeUser | null>;
  listDocuments(ownerId: string, limit: number, offset: number): Promise<DocumentPage>;
  getDocument(ownerId: string, id: string): Promise<Document | null>;
  createDocument(ownerId: string, data: DocumentInput): Promise<Document>;
  updateDocument(ownerId: string, id: string, data: DocumentPatch): Promise<Document | null>;
  deleteDocument(ownerId: string, id: string): Promise<boolean>;
  listNotes(ownerId: string, documentId: string): Promise<Note[] | null>;
  getNote(ownerId: string, id: string): Promise<Note | null>;
  createNote(ownerId: string, documentId: string, text: string): Promise<Note | null>;
  updateNote(ownerId: string, id: string, text: string): Promise<Note | null>;
  deleteNote(ownerId: string, id: string): Promise<boolean>;
}
