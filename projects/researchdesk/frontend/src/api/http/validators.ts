import type { DocumentPage, HttpDocument, HttpNote, SafeUser } from './contracts';

function invalid(): never { throw new Error('HTTP 数据不符合运行时 DTO 合同'); }
export function object(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !keys.includes(key))) return invalid();
  if (keys.some((key) => !Object.hasOwn(record, key))) return invalid();
  return record;
}
export function string(value: unknown): string { return typeof value === 'string' ? value : invalid(); }
function nonempty(value: unknown): string { const result = string(value); return result.length > 0 ? result : invalid(); }
function uuid(value: unknown): string {
  const result = string(value);
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(result) ? result : invalid();
}
function timestamp(value: unknown): string {
  const result = string(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(result)) return invalid();
  const milliseconds = Date.parse(result);
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 19) !== result.slice(0, 19)) return invalid();
  return result;
}
function integer(value: unknown, minimum = 0): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum ? value : invalid();
}
function array<T>(value: unknown, parse: (entry: unknown) => T): T[] {
  return Array.isArray(value) ? value.map(parse) : invalid();
}
function sourceUrl(value: unknown): string {
  const result = nonempty(value);
  try { const url = new URL(result); if (url.protocol === 'http:' || url.protocol === 'https:') return result; } catch { /* 统一失败 */ }
  return invalid();
}
export function parseUser(value: unknown): SafeUser {
  const item = object(value, ['id', 'username']);
  return { id: uuid(item.id), username: nonempty(item.username) };
}
export function parseDocument(value: unknown): HttpDocument {
  const item = object(value, ['id', 'ownerId', 'title', 'sourceUrl', 'tags', 'content', 'createdAt', 'updatedAt']);
  return {
    id: uuid(item.id), ownerId: uuid(item.ownerId), title: nonempty(item.title), sourceUrl: sourceUrl(item.sourceUrl),
    tags: array(item.tags, nonempty), content: string(item.content), createdAt: timestamp(item.createdAt), updatedAt: timestamp(item.updatedAt),
  };
}
export function parseNote(value: unknown): HttpNote {
  const item = object(value, ['id', 'documentId', 'text', 'createdAt', 'updatedAt']);
  return { id: uuid(item.id), documentId: uuid(item.documentId), text: nonempty(item.text), createdAt: timestamp(item.createdAt), updatedAt: timestamp(item.updatedAt) };
}
export function parsePage(value: unknown): DocumentPage {
  const page = object(value, ['items', 'total', 'limit', 'offset']);
  const result = { items: array(page.items, parseDocument), total: integer(page.total), limit: integer(page.limit, 1), offset: integer(page.offset) };
  if (result.items.length > result.limit || result.items.length > result.total) return invalid();
  return result;
}
export function parseNotes(value: unknown): HttpNote[] { return array(object(value, ['items']).items, parseNote); }
function headerToken(value: unknown): string {
  const result = nonempty(value);
  return result.length <= 1024 && /^[\x21-\x7e]+$/.test(result) ? result : invalid();
}
export function parseCsrf(value: unknown): string { return headerToken(object(value, ['csrfToken']).csrfToken); }
export function parseLogin(value: unknown): { user: SafeUser; csrfToken: string } {
  const item = object(value, ['user', 'csrfToken']);
  return { user: parseUser(item.user), csrfToken: headerToken(item.csrfToken) };
}
export function parseMe(value: unknown): SafeUser { return parseUser(object(value, ['user']).user); }
export function parseFailure(value: unknown): { code: string; message: string; requestId: string } {
  const error = object(object(value, ['error']).error, ['code', 'message', 'requestId']);
  return { code: nonempty(error.code), message: nonempty(error.message), requestId: nonempty(error.requestId) };
}
