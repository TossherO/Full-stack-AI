import { z } from "zod";
import type { Pool } from "pg";
export const aiId = z
  .string()
  .uuid()
  .transform((value) => value.toLowerCase());
export const aiVersion = z.number().int().min(1).max(2147483647);
export const aiOperation = z.enum(["answer", "summary", "archive_proposal"]);
export const aiStatus = z.enum([
  "queued",
  "running",
  "waiting_approval",
  "succeeded",
  "failed",
  "cancel_requested",
  "cancelled",
]);
export const aiPhase = z.enum([
  "queued",
  "retrieve",
  "generate",
  "validate",
  "approval",
  "return",
  "done",
]);
export const fault = z.enum([
  "none",
  "invalid-json",
  "empty-answer",
  "fabricated-citation",
  "slow",
  "rate-limit",
  "disconnect",
  "late-after-cancel",
]);
export const aiConfig = z
  .object({
    model: z.literal("fake-v1"),
    embedding: z.literal("mock-v1"),
    chunkSize: z.union([z.literal(400), z.literal(600)]),
    overlap: z.literal(80),
    topK: z.literal(5),
    fault,
  })
  .strict();
export const defaultConfig: z.infer<typeof aiConfig> = {
  model: "fake-v1",
  embedding: "mock-v1",
  chunkSize: 400,
  overlap: 80,
  topK: 5,
  fault: "none",
};
export const aiTaskInput = z
  .object({
    operation: aiOperation,
    question: z
      .string()
      .min(1)
      .refine((v) => Array.from(v).length <= 1000),
    sources: z
      .array(
        z.object({ documentId: aiId, expectedVersion: aiVersion }).strict(),
      )
      .min(1)
      .max(5),
    config: aiConfig.optional(),
  })
  .strict()
  .superRefine((v, c) => {
    if (new Set(v.sources.map((s) => s.documentId)).size !== v.sources.length)
      c.addIssue({ code: "custom", message: "资料不可重复" });
  });
export const aiRequestKey = z
  .string()
  .min(8)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const aiSafeError = z
  .object({
    code: z.string().regex(/^[A-Z_]{1,60}$/),
    message: z.string().max(200),
  })
  .strict();
export const aiTask = z
  .object({
    id: aiId,
    operation: aiOperation,
    status: aiStatus,
    phase: aiPhase,
    revision: aiVersion,
    generation: aiVersion,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    deadlineAt: z.iso.datetime(),
    cancelEpoch: z.number().int().min(0),
    stopReason: z
      .enum(["ack", "deadline_fenced", "APPROVAL_REJECTED"])
      .nullable(),
    error: aiSafeError.nullable(),
  })
  .strict();
export const aiCitation = z
  .object({
    sourceVersionId: aiId,
    chunkId: aiId,
    documentId: aiId,
    documentVersion: aiVersion,
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    quote: z
      .string()
      .min(1)
      .refine((v) => Array.from(v).length <= 600),
  })
  .strict();
const answerOutput = z
  .object({
    operation: z.enum(["answer", "summary"]),
    answer: z
      .string()
      .refine((v) => v.trim().length > 0 && Array.from(v).length <= 4000),
    insufficientEvidence: z.boolean(),
    citations: z.array(aiCitation).max(8),
  })
  .strict();
const archiveOutput = z
  .object({
    operation: z.literal("archive_proposal"),
    targets: z
      .array(
        z.object({ documentId: aiId, expectedVersion: aiVersion }).strict(),
      )
      .min(1)
      .max(5),
    rationale: z.string().min(1).max(1000),
  })
  .strict();
export const aiModelOutput = z.union([answerOutput, archiveOutput]);
export const aiResult = z
  .object({
    taskId: aiId,
    runId: aiId,
    createdAt: z.iso.datetime(),
    output: aiModelOutput,
    usage: z
      .object({
        inputTokens: z.number().int().min(0).nullable(),
        outputTokens: z.number().int().min(0).nullable(),
        costStatus: z.enum(["fake", "unknown"]),
        costMicros: z.number().int().min(0).nullable(),
      })
      .strict(),
  })
  .strict();
export const aiApproval = z
  .object({
    id: aiId,
    taskId: aiId,
    revision: aiVersion,
    action: z.literal("archive_ai_documents"),
    targets: z
      .array(
        z
          .object({
            documentId: aiId,
            expectedVersion: aiVersion,
            title: z.string().max(120),
          })
          .strict(),
      )
      .min(1)
      .max(5),
    rationale: z.string().max(1000),
    actionHash: z.string().regex(/^[a-f0-9]{64}$/),
    expiresAt: z.iso.datetime(),
    decision: z.enum(["approve", "reject"]).nullable(),
    executed: z.boolean(),
  })
  .strict();
export const aiApprovalInput = z
  .object({
    approvalId: aiId,
    expectedRevision: aiVersion,
    decision: z.enum(["approve", "reject"]),
  })
  .strict();
