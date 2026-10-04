import { readFile, realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import type { Pool } from "pg";
import {
  repositoryRoot,
  loadDataEnvironment,
  openDataPool,
} from "../../data/infrastructure/runtime.js";
import { LearnerAiRepository } from "../learner/repository.js";
import { ReferenceAiRepository } from "../reference/repository.js";
import { PythonAiClient } from "./client.js";
import { aiId } from "../contracts/index.js";
import type { AiMode, AiTarget } from "../contracts/index.js";
export const AI_PROJECT = "fullstack-ai/researchdesk/ai/v1";
export async function loadAiEnvironment(target: AiTarget, mode: AiMode) {
  const data = await loadDataEnvironment(target),
    path = resolve(repositoryRoot(), `environments/ai/.env.${target}`);
  if (
    (await realpath(path)) !== path ||
    ((await stat(path)).mode & 0o077) !== 0
  )
    throw new Error("AI配置路径或600权限不符");
  const config = parseEnv(await readFile(path, "utf8"));
  if (config.AI_ENV !== target || config.AI_PROJECT !== AI_PROJECT)
    throw new Error("AI环境marker不符");
  const secret =
    config[
      mode === "reference"
        ? "AI_INTERNAL_SECRET_REFERENCE"
        : "AI_INTERNAL_SECRET_LEARNER"
    ];
  if (!secret || !/^[a-f0-9]{64}$/.test(secret) || !config.AI_BASE_URL)
    throw new Error("AI内部配置缺失");
  new PythonAiClient(config.AI_BASE_URL, secret, target, mode);
  return { ...data, mode, aiBaseUrl: config.AI_BASE_URL, aiSecret: secret };
}
export { openDataPool as openAiPool };
export function aiTestScope(target: AiTarget) {
  const name = process.env.AI_TEST_QUEUE_NAME,
    owner = process.env.AI_TEST_SCOPE_OWNER;
  if (
    (name || owner) &&
    (target !== "test" ||
      !name ||
      !owner ||
      !/^test-ai-[a-zA-Z0-9_-]{1,60}$/.test(name) ||
      !aiId.safeParse(owner).success)
  )
    throw new Error("AI测试隔离需要test目标、随机队列名与UUID owner同时匹配");
  return owner ? aiId.parse(owner) : undefined;
}
export function aiTestCheckpoint(target: AiTarget) {
  const checkpoint = process.env.AI_TEST_CHECKPOINT;
  if (
    checkpoint &&
    (target !== "test" ||
      !["claimed", "phase-approval", "before-result"].includes(checkpoint) ||
      !aiTestScope(target))
  )
    throw new Error("AI故障barrier仅允许test专用owner/随机队列以及白名单窗口");
  return checkpoint;
}
export function createAiRepository(pool: Pool, mode: AiMode, target: AiTarget) {
  const scope = aiTestScope(target);
  return mode === "reference"
    ? new ReferenceAiRepository(pool, mode, target, scope)
    : new LearnerAiRepository(pool, mode, target);
}
export function aiRuntimeArguments() {
  const args = process.argv.slice(2);
  if (args.some((a) => !["--reference", "--test-env"].includes(a)))
    throw new Error("AI仅接受--reference/--test-env");
  const target = args.includes("--test-env")
    ? ("test" as const)
    : ("dev" as const);
  aiTestScope(target);
  aiTestCheckpoint(target);
  return {
    target,
    mode: args.includes("--reference")
      ? ("reference" as const)
      : ("learner" as const),
  };
}
