import { ApiError } from "../../infrastructure/errors.js";
import type { Pool } from "pg";
import type {
  AiRepository,
  AiTaskInput,
  AiClaim,
  AiDispatchClaim,
  InternalRun,
  AiMode,
  AiTarget,
} from "../contracts/index.js";
/** A1–A5 exercises deliberately fail. Never select reference implicitly. */
export class LearnerAiRepository implements AiRepository {
  constructor(
    readonly pool: Pool,
    readonly mode: AiMode = "learner",
    readonly target: AiTarget = "dev",
  ) {}
  private todo(): never {
    throw new ApiError(
      501,
      "AI_LEARNER_TODO",
      "请完成 labs/ai 中对应的契约、检索、条件提交与审批练习",
    );
  }
  async createTask(_owner: string, _input: AiTaskInput, _key: string) {
    return this.todo();
  }
  async getTask(_owner: string, _id: string) {
    return this.todo();
  }
  async getResult(_owner: string, _id: string) {
    return this.todo();
  }
  async getSource(_owner: string, _id: string) {
    return this.todo();
  }
  async cancelTask(_owner: string, _id: string) {
    return this.todo();
  }
  async getApproval(_owner: string, _id: string) {
    return this.todo();
  }
  async decideApproval(
    _owner: string,
    _id: string,
    _input: {
      approvalId: string;
      expectedRevision: number;
      decision: "approve" | "reject";
    },
  ) {
    return this.todo();
  }
  async claimDispatch(_limit: number, _leaseMs: number) {
    return this.todo();
  }
  async markDispatched(_claim: AiDispatchClaim) {
    return this.todo();
  }
  async failDispatch(_claim: AiDispatchClaim) {
    return this.todo();
  }
  async claimTask(_id: string, _generation: number, _leaseMs: number) {
    return this.todo();
  }
  async renew(_claim: AiClaim, _leaseMs: number) {
    return this.todo();
  }
  async recordProgress(_claim: AiClaim, _run: InternalRun) {
    return this.todo();
  }
  async reserveCall(
    _claim: AiClaim,
    _pending: NonNullable<InternalRun["pendingCall"]>,
  ) {
    return this.todo();
  }
  async complete(_claim: AiClaim, _run: InternalRun) {
    return this.todo();
  }
  async waitApproval(_claim: AiClaim, _run: InternalRun) {
    return this.todo();
  }
  async fail(_claim: AiClaim, _code: string) {
    return this.todo();
  }
  async confirmCancelled(_claim: AiClaim, _reason: "ack" | "deadline_fenced") {
    return this.todo();
  }
  async recover() {
    return this.todo();
  }
  async retryBusy(_claim: AiClaim) {
    return this.todo();
  }
}