export const aiSource = z
  .object({
    id: aiId,
    documentId: aiId,
    documentVersion: aiVersion,
    title: z.string().max(120),
    content: z.string().refine((v) => Array.from(v).length <= 8000),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    currentVersion: aiVersion,
    archivedFromAi: z.boolean(),
  })
  .strict();
export const aiAccepted = z.object({ taskId: aiId, status: aiStatus }).strict();
export type AiTaskInput = z.infer<typeof aiTaskInput>;
export type AiTask = z.infer<typeof aiTask>;
export type AiModelOutput = z.infer<typeof aiModelOutput>;
export type AiResult = z.infer<typeof aiResult>;
export type AiApproval = z.infer<typeof aiApproval>;
export type AiSource = z.infer<typeof aiSource>;
export type AiConfig = z.infer<typeof aiConfig>;
export interface AiChunk {
  chunkId: string;
  start: number;
  end: number;
  text: string;
  embedding: number[];
}
export interface AuthorizedSource {
  sourceVersionId: string;
  documentId: string;
  documentVersion: number;
  title: string;
  content: string;
  chunks: AiChunk[];
}
export interface ExecutionGrant {
  taskId: string;
  runId: string;
  threadId: string;
  generation: number;
  fence: number;
  cancelEpoch: number;
  inputHash: string;
  operation: z.infer<typeof aiOperation>;
  issuedAt: string;
  expiresAt: string;
  deadlineAt: string;
  target: "dev" | "test";
  implementation: "learner" | "reference";
}
export interface AiClaim {
  grant: ExecutionGrant;
  ownerId: string;
  question: string;
  config: AiConfig;
  sources: AuthorizedSource[];
  resume: null | { approvalId: string; decision: "approve" };
}
export interface AiDispatchClaim {
  taskId: string;
  generation: number;
  dispatchToken: string;
  jobId: string;
}
export const internalRun = z
  .object({
    runId: aiId,
    status: z.enum([
      "running",
      "waiting_call",
      "waiting_approval",
      "succeeded",
      "failed",
      "cancelled",
    ]),
    phase: z.enum(["retrieve", "generate", "validate", "approval", "return"]),
    revision: aiVersion,
    pendingCall: z
      .object({
        callId: aiId,
        inputHash: z.string().regex(/^[a-f0-9]{64}$/),
        kind: z.literal("generation"),
        maxOutputTokens: z.literal(1024),
      })
      .strict()
      .nullable(),
    result: aiModelOutput.nullable(),
    error: aiSafeError.nullable(),
    usage: z
      .object({
        inputTokens: z.number().int().min(0).nullable(),
        outputTokens: z.number().int().min(0).nullable(),
      })
      .strict()
      .nullable(),
    stopped: z.boolean(),
  })
  .strict();
export type InternalRun = z.infer<typeof internalRun>;
export interface AiRepository {
  createTask(
    owner: string,
    input: AiTaskInput,
    key: string,
  ): Promise<z.infer<typeof aiAccepted>>;
  getTask(owner: string, id: string): Promise<AiTask | null>;
  getResult(owner: string, id: string): Promise<AiResult | null>;
  getSource(owner: string, id: string): Promise<AiSource | null>;
  cancelTask(owner: string, id: string): Promise<AiTask | null>;
  getApproval(owner: string, id: string): Promise<AiApproval | null>;
  decideApproval(
    owner: string,
    id: string,
    input: z.infer<typeof aiApprovalInput>,
  ): Promise<AiTask | null>;
  claimDispatch(limit: number, leaseMs: number): Promise<AiDispatchClaim[]>;
  markDispatched(claim: AiDispatchClaim): Promise<boolean>;
  failDispatch(claim: AiDispatchClaim): Promise<void>;
  claimTask(
    id: string,
    generation: number,
    leaseMs: number,
  ): Promise<AiClaim | null>;
  renew(claim: AiClaim, leaseMs: number): Promise<ExecutionGrant | null>;
  recordProgress(claim: AiClaim, run: InternalRun): Promise<boolean>;
  reserveCall(
    claim: AiClaim,
    pending: NonNullable<InternalRun["pendingCall"]>,
  ): Promise<{ reservationId: string; maxOutputTokens: 1024 } | null>;
  complete(claim: AiClaim, run: InternalRun): Promise<boolean>;
  waitApproval(claim: AiClaim, run: InternalRun): Promise<boolean>;
  fail(claim: AiClaim, code: string): Promise<boolean>;
  confirmCancelled(
    claim: AiClaim,
    reason: "ack" | "deadline_fenced",
  ): Promise<boolean>;
  recover(): Promise<number>;
  retryBusy(claim: AiClaim): Promise<boolean>;
}
export type AiMode = "learner" | "reference";
export type AiTarget = "dev" | "test";
export type AiPool = Pool;
