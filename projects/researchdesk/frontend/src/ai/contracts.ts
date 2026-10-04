import type { RequestOptions } from '../api/contract';
import type { AuthApi, DocumentInput } from '../api/http/contracts';
import type { CursorPage, DataDocument } from '../data/contracts';
export type AiOperation = 'answer' | 'summary' | 'archive_proposal';
export type AiStatus = 'queued' | 'running' | 'waiting_approval' | 'succeeded' | 'failed' | 'cancel_requested' | 'cancelled';
export type AiPhase = 'queued' | 'retrieve' | 'generate' | 'validate' | 'approval' | 'return' | 'done';
export interface AiConfig { model: 'fake-v1'; embedding: 'mock-v1'; chunkSize: 400 | 600; overlap: 80; topK: 5; fault: 'none' | 'invalid-json' | 'empty-answer' | 'fabricated-citation' | 'slow' | 'rate-limit' | 'disconnect' | 'late-after-cancel' }
export interface AiTaskInput { operation: AiOperation; question: string; sources: { documentId: string; expectedVersion: number }[]; config?: AiConfig }
export interface AiTask { id: string; operation: AiOperation; status: AiStatus; phase: AiPhase; revision: number; generation: number; createdAt: string; updatedAt: string; deadlineAt: string; cancelEpoch: number; stopReason: 'ack' | 'deadline_fenced' | 'APPROVAL_REJECTED' | null; error: { code: string; message: string } | null }
export interface AiAccepted { taskId: string; status: AiStatus }
export interface AiCitation { sourceVersionId: string; chunkId: string; documentId: string; documentVersion: number; start: number; end: number; quote: string }
export type AiOutput = { operation: 'answer' | 'summary'; answer: string; insufficientEvidence: boolean; citations: AiCitation[] } | { operation: 'archive_proposal'; targets: { documentId: string; expectedVersion: number }[]; rationale: string };
export interface AiResult { taskId: string; runId: string; createdAt: string; output: AiOutput; usage: { inputTokens: number | null; outputTokens: number | null; costStatus: 'fake' | 'unknown'; costMicros: number | null } }
export interface AiSource { id: string; documentId: string; documentVersion: number; title: string; content: string; contentHash: string; currentVersion: number; archivedFromAi: boolean }
export interface AiApproval { id: string; taskId: string; revision: number; action: 'archive_ai_documents'; targets: { documentId: string; expectedVersion: number; title: string }[]; rationale: string; actionHash: string; expiresAt: string; decision: 'approve' | 'reject' | null; executed: boolean }
export interface ApprovalInput { approvalId: string; expectedRevision: number; decision: 'approve' | 'reject' }
export interface AiBusinessApi {
  listDocuments(cursor?: string, options?: RequestOptions): Promise<CursorPage>;
  createDocument(input: DocumentInput, options?: RequestOptions): Promise<DataDocument>;
  createTask(input: AiTaskInput, key: string, options?: RequestOptions): Promise<AiAccepted>;
  getTask(id: string, options?: RequestOptions): Promise<AiTask>;
  getResult(id: string, options?: RequestOptions): Promise<AiResult>;
  getSource(id: string, options?: RequestOptions): Promise<AiSource>;
  getApproval(id: string, options?: RequestOptions): Promise<AiApproval>;
  decideApproval(id: string, input: ApprovalInput, options?: RequestOptions): Promise<AiTask>;
  cancelTask(id: string, options?: RequestOptions): Promise<AiTask>;
  subscribe(id: string, onTask: (task: AiTask) => void, onError: (error: unknown) => void): () => void;
}
export interface AiApis { auth: AuthApi; business: AiBusinessApi; clearSessionState(): void }
export const terminal = (task: AiTask) => ['succeeded', 'failed', 'cancelled'].includes(task.status);
