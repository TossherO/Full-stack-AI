import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import type { AiRepository, AiDispatchClaim } from "./contracts/index.js";
import {
  aiRuntimeArguments,
  loadAiEnvironment,
  openAiPool,
  createAiRepository,
} from "./infrastructure/runtime.js";
import { createAiProducer } from "./infrastructure/queue.js";
import { budget } from "../data/infrastructure/queue.js";
import { closePool } from "../infrastructure/database.js";
export async function dispatchAiOnce(
  repository: AiRepository,
  enqueue: (claim: AiDispatchClaim) => Promise<unknown>,
) {
  await repository.recover();
  const claims = await repository.claimDispatch(4, 15000);
  let sent = 0;
  for (const claim of claims) {
    try {
      await enqueue(claim);
      if (await repository.markDispatched(claim)) sent++;
    } catch {
      await repository.failDispatch(claim);
    }
  }
  return { sent };
}
async function main() {
  const { target, mode } = aiRuntimeArguments(),
    env = await loadAiEnvironment(target, mode),
    pool = await openAiPool(env),
    repo = createAiRepository(pool, mode, target);
  let producer: Awaited<ReturnType<typeof createAiProducer>> | undefined,
    stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.info(
    JSON.stringify({
      component: "ai-dispatcher",
      target,
      mode,
      state: "started",
    }),
  );
  process.send?.({ type: "ready", component: "ai-dispatcher" });
  try {
    while (!stopping) {
      try {
        await dispatchAiOnce(repo, async (claim) => {
          if (stopping) throw new Error("STOPPING");
          try {
            producer ??= await createAiProducer(
              env.queueUrl,
              target,
              mode,
              target === "test" ? process.env.AI_TEST_QUEUE_NAME : undefined,
            );
            return await budget(
              producer.queue.add(
                "ai-task",
                { taskId: claim.taskId, generation: claim.generation },
                { jobId: claim.jobId },
              ),
              2000,
            );
          } catch {
            await producer?.close();
            producer = undefined;
            throw new Error("DISPATCH_UNAVAILABLE");
          }
        });
      } catch {
        console.warn(
          JSON.stringify({
            component: "ai-dispatcher",
            code: "DEPENDENCY_UNAVAILABLE",
          }),
        );
      }
      if (!stopping) await new Promise<void>((r) => setTimeout(r, 300));
    }
  } finally {
    await producer?.close();
    await closePool(pool);
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  main().catch(() => {
    console.error("AI dispatcher启动失败，请检查专用环境与迁移");
    process.exitCode = 1;
  });
