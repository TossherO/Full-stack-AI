import type { Repository, DocumentInput, DocumentPatch } from '../contracts/index.js';
import { todo } from '../infrastructure/errors.js';
import type { Pool } from 'pg';

/** TODO 按 B2/B3/B4 实现；这里绝不导入 reference，也不吞错回退。 */
export class LearnerRepository implements Repository {
  // B2 无池实现内存变体；B3/B4 使用启动器提供的 owned pool，不另读DSN或创建池。
  constructor(protected readonly pool?: Pool) {}
  async findUser(_username: string): ReturnType<Repository['findUser']> { return todo('B4 findUser'); }
  async getUser(_id: string): ReturnType<Repository['getUser']> { return todo('B4 getUser'); }
  async listDocuments(_owner: string, _limit: number, _offset: number): ReturnType<Repository['listDocuments']> { return todo('B2/B3 listDocuments'); }
  async getDocument(_owner: string, _id: string): ReturnType<Repository['getDocument']> { return todo('B2/B3 getDocument'); }
  async createDocument(_owner: string, _data: DocumentInput): ReturnType<Repository['createDocument']> { return todo('B2/B3 createDocument'); }
  async updateDocument(_owner: string, _id: string, _data: DocumentPatch): ReturnType<Repository['updateDocument']> { return todo('B2/B3 updateDocument'); }
  async deleteDocument(_owner: string, _id: string): ReturnType<Repository['deleteDocument']> { return todo('B2/B3 deleteDocument'); }
  async listNotes(_owner: string, _id: string): ReturnType<Repository['listNotes']> { return todo('B3/B4 listNotes'); }
  async getNote(_owner: string, _id: string): ReturnType<Repository['getNote']> { return todo('B3/B4 getNote'); }
  async createNote(_owner: string, _id: string, _text: string): ReturnType<Repository['createNote']> { return todo('B3/B4 createNote'); }
  async updateNote(_owner: string, _id: string, _text: string): ReturnType<Repository['updateNote']> { return todo('B3/B4 updateNote'); }
  async deleteNote(_owner: string, _id: string): ReturnType<Repository['deleteNote']> { return todo('B3/B4 deleteNote'); }
}
