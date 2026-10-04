import type { DocumentDetail, Note, ResearchDocument } from '../../../../projects/researchdesk/frontend/src/types.ts';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function normalizeTitle(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('标题必须是字符串');
  return value.trim() || '未命名文档';
}

export function describeResult(result: Result<ResearchDocument>): string {
  if (result.ok) return `${result.value.title}（${result.value.id}）`;
  return `错误：${result.error}`;
}

export function firstOrUndefined<T>(items: readonly T[]): T | undefined {
  return items[0];
}

export function findById<T extends { id: string }>(items: readonly T[], id: string): T | undefined {
  return items.find((item) => item.id === id);
}

export function toDetail(document: ResearchDocument, content: unknown): DocumentDetail {
  if (typeof content !== 'string') throw new TypeError('正文必须是字符串');
  return { ...document, tags: [...document.tags], content };
}

export function createNote(id: string, documentId: string, text: unknown): Note {
  if (typeof text !== 'string' || text.trim().length === 0) throw new TypeError('笔记必须是非空字符串');
  return { id, documentId, text: text.trim() };
}

