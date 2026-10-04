import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import type { AiRepository, AiClaim, InternalRun } from "./contracts/index.js";
import { PythonAiClient, AiInternalError } from "./infrastructure/client.js";
import { aiMessage, createAiWorker } from "./infrastructure/queue.js";
import {
  aiRuntimeArguments,
  aiTestCheckpoint,
  loadAiEnvironment,
  openAiPool,
  createAiRepository,
} from "./infrastructure/runtime.js";
import { budget } from "../data/infrastructure/queue.js";
import { closePool } from "../infrastructure/database.js";
type AiClient = Pick<
  PythonAiClient,
  "start" | "status" | "lease" | "cancel" | "permit"
>;
export async function executeAiTask(
  repository: AiRepository,
  client: AiClient,
  raw: unknown,
  options: {
    signal?: AbortSignal;
    pollMs?: number;
    leaseMs?: number;
    barrier?: (stage: string, claim: AiClaim) => Promise<void>;
  } = {},
) {
  const message = aiMessage.parse(raw),
    leaseMs = options.leaseMs ?? 15000;
  options.signal?.throwIfAborted();
  const claim = await repository.claimTask(
    message.taskId,
    message.generation,
    leaseMs,
  );
  if (!claim) return { skipped: true };
  let latest: InternalRun | undefined,
    lastRenew = Date.now(),
    failures = 0,
    started = false;
  try {
    await options.barrier?.("claimed", claim);
    latest = await client.start(claim);
    started = true;
    await options.barrier?.("started", claim);
    while (Date.now() < new Date(claim.grant.deadlineAt).getTime()) {
      options.signal?.throwIfAborted();
      const task = await repository.getTask(claim.ownerId, claim.grant.taskId);
      if (
        !task ||
        task.generation !== claim.grant.generation ||
        ["failed", "cancelled", "succeeded"].includes(task.status)
      )
        return { skipped: true };
      if (task.status === "cancel_requested") {
        try {
          const stopped = await client.cancel(claim, task.cancelEpoch);
          if (
            stopped.status === "cancelled" &&
            stopped.stopped &&
            stopped.runId === claim.grant.runId
          ) {
            await repository.confirmCancelled(claim, "ack");
            return { cancelled: true };
          }
        } catch {}
        // Do not mistake HTTP abort for stop ACK. The expired durable lease converges via recover.
        if (Date.now() >= new Date(claim.grant.expiresAt).getTime()) {
          await repository.recover();
          return { cancelRequested: true };
        }
      } else {
        if (Date.now() - lastRenew >= Math.max(100, Math.floor(leaseMs / 3))) {
          const grant = await repository.renew(claim, leaseMs);
          if (!grant) return { leaseLost: true };
          claim.grant = grant;
          latest = await client.lease(grant);
          lastRenew = Date.now();
        }
        if (!latest || latest.runId !== claim.grant.runId)
          throw new AiInternalError("INVALID_AI_RESPONSE");
        if (!(await repository.recordProgress(claim, latest)))
          return { leaseLost: true };
        // approval barrier must mean a durable, quiescent interrupt, not merely a phase label.
        if (
          latest.phase !== "approval" ||
          (latest.status === "waiting_approval" && latest.stopped)
        )
          await options.barrier?.(`phase-${latest.phase}`, claim);
        if (latest.status === "waiting_call" && latest.pendingCall) {
          const reserved = await repository.reserveCall(
            claim,
            latest.pendingCall,
          );
          if (!reserved) return { leaseLost: true };
          latest = await client.permit(
            claim.grant,
            latest.pendingCall,
            reserved.reservationId,
          );
        }
        if (latest.status === "waiting_approval" && latest.stopped) {
          return {
            waitingApproval: await repository.waitApproval(claim, latest),
          };
        }
        if (latest.status === "succeeded" && latest.stopped) {
          await options.barrier?.("before-result", claim);
          return { succeeded: await repository.complete(claim, latest) };
        }
        if (latest.status === "failed") {
          if (latest.error?.code === "EXECUTION_BUSY") {
            return { executionBusy: await repository.retryBusy(claim) };
          }
          await repository.fail(
            claim,
            latest.error?.code ?? "AI_EXECUTION_FAILED",
          );
          return { failed: true };
        }
        if (latest.status === "cancelled") {
          // Execution-side shutdown is not user cancellation.
          return { executionStopped: true };
        }
      }
      await new Promise<void>((done, reject) => {
        const t = setTimeout(done, options.pollMs ?? 150);
        if (options.signal) {
          const stop = () => {
            clearTimeout(t);
            reject(new Error("AI_WORKER_STOPPING"));
          };
          options.signal.addEventListener("abort", stop, { once: true });
          setTimeout(
            () => options.signal?.removeEventListener("abort", stop),
            (options.pollMs ?? 150) + 10,
          ).unref();
        }
      });
      try {
        latest = await client.status(claim.grant.runId);
        failures = 0;
      } catch (e) {
        if (++failures >= 3) throw e;
      }
    }
    await repository.fail(claim, "AI_TASK_DEADLINE");
    return { failed: true };
  } catch (e) {
    if (options.signal?.aborted) {
      if (started)
        await client.cancel(claim, claim.grant.cancelEpoch).catch(() => {});
      return { shutdown: true };
    }
    // Keep transient Python disappearance durable for bounded lease/checkpoint recovery.
    if (e instanceof AiInternalError && e.code === "EXECUTION_BUSY")
      return { executionBusy: await repository.retryBusy(claim) };
    if (
      e instanceof AiInternalError &&
      ["AI_SERVICE_UNAVAILABLE", "RUN_NOT_FOUND"].includes(e.code)
    )
      return { recoverable: true };
    if (started)
      await client.cancel(claim, claim.grant.cancelEpoch).catch(() => {});
    await repository.fail(
      claim,
      e instanceof AiInternalError
        ? e.code
        : ((e as { code?: string })?.code ?? "AI_EXECUTION_FAILED"),
    );
    return { failed: true };
  }
}
async function main() {
  const { target, mode } = aiRuntimeArguments(),
    selectedCheckpoint = aiTestCheckpoint(target),
    env = await loadAiEnvironment(target, mode),
    pool = await openAiPool(env),
    repo = createAiRepository(pool, mode, target),
    client = new PythonAiClient(env.aiBaseUrl, env.aiSecret, target, mode),
    controller = new AbortController(),
    executions = new Set<Promise<unknown>>();
  let runtime: Awaited<ReturnType<typeof createAiWorker>> | undefined;
  const stopped = new Promise<void>((done) => {
    const stop = () => {
      void runtime?.worker.pause(true).catch(() => {});
      controller.abort();
      done();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  try {
    runtime = await createAiWorker(
      env.queueUrl,
      target,
      mode,
      (job) => {
        const p = executeAiTask(repo, client, job.data, {
          signal: controller.signal,
          barrier: async (stage, claim) => {
            if (stage !== selectedCheckpoint) return;
            process.send?.({
              type: "checkpoint",
              stage,
              taskId: claim.grant.taskId,
              generation: claim.grant.generation,
            });
            await new Promise<never>((_done, reject) => {
              if (controller.signal.aborted) {
                reject(new Error("AI_WORKER_STOPPING"));
                return;
              }
              controller.signal.addEventListener(
                "abort",
                () => reject(new Error("AI_WORKER_STOPPING")),
                { once: true },
              );
            });
          },
        });
        executions.add(p);
        return p.finally(() => executions.delete(p));
      },
      { name: target === "test" ? process.env.AI_TEST_QUEUE_NAME : undefined },
    );
    void runtime.worker.run().catch(() => {});
    console.info(
      JSON.stringify({ component: "ai-worker", target, mode, state: "ready" }),
    );
    process.send?.({ type: "ready", component: "ai-worker" });
    await stopped;
  } finally {
    controller.abort();
    await budget(Promise.allSettled([...executions]), 6000).catch(() => {});
    await runtime?.close();
    await closePool(pool);
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  main().catch(() => {
    console.error("AI worker启动失败，请检查专用环境与迁移");
    process.exitCode = 1;
  });
