import { object, string } from '../api/http/validators';
import type { AiAccepted, AiApproval, AiCitation, AiOutput, AiResult, AiSource, AiTask } from './contracts';
const invalid = (): never => { throw new Error('AI DTO 不符合严格合同'); };
const text = (value: unknown, maximum: number, minimum = 0): string => { const result = string(value); const length = Array.from(result).length; return length >= minimum && length <= maximum ? result : invalid(); };
const int = (value: unknown, minimum = 0, maximum = Number.MAX_SAFE_INTEGER): number => typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum ? value : invalid();
const version = (value: unknown) => int(value, 1, 2147483647);
const bool = (value: unknown): boolean => typeof value === 'boolean' ? value : invalid();
const uuid = (value: unknown): string => { const result = string(value); return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(result) ? result : invalid(); };
const sha = (value: unknown): string => { const result = string(value); return /^[a-f0-9]{64}$/.test(result) ? result : invalid(); };
const time = (value: unknown): string => { const result = string(value); return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(result) && Number.isFinite(Date.parse(result)) && new Date(result).toISOString().slice(0, 19) === result.slice(0, 19) ? result : invalid(); };
const one = <T extends string>(value: unknown, choices: readonly T[]): T => typeof value === 'string' && choices.includes(value as T) ? value as T : invalid();
const nullable = <T>(value: unknown, parse: (v: unknown) => T): T | null => value === null ? null : parse(value);
const array = <T>(value: unknown, parse: (v: unknown) => T, minimum: number, maximum: number): T[] => Array.isArray(value) && value.length >= minimum && value.length <= maximum ? value.map(parse) : invalid();
const statuses = ['queued', 'running', 'waiting_approval', 'succeeded', 'failed', 'cancel_requested', 'cancelled'] as const;
const operations = ['answer', 'summary', 'archive_proposal'] as const;
export function parseTask(value: unknown): AiTask {
  const x = object(value, ['id', 'operation', 'status', 'phase', 'revision', 'generation', 'createdAt', 'updatedAt', 'deadlineAt', 'cancelEpoch', 'stopReason', 'error']);
  return { id: uuid(x.id), operation: one(x.operation, operations), status: one(x.status, statuses), phase: one(x.phase, ['queued', 'retrieve', 'generate', 'validate', 'approval', 'return', 'done']), revision: version(x.revision), generation: version(x.generation), createdAt: time(x.createdAt), updatedAt: time(x.updatedAt), deadlineAt: time(x.deadlineAt), cancelEpoch: int(x.cancelEpoch), stopReason: nullable(x.stopReason, (v) => one(v, ['ack', 'deadline_fenced', 'APPROVAL_REJECTED'])), error: nullable(x.error, (v) => { const e = object(v, ['code', 'message']); const code = string(e.code); if (!/^[A-Z_]{1,60}$/.test(code)) invalid(); return { code, message: text(e.message, 200) }; }) };
}
export function parseAccepted(value: unknown): AiAccepted { const x = object(value, ['taskId', 'status']); return { taskId: uuid(x.taskId), status: one(x.status, statuses) }; }
export function parseCitation(value: unknown): AiCitation {
  const x = object(value, ['sourceVersionId', 'chunkId', 'documentId', 'documentVersion', 'start', 'end', 'quote']);
  const result = { sourceVersionId: uuid(x.sourceVersionId), chunkId: uuid(x.chunkId), documentId: uuid(x.documentId), documentVersion: version(x.documentVersion), start: int(x.start, 0, 8000), end: int(x.end, 1, 8000), quote: text(x.quote, 600, 1) };
  if (result.end <= result.start || Array.from(result.quote).length !== result.end - result.start) invalid();
  return result;
}
const target = (v: unknown) => { const x = object(v, ['documentId', 'expectedVersion']); return { documentId: uuid(x.documentId), expectedVersion: version(x.expectedVersion) }; };
export function parseOutput(value: unknown): AiOutput {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return invalid();
  if ((value as { operation?: unknown }).operation === 'archive_proposal') {
    const x = object(value, ['operation', 'targets', 'rationale']); return { operation: 'archive_proposal', targets: array(x.targets, target, 1, 5), rationale: text(x.rationale, 1000, 1) };
  }
  const x = object(value, ['operation', 'answer', 'insufficientEvidence', 'citations']);
  return { operation: one(x.operation, ['answer', 'summary']), answer: text(x.answer, 4000), insufficientEvidence: bool(x.insufficientEvidence), citations: array(x.citations, parseCitation, 0, 8) };
}
export function parseResult(value: unknown): AiResult {
  const x = object(value, ['taskId', 'runId', 'createdAt', 'output', 'usage']); const u = object(x.usage, ['inputTokens', 'outputTokens', 'costStatus', 'costMicros']);
  return { taskId: uuid(x.taskId), runId: uuid(x.runId), createdAt: time(x.createdAt), output: parseOutput(x.output), usage: { inputTokens: nullable(u.inputTokens, int), outputTokens: nullable(u.outputTokens, int), costStatus: one(u.costStatus, ['fake', 'unknown']), costMicros: nullable(u.costMicros, int) } };
}
export function parseSource(value: unknown): AiSource {
  const x = object(value, ['id', 'documentId', 'documentVersion', 'title', 'content', 'contentHash', 'currentVersion', 'archivedFromAi']);
  return { id: uuid(x.id), documentId: uuid(x.documentId), documentVersion: version(x.documentVersion), title: text(x.title, 120), content: text(x.content, 8000), contentHash: sha(x.contentHash), currentVersion: version(x.currentVersion), archivedFromAi: bool(x.archivedFromAi) };
}
export function parseApproval(value: unknown): AiApproval {
  const x = object(value, ['id', 'taskId', 'revision', 'action', 'targets', 'rationale', 'actionHash', 'expiresAt', 'decision', 'executed']);
  return { id: uuid(x.id), taskId: uuid(x.taskId), revision: version(x.revision), action: one(x.action, ['archive_ai_documents']), targets: array(x.targets, (v) => { const t = object(v, ['documentId', 'expectedVersion', 'title']); return { documentId: uuid(t.documentId), expectedVersion: version(t.expectedVersion), title: text(t.title, 120) }; }, 1, 5), rationale: text(x.rationale, 1000), actionHash: sha(x.actionHash), expiresAt: time(x.expiresAt), decision: nullable(x.decision, (v) => one(v, ['approve', 'reject'])), executed: bool(x.executed) };
}
/** quote 必须精确匹配快照；不使用 JS UTF-16 下标，也不清理换行。 */
export function citationExcerpt(source: AiSource, citation: AiCitation): string {
  if (source.id !== citation.sourceVersionId || source.documentId !== citation.documentId || source.documentVersion !== citation.documentVersion) return invalid();
  const points = Array.from(source.content); if (citation.end > points.length || citation.start < 0 || citation.end <= citation.start) return invalid();
  const excerpt = points.slice(citation.start, citation.end).join(''); if (excerpt !== citation.quote) return invalid(); return excerpt;
}
