import { randomUUID } from 'node:crypto';
import type { Pool, QueryResultRow } from 'pg';
import type { Repository, DocumentInput, DocumentPatch, Document, Note } from '../contracts/index.js';
import { query } from '../infrastructure/database.js';

function document(row: QueryResultRow): Document {
  return { id: row.id, ownerId: row.owner_id, title: row.title, sourceUrl: row.source_url,
    tags: row.tags, content: row.content, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() };
}
function note(row: QueryResultRow): Note {
  return { id: row.id, documentId: row.document_id, text: row.text,
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() };
}
export class PgRepository implements Repository {
  constructor(private readonly pool: Pool) {}
  async findUser(username: string) {
    const result = await query(this.pool, 'SELECT id,username,password_hash FROM users WHERE username=$1', [username]);
    const row = result.rows[0]; return row ? { id: row.id, username: row.username, passwordHash: row.password_hash } : null;
  }
  async getUser(id: string) {
    const result = await query(this.pool, 'SELECT id,username FROM users WHERE id=$1', [id]);
    const row = result.rows[0]; return row ? { id: row.id, username: row.username } : null;
  }
  async listDocuments(ownerId: string, limit: number, offset: number) {
    const rows = await query(this.pool, 'SELECT * FROM documents WHERE owner_id=$1 ORDER BY created_at,id LIMIT $2 OFFSET $3', [ownerId, limit, offset]);
    const count = await query(this.pool, 'SELECT count(*)::int AS total FROM documents WHERE owner_id=$1', [ownerId]);
    return { items: rows.rows.map(document), total: Number(count.rows[0]?.total ?? 0), limit, offset };
  }
  async getDocument(ownerId: string, id: string) {
    const rows = await query(this.pool, 'SELECT * FROM documents WHERE id=$1 AND owner_id=$2', [id, ownerId]);
    return rows.rows[0] ? document(rows.rows[0]) : null;
  }
  async createDocument(ownerId: string, data: DocumentInput) {
    const rows = await query(this.pool, 'INSERT INTO documents(id,owner_id,title,source_url,tags,content) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [randomUUID(), ownerId, data.title, data.sourceUrl, data.tags, data.content]);
    return document(rows.rows[0]!);
  }
  async updateDocument(ownerId: string, id: string, data: DocumentPatch) {
    // 字段结构只来自固定映射；所有外部值仍是参数，而非字符串拼 SQL。
    const columns = { title: 'title', sourceUrl: 'source_url', tags: 'tags', content: 'content' } as const;
    const entries = Object.entries(data) as [keyof typeof columns, unknown][];
    const assignments = entries.map(([field], index) => `${columns[field]}=$${index + 3}`);
    const rows = await query(this.pool, `UPDATE documents SET ${assignments.join(',')},updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`,
      [id, ownerId, ...entries.map(([, value]) => value)]);
    return rows.rows[0] ? document(rows.rows[0]) : null;
  }
  async deleteDocument(ownerId: string, id: string) {
    const rows = await query(this.pool, 'DELETE FROM documents WHERE id=$1 AND owner_id=$2 RETURNING id', [id, ownerId]);
    return rows.rowCount === 1;
  }
  async listNotes(ownerId: string, documentId: string) {
    if (!await this.getDocument(ownerId, documentId)) return null;
    const rows = await query(this.pool, 'SELECT n.* FROM notes n JOIN documents d ON d.id=n.document_id WHERE d.id=$1 AND d.owner_id=$2 ORDER BY n.created_at,n.id', [documentId, ownerId]);
    return rows.rows.map(note);
  }
  async getNote(ownerId: string, id: string) {
    const rows = await query(this.pool, 'SELECT n.* FROM notes n JOIN documents d ON d.id=n.document_id WHERE n.id=$1 AND d.owner_id=$2', [id, ownerId]);
    return rows.rows[0] ? note(rows.rows[0]) : null;
  }
  async createNote(ownerId: string, documentId: string, text: string) {
    const rows = await query(this.pool, 'INSERT INTO notes(id,document_id,text) SELECT $1,d.id,$3 FROM documents d WHERE d.id=$2 AND d.owner_id=$4 RETURNING *', [randomUUID(), documentId, text, ownerId]);
    return rows.rows[0] ? note(rows.rows[0]) : null;
  }
  async updateNote(ownerId: string, id: string, text: string) {
    const rows = await query(this.pool, 'UPDATE notes n SET text=$3,updated_at=now() FROM documents d WHERE n.id=$1 AND d.id=n.document_id AND d.owner_id=$2 RETURNING n.*', [id, ownerId, text]);
    return rows.rows[0] ? note(rows.rows[0]) : null;
  }
  async deleteNote(ownerId: string, id: string) {
    const rows = await query(this.pool, 'DELETE FROM notes n USING documents d WHERE n.id=$1 AND d.id=n.document_id AND d.owner_id=$2 RETURNING n.id', [id, ownerId]);
    return rows.rowCount === 1;
  }
}
