import { z } from 'zod';
import { documentInput, documentDto, idSchema, noteDto } from '../../contracts/index.js';

export const versionSchema = z.number().int().min(1).max(2147483647);
export const dataDocumentDto = documentDto.extend({ version: versionSchema }).strict();
export const dataNoteDto = noteDto.extend({ version: versionSchema }).strict();
export const cursorPagination = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().min(1).max(1024).optional() }).strict();
export const dataDocumentListDto = z.object({ items: z.array(dataDocumentDto), limit: z.number().int().min(1).max(50), nextCursor: z.string().nullable() }).strict();
export const dataNoteListDto = z.object({ items: z.array(dataNoteDto) }).strict();
export const dataDocumentPatch = documentInput.partial().extend({ expectedVersion: versionSchema }).strict()
  .refine(value => Object.keys(value).some(key => key !== 'expectedVersion'));
export const dataNotePatch = z.object({ expectedVersion: versionSchema, text: z.string().min(1).max(2000).refine(value => value.trim().length > 0) }).strict();
export const taskInput = z.object({ expectedVersion: versionSchema }).strict();
export const retryInput = z.object({ expectedRun: versionSchema }).strict();
export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{8,80}$/);
export const safeTaskError = z.object({ code: z.enum(['PROCESSOR_FAILED', 'INVALID_OUTPUT', 'EXECUTION_LEASE_EXPIRED', 'DISPATCH_UNAVAILABLE']), message: z.string().min(1).max(200) }).strict();
export const textStats = z.object({
  characterCount: z.number().int().min(0).max(8000), wordCount: z.number().int().min(0).max(8000),
  lineCount: z.number().int().min(0).max(8001), paragraphCount: z.number().int().min(0).max(8000),
  inputSha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export const taskDto = z.object({
  id: idSchema, documentId: idSchema, documentVersion: versionSchema,
  operation: z.literal('text-statistics'), processorVersion: z.literal('fake-v1'),
  status: z.enum(['pending', 'running', 'succeeded', 'failed']), dispatchState: z.enum(['pending', 'dispatching', 'dispatched']),
  dispatchGeneration: versionSchema, attempt: z.number().int().min(0).max(3), maxAttempts: z.literal(3), run: versionSchema,
  lastError: safeTaskError.nullable(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
}).strict();
export const resultDto = z.object({
  taskId: idSchema, documentId: idSchema, documentVersion: versionSchema, processorVersion: z.literal('fake-v1'),
  completedAt: z.iso.datetime(), stats: textStats,
}).strict();
export const acceptedDto = z.object({ documentId: idSchema, taskId: idSchema, documentVersion: versionSchema }).strict();
export type DataDocument = z.infer<typeof dataDocumentDto>;
export type DataNote = z.infer<typeof dataNoteDto>;
export type DataDocumentPatch = z.infer<typeof dataDocumentPatch>;
export type DataNotePatch = z.infer<typeof dataNotePatch>;
export type DataPage = z.infer<typeof dataDocumentListDto>;
export type Task = z.infer<typeof taskDto>;
export type ProcessingResult = z.infer<typeof resultDto>;
export type Accepted = z.infer<typeof acceptedDto>;
export type TextStats = z.infer<typeof textStats>;
export type SafeTaskError = z.infer<typeof safeTaskError>;
export interface DispatchClaim { taskId: string; generation: number; dispatchToken: string; jobId: string }
export interface TaskClaim {
  taskId: string; generation: number; fencingToken: number; inputText: string; inputSha256: string;
  documentId: string; documentVersion: number; processorVersion: 'fake-v1'; attempt: number; run: number;
}
export interface DataRepository {
  listDocuments(ownerId: string, limit: number, cursor?: string): Promise<DataPage>;
  getDocumentHead(ownerId: string, id: string): Promise<{ version: number } | null>;
  getDocument(ownerId: string, id: string): Promise<DataDocument | null>;
  listNotes(ownerId: string, documentId: string): Promise<DataNote[] | null>;
  getNote(ownerId: string, id: string): Promise<DataNote | null>;
  updateDocument(ownerId: string, id: string, patch: DataDocumentPatch): Promise<DataDocument | null>;
  updateNote(ownerId: string, id: string, patch: DataNotePatch): Promise<DataNote | null>;
  importDocument(ownerId: string, input: z.infer<typeof documentInput>, key: string): Promise<Accepted>;
  submitTask(ownerId: string, documentId: string, expectedVersion: number, key: string): Promise<Accepted | null>;
  getTask(ownerId: string, id: string): Promise<Task | null>;
  getResult(ownerId: string, id: string): Promise<ProcessingResult | null>;
  retryTask(ownerId: string, id: string, expectedRun: number, key: string): Promise<Accepted | null>;
  claimDispatch(limit?: number, leaseMs?: number): Promise<DispatchClaim[]>;
  markDispatched(claim: DispatchClaim): Promise<boolean>;
  failDispatch(claim: DispatchClaim, delayMs?: number): Promise<boolean>;
  claimTask(taskId: string, generation: number, leaseMs?: number): Promise<TaskClaim | null>;
  renewTask(claim: TaskClaim, leaseMs?: number): Promise<boolean>;
  completeTask(claim: TaskClaim, stats: TextStats): Promise<boolean>;
  failTask(claim: TaskClaim, error: SafeTaskError, retryDelayMs?: number): Promise<boolean>;
  recover(dispatchTimeoutMs?: number, limit?: number): Promise<{ expiredRunning: number; staleDispatched: number }>;
}
