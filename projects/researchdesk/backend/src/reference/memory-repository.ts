import { randomUUID } from 'node:crypto';
import type { Repository, Document, Note, UserRecord, DocumentInput, DocumentPatch } from '../contracts/index.js';
import { ApiError } from '../infrastructure/errors.js';

/** 仅 B2 显式内存模式。不可用于最终持久化/会话验收。 */
export class MemoryRepository implements Repository {
  readonly documents = new Map<string, Document>();
  readonly notes = new Map<string, Note>();
  readonly users = new Map<string, UserRecord>();
  async findUser(username: string) { return [...this.users.values()].find(user => user.username === username) ?? null; }
  async getUser(id: string) { const user = this.users.get(id); return user ? { id: user.id, username: user.username } : null; }
  async listDocuments(ownerId: string, limit: number, offset: number) {
    const owned = [...this.documents.values()].filter(doc => doc.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    return { items: structuredClone(owned.slice(offset, offset + limit)), total: owned.length, limit, offset };
  }
  async getDocument(ownerId: string, id: string) {
    const doc = this.documents.get(id); return doc?.ownerId === ownerId ? structuredClone(doc) : null;
  }
  async createDocument(ownerId: string, data: DocumentInput) {
    const timestamp = new Date().toISOString();
    const doc = { ...structuredClone(data), id: randomUUID(), ownerId, createdAt: timestamp, updatedAt: timestamp };
    this.documents.set(doc.id, doc); return structuredClone(doc);
  }
  async updateDocument(ownerId: string, id: string, data: DocumentPatch) {
    const doc = await this.getDocument(ownerId, id); if (!doc) return null;
    Object.assign(doc, structuredClone(data), { updatedAt: new Date().toISOString() });
    this.documents.set(id, doc); return structuredClone(doc);
  }
  async deleteDocument(ownerId: string, id: string) {
    if (!await this.getDocument(ownerId, id)) return false;
    if ([...this.notes.values()].some(note => note.documentId === id)) throw new ApiError(409, 'DOCUMENT_HAS_NOTES', '请先删除该资料的笔记');
    return this.documents.delete(id);
  }
  async listNotes(ownerId: string, documentId: string) {
    if (!await this.getDocument(ownerId, documentId)) return null;
    return structuredClone([...this.notes.values()].filter(note => note.documentId === documentId));
  }
  async getNote(ownerId: string, id: string) {
    const note = this.notes.get(id);
    return note && await this.getDocument(ownerId, note.documentId) ? structuredClone(note) : null;
  }
  async createNote(ownerId: string, documentId: string, text: string) {
    if (!await this.getDocument(ownerId, documentId)) return null;
    const timestamp = new Date().toISOString();
    const note = { id: randomUUID(), documentId, text, createdAt: timestamp, updatedAt: timestamp };
    this.notes.set(note.id, note); return structuredClone(note);
  }
  async updateNote(ownerId: string, id: string, text: string) {
    const note = await this.getNote(ownerId, id); if (!note) return null;
    note.text = text; note.updatedAt = new Date().toISOString(); this.notes.set(id, note); return structuredClone(note);
  }
  async deleteNote(ownerId: string, id: string) { return await this.getNote(ownerId, id) ? this.notes.delete(id) : false; }
}
