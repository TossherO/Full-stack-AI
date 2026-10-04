import { object, parseDocument, parseNote, string } from '../api/http/validators';
import type { CursorPage, DataDocument, DataNote, DataResult, DataTask, TaskAccepted } from './contracts';

function invalid(): never { throw new Error('数据章节 DTO 无效'); }
function integer(value: unknown, minimum = 0, maximum = 2147483647): number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum ? value : invalid(); }
function uuid(value: unknown): string { const result = string(value); return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(result) ? result : invalid(); }
function time(value: unknown): string {
  const result = string(value); const parsed = Date.parse(result);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(result) && Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 19) === result.slice(0, 19) ? result : invalid();
}
function enumeration<T extends string>(value: unknown, values: readonly T[]): T { return typeof value === 'string' && values.includes(value as T) ? value as T : invalid(); }
function nonempty(value: unknown): string { const result = string(value); return result.length > 0 ? result : invalid(); }
export function parseDataDocument(value: unknown): DataDocument {
  const item = object(value, ['id', 'ownerId', 'title', 'sourceUrl', 'tags', 'content', 'createdAt', 'updatedAt', 'version']);
  const { version, ...oldFields } = item;
  const document = parseDocument(oldFields);
  if (document.title.length > 120 || !document.title.trim() || document.sourceUrl.length > 2048 || document.content.length > 8000 || document.tags.length > 8 || document.tags.some((tag) => tag.length > 30)) return invalid();
  return { ...document, version: integer(version, 1) };
}
export function parseDataNote(value: unknown): DataNote {
  const item = object(value, ['id', 'documentId', 'text', 'createdAt', 'updatedAt', 'version']);
  const { version, ...oldFields } = item;
  const note = parseNote(oldFields); if (note.text.length > 2000 || !note.text.trim()) return invalid();
  return { ...note, version: integer(version, 1) };
}
export function parseCursorPage(value: unknown): CursorPage {
  const item = object(value, ['items', 'limit', 'nextCursor']);
  if (!Array.isArray(item.items)) return invalid();
  const result = { items: item.items.map(parseDataDocument), limit: integer(item.limit, 1), nextCursor: item.nextCursor === null ? null : nonempty(item.nextCursor) };
  if (result.limit > 50 || result.items.length > result.limit || (result.nextCursor?.length ?? 0) > 1024) return invalid();
  return result;
}
export function parseDataNotes(value: unknown): DataNote[] {
  const item = object(value, ['items']); return Array.isArray(item.items) ? item.items.map(parseDataNote) : invalid();
}
export function parseAccepted(value: unknown): TaskAccepted {
  const item = object(value, ['documentId', 'taskId', 'documentVersion']);
  return { documentId: uuid(item.documentId), taskId: uuid(item.taskId), documentVersion: integer(item.documentVersion, 1) };
}
export function parseTask(value: unknown): DataTask {
  const item = object(value, ['id', 'documentId', 'documentVersion', 'operation', 'processorVersion', 'status', 'dispatchState', 'dispatchGeneration', 'attempt', 'maxAttempts', 'run', 'lastError', 'createdAt', 'updatedAt']);
  const error = item.lastError === null ? null : object(item.lastError, ['code', 'message']);
  const result: DataTask = {
    id: uuid(item.id), documentId: uuid(item.documentId), documentVersion: integer(item.documentVersion, 1),
    operation: enumeration(item.operation, ['text-statistics']), processorVersion: enumeration(item.processorVersion, ['fake-v1']),
    status: enumeration(item.status, ['pending', 'running', 'succeeded', 'failed']), dispatchState: enumeration(item.dispatchState, ['pending', 'dispatching', 'dispatched']),
    dispatchGeneration: integer(item.dispatchGeneration, 1), attempt: integer(item.attempt), maxAttempts: integer(item.maxAttempts, 1), run: integer(item.run, 1),
    lastError: error === null ? null : { code: enumeration(error.code, ['PROCESSOR_FAILED', 'INVALID_OUTPUT', 'EXECUTION_LEASE_EXPIRED', 'DISPATCH_UNAVAILABLE']), message: nonempty(error.message) }, createdAt: time(item.createdAt), updatedAt: time(item.updatedAt),
  };
  if (result.maxAttempts !== 3 || result.attempt > 3 || (result.lastError?.message.length ?? 0) > 200) return invalid();
  return result;
}
export function parseResult(value: unknown): DataResult {
  const item = object(value, ['taskId', 'documentId', 'documentVersion', 'processorVersion', 'completedAt', 'stats']);
  const stats = object(item.stats, ['characterCount', 'wordCount', 'lineCount', 'paragraphCount', 'inputSha256']);
  const digest = string(stats.inputSha256); if (!/^[a-f0-9]{64}$/.test(digest)) return invalid();
  return {
    taskId: uuid(item.taskId), documentId: uuid(item.documentId), documentVersion: integer(item.documentVersion, 1), processorVersion: enumeration(item.processorVersion, ['fake-v1']), completedAt: time(item.completedAt),
    stats: { characterCount: integer(stats.characterCount, 0, 8000), wordCount: integer(stats.wordCount, 0, 8000), lineCount: integer(stats.lineCount, 0, 8001), paragraphCount: integer(stats.paragraphCount, 0, 8000), inputSha256: digest },
  };
}
