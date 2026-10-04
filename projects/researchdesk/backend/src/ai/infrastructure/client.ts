import { createHmac, randomUUID } from "node:crypto";
import { internalRun } from "../contracts/index.js";
import type {
  AiClaim,
  ExecutionGrant,
  InternalRun,
  AiMode,
  AiTarget,
} from "../contracts/index.js";
import { sha256 } from "./hash.js";
export class AiInternalError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export function signedHeaders(
  secret: string,
  target: AiTarget,
  mode: AiMode,
  method: string,
  path: string,
  body: string,
  timestamp = Date.now(),
  nonce = randomUUID(),
) {
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}\n${nonce}\n${method}\n${path}\n${sha256(body)}`)
    .digest("hex");
  return {
    "Content-Type": "application/json",
    "X-AI-Target": target,
    "X-AI-Implementation": mode,
    "X-AI-Timestamp": String(timestamp),
    "X-AI-Nonce": nonce,
    "X-AI-Signature": signature,
  };
}
export class PythonAiClient {
  constructor(
    readonly baseUrl: string,
    readonly secret: string,
    readonly target: AiTarget,
    readonly mode: AiMode,
  ) {
    const url = new URL(baseUrl);
    if (
      url.protocol !== "http:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      url.port !== (target === "dev" ? "18001" : "18002") ||
      !/^[a-f0-9]{64}$/.test(secret)
    )
      throw new Error("AI内部地址或凭据不符");
  }
  private async request(
    method: string,
    path: string,
    value?: unknown,
  ): Promise<InternalRun> {
    const body = value === undefined ? "" : JSON.stringify(value);
    if (Buffer.byteLength(body) > 524288)
      throw new AiInternalError("AI_CONTEXT_LIMIT");
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: signedHeaders(
          this.secret,
          this.target,
          this.mode,
          method,
          path,
          body,
        ),
        ...(body ? { body } : {}),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
    } catch {
      throw new AiInternalError("AI_SERVICE_UNAVAILABLE");
    }
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > 524288) throw new AiInternalError("AI_RESPONSE_LIMIT");
    const reader = response.body?.getReader();
    if (!reader) throw new AiInternalError("INVALID_AI_RESPONSE");
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 524288) {
          await reader.cancel();
          throw new AiInternalError("AI_RESPONSE_LIMIT");
        }
        chunks.push(chunk.value);
      }
    } catch (e) {
      if (e instanceof AiInternalError) throw e;
      throw new AiInternalError("AI_SERVICE_UNAVAILABLE");
    }
    let data: unknown;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new AiInternalError("INVALID_AI_RESPONSE");
    }
    if (!response.ok) {
      const code = (data as { error?: { code?: unknown } })?.error?.code;
      throw new AiInternalError(
        typeof code === "string" && /^[A-Z_]{1,60}$/.test(code)
          ? code
          : "AI_SERVICE_REJECTED",
      );
    }
    const result = internalRun.safeParse(data);
    if (!result.success) throw new AiInternalError("INVALID_AI_RESPONSE");
    return result.data;
  }
  start(claim: AiClaim) {
    return this.request("POST", "/internal/v1/runs/start", {
      grant: claim.grant,
      sources: claim.sources,
      question: claim.question,
      config: claim.config,
      resume: claim.resume,
    });
  }
  status(runId: string) {
    return this.request("GET", `/internal/v1/runs/${runId}`);
  }
  lease(grant: ExecutionGrant) {
    return this.request("POST", `/internal/v1/runs/${grant.runId}/lease`, {
      grant,
    });
  }
  cancel(claim: AiClaim, cancelEpoch: number) {
    return this.request(
      "POST",
      `/internal/v1/runs/${claim.grant.runId}/cancel`,
      {
        runId: claim.grant.runId,
        generation: claim.grant.generation,
        fence: claim.grant.fence,
        cancelEpoch,
      },
    );
  }
  permit(
    grant: ExecutionGrant,
    pending: NonNullable<InternalRun["pendingCall"]>,
    reservationId: string,
  ) {
    return this.request(
      "POST",
      `/internal/v1/runs/${grant.runId}/calls/${pending.callId}/permit`,
      { grant, ...pending, reservationId },
    );
  }
}
