import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { ApiError, notFound } from "../infrastructure/errors.js";
import {
  aiId,
  aiTaskInput,
  aiRequestKey,
  aiApprovalInput,
} from "./contracts/index.js";
import type { AiRepository, AiTask } from "./contracts/index.js";
const owner = (req: Request) => {
  if (!req.user) throw new ApiError(401, "UNAUTHENTICATED", "请先登录");
  return req.user.id;
};
const id = (req: Request) => aiId.parse(req.params.id);
const terminal = (task: AiTask) =>
  ["succeeded", "failed", "cancelled"].includes(task.status);
const send = (res: Response, value: unknown, status = 200) => {
  if (
    !res.locals.cancelled &&
    !res.writableEnded &&
    Date.now() < res.locals.deadline
  )
    res.status(status).json(value);
};
const current = (res: Response) => {
  if (
    res.locals.cancelled ||
    res.writableEnded ||
    Date.now() >= res.locals.deadline
  )
    throw new ApiError(503, "REQUEST_DEADLINE", "请求超时，请查询任务确认结果");
};
/** SSE capacity belongs to this router, not a process-wide global across tests. */
export function createAiRouter(
  repository: AiRepository,
  options: {
    sessionCheck?: (req: Request) => Promise<boolean>;
    heartbeatMs?: number;
    streamMs?: number;
    pollMs?: number;
  } = {},
) {
  const router = Router(),
    streams = new Map<Response, () => void>(),
    counts = new Map<string, number>();
  const sessionCheck =
    options.sessionCheck ??
    (async (req: Request) => {
      try {
        await new Promise<void>((done, reject) =>
          req.session.reload((e) => (e ? reject(e) : done())),
        );
        const passport = (
          req.session as unknown as { passport?: { user?: string } }
        ).passport;
        return (
          passport?.user === req.user?.id &&
          typeof req.session.authIssuedAt === "number" &&
          Date.now() - req.session.authIssuedAt < 8 * 60 * 60 * 1000 &&
          (!req.session.cookie.expires ||
            req.session.cookie.expires.getTime() > Date.now())
        );
      } catch {
        return false;
      }
    });
  router.post("/tasks", async (req, res) => {
    const input = aiTaskInput.parse(req.body),
      key = aiRequestKey.parse(req.get("Idempotency-Key"));
    current(res);
    send(res, await repository.createTask(owner(req), input, key), 202);
  });
  router.get("/tasks/:id", async (req, res) =>
    send(res, (await repository.getTask(owner(req), id(req))) ?? notFound()),
  );
  router.get("/tasks/:id/result", async (req, res) =>
    send(res, (await repository.getResult(owner(req), id(req))) ?? notFound()),
  );
  router.get("/sources/:id", async (req, res) =>
    send(res, (await repository.getSource(owner(req), id(req))) ?? notFound()),
  );
  router.post("/tasks/:id/cancel", async (req, res) => {
    z.object({}).strict().parse(req.body);
    current(res);
    send(res, (await repository.cancelTask(owner(req), id(req))) ?? notFound());
  });
  router.get("/tasks/:id/approval", async (req, res) =>
    send(
      res,
      (await repository.getApproval(owner(req), id(req))) ?? notFound(),
    ),
  );
  router.post("/tasks/:id/approval", async (req, res) => {
    const input = aiApprovalInput.parse(req.body);
    current(res);
    send(
      res,
      (await repository.decideApproval(owner(req), id(req), input)) ??
        notFound(),
    );
  });
  router.get("/tasks/:id/events", async (req, res) => {
    const user = owner(req),
      taskId = id(req),
      initial = await repository.getTask(user, taskId);
    if (!initial) notFound();
    current(res);
    if (!(await sessionCheck(req)))
      throw new ApiError(401, "SESSION_EXPIRED", "会话已失效");
    // Admission and increment must share this synchronous section after the last await.
    if ((counts.get(user) ?? 0) >= 2 || streams.size >= 8)
      throw new ApiError(429, "AI_STREAM_LIMIT", "阶段订阅超过本地上限");
    if (typeof res.locals.beginEventStream !== "function")
      throw new ApiError(
        503,
        "AI_STREAM_UNAVAILABLE",
        "服务尚未配置安全流生命周期",
      );
    res.locals.beginEventStream();
    res
      .status(200)
      .set({
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
        Connection: "keep-alive",
      });
    res.flushHeaders();
    let last = 0,
      busy = false,
      closed = false;
    counts.set(user, (counts.get(user) ?? 0) + 1);
    let poll: ReturnType<typeof setInterval>,
      heartbeat: ReturnType<typeof setInterval>,
      expiry: ReturnType<typeof setTimeout>;
    const close = () => {
      if (closed) return;
      closed = true;
      clearInterval(poll);
      clearInterval(heartbeat);
      clearTimeout(expiry);
      streams.delete(res);
      const n = (counts.get(user) ?? 1) - 1;
      if (n) counts.set(user, n);
      else counts.delete(user);
      if (!res.writableEnded) res.end();
    };
    const emit = (event: string, value: unknown, revision?: number) => {
      if (closed || res.writableEnded) return;
      if (res.writableLength > 65536) {
        close();
        return;
      }
      res.write(
        `${revision ? `id: ${revision}\n` : ""}event: ${event}\ndata: ${JSON.stringify(value)}\n\n`,
      );
    };
    const check = async () => {
      if (busy || closed) return;
      busy = true;
      try {
        if (!(await sessionCheck(req))) {
          emit("error", { code: "SESSION_EXPIRED", message: "会话已失效" });
          close();
          return;
        }
        const task = await repository.getTask(user, taskId);
        if (!task) {
          emit("error", { code: "NOT_FOUND", message: "任务不存在" });
          close();
          return;
        }
        if (task.revision > last) {
          emit("task", task, task.revision);
          last = task.revision;
        }
        if (terminal(task)) close();
      } catch {
        emit("error", {
          code: "AI_STREAM_UNAVAILABLE",
          message: "阶段查询暂不可用",
        });
        close();
      } finally {
        busy = false;
      }
    };
    streams.set(res, close);
    req.once("aborted", close);
    res.once("close", close);
    poll = setInterval(() => {
      void check();
    }, options.pollMs ?? 250);
    heartbeat = setInterval(() => {
      if (!closed) res.write(": heartbeat\n\n");
    }, options.heartbeatMs ?? 15000);
    expiry = setTimeout(close, options.streamMs ?? 120000);
    emit("task", initial, initial!.revision);
    last = initial!.revision;
    if (terminal(initial!)) close();
  });
  return {
    router,
    closeAiStreams: () => {
      for (const close of [...streams.values()]) close();
    },
    activeAiStreams: () => streams.size,
  };
}
