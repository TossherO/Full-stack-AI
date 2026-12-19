import { seedExamples } from './demo.ts';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { openLocal } from './database.ts';
import type { DB } from './database.ts';
import { Problem, store } from './store.ts';
import { startWorker } from './worker.ts';
import { MODEL } from '../../packages/engine/openai.ts';
import { modelsFromEnv } from '../../packages/engine/answer.ts';
import type { Models } from '../../packages/engine/answer.ts';
import { closed } from '../../packages/contracts/index.ts';
import type { User } from '../../packages/contracts/index.ts';

const id = z.string().regex(/^[a-z0-9-]{1,64}$/);
// SQLite and PostgreSQL must round-trip identical strings and version numbers.
const version = z.int().positive().max(2147483647);
const safeText = (value: string) => value.isWellFormed() && !value.includes('\0');
const field = (limit: number) => z.string().trim().min(1).max(limit).refine(safeText);
const question = z.strictObject({
  question: field(500),
  sources: z
    .array(z.strictObject({ id, version }))
    .min(1)
    .max(5)
    .refine((a) => new Set(a.map((d) => d.id)).size === a.length),
  mode: z.enum(['extract', 'ollama', 'openai']),
  confirmedCloud: z.literal(true).optional(),
  strategy: z.enum(['lexical', 'full', 'vector', 'hybrid']),
});
const uploaded = z
  .strictObject({
    title: field(80),
    text: z
      .string()
      .max(8000)
      .refine((t) => !!t.trim() && safeText(t)),
    id: id.optional(),
    version: version.optional(),
  })
  .refine((x) => !!x.id === !!x.version);

export async function serve(
  db: DB,
  options: { port?: number; models?: Models; worker?: boolean; delay?: number } = {},
) {
  const app = express();
  const models = options.models ?? {};
  const s = store(db);
  let cookieName = '';
  const sessions = new Map<string, { user: User; csrf: string; until: number }>();
  const streams = new Set<() => void>();
  let origin = '';
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if ('http://' + req.headers.host !== origin) {
      res.sendStatus(403);
      return;
    }
    res.set({
      'Content-Security-Policy':
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use('/api', express.json({ limit: '64kb' }), (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.headers.origin && req.headers.origin !== origin) throw new Problem(403, '来源不符');
    if (!['GET', 'POST'].includes(req.method)) throw new Problem(405, '方法不支持');
    if (req.method === 'POST' && (!req.is('application/json') || req.headers.origin !== origin))
      throw new Problem(403, '需要同源 JSON');
    const key =
      req.headers.cookie
        ?.split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookieName + '='))
        ?.slice(cookieName.length + 1) ?? '';
    const session = sessions.get(key);
    if (session && session.until <= Date.now()) sessions.delete(key);
    if (!sessions.has(key) && req.path !== '/session') throw new Problem(401, '会话失效，请刷新');
    // When two tabs share a cookie, a stale tab must not attach another user's data to its UI.
    if (req.method === 'GET' && req.headers['x-csrf-token'] && session?.csrf !== req.headers['x-csrf-token'])
      throw new Problem(403, '练习账号已在其他标签页切换，请刷新');
    if (req.method === 'POST' && (!sessions.has(key) || session?.csrf !== req.headers['x-csrf-token']))
      throw new Problem(403, '会话已变化，请刷新');
    res.locals = { key, owner: session?.user };
    next();
  });
  app.all('/api/session', (req, res) => {
    const old = sessions.get(res.locals.key);
    const user =
      req.method === 'POST'
        ? z.strictObject({ user: z.enum(['alice', 'bob']) }).parse(req.body).user
        : (old?.user ?? 'alice');
    const state =
      req.method === 'GET' && old ? old : { user, csrf: randomUUID(), until: Date.now() + 8 * 3600000 };
    if (state !== old) {
      sessions.delete(res.locals.key);
      for (const [key, v] of sessions) if (v.until <= Date.now()) sessions.delete(key);
      const key = randomUUID();
      sessions.set(key, state);
      res.set('Set-Cookie', cookieName + '=' + key + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');
    }
    res.json({
      user,
      csrf: state.csrf,
      db: db.kind,
      generation: models.generation ?? null,
      openai: models.openai ? MODEL : null,
      embedding: models.embedding ?? null,
      implementation: 'product',
    });
  });
  app.get('/api/docs', async (_, res) => {
    res.json(await s.docs(res.locals.owner));
  });
  app.post('/api/docs', async (req, res) => {
    res.json(await s.saveDoc(res.locals.owner, uploaded.parse(req.body)));
  });
  app.get('/api/docs/:id/:version', async (req, res) => {
    res.json(
      await s.snapshot(res.locals.owner, {
        id: id.parse(req.params.id),
        version: version.parse(Number(req.params.version)),
      }),
    );
  });
  app.get('/api/jobs', async (_, res) => {
    res.json(await s.recent(res.locals.owner));
  });
  app.post('/api/jobs', async (req, res) => {
    const { confirmedCloud, ...input } = question.parse(req.body);
    if (input.mode === 'openai' && (!confirmedCloud || !models.openai))
      throw new Problem(422, '请启用 OpenAI 并确认本次发送范围');
    if (
      (input.mode === 'ollama' && !models.generation) ||
      (['vector', 'hybrid'].includes(input.strategy) && !models.embedding)
    )
      throw new Problem(422, '请先配置本地模型');
    const key = z.string().uuid().parse(req.headers['idempotency-key']);
    res.status(202).json(await s.submit(res.locals.owner, key, input));
  });
  app.get('/api/jobs/:id', async (req, res) => {
    res.json(await s.get(res.locals.owner, req.params.id));
  });
  app.post('/api/jobs/:id/cancel', async (req, res) => {
    res.json(await s.cancel(res.locals.owner, req.params.id));
  });
  app.get('/api/jobs/:id/events', async (req, res) => {
    const { owner, key } = res.locals;
    const first = await s.get(owner, req.params.id);
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    let revision = 0,
      busy = false;
    const done = () => {
      clearInterval(timer);
      streams.delete(done);
      res.end();
    };
    const emit = (task: typeof first) => {
      if (!sessions.has(key) || sessions.get(key)!.until <= Date.now()) {
        done();
        return;
      }
      if (task.revision > revision) {
        revision = task.revision;
        res.write('data: ' + JSON.stringify({ id: task.id, status: task.status, revision }) + '\n\n');
      }
      if (closed(task.status)) done();
    };
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        emit(await s.get(owner, req.params.id));
      } catch {
        done();
      } finally {
        busy = false;
      }
    }, 200);
    streams.add(done);
    res.on('close', () => {
      clearInterval(timer);
      streams.delete(done);
    });
    emit(first);
  });
  app.get('/api/notes', async (_, res) => {
    res.json(await s.notes(res.locals.owner));
  });
  app.post('/api/jobs/:id/approve', async (req, res) => {
    const input = z
      .strictObject({
        confirmed: z.literal(true),
        text: field(8000),
        version: z.int().nonnegative().max(2147483647),
      })
      .parse(req.body);
    res.json(await s.approve(res.locals.owner, req.params.id, input.text, input.version));
  });
  app.post('/api/jobs/:id/feedback', async (req, res) => {
    await s.feedback(
      res.locals.owner,
      req.params.id,
      z.strictObject({ reason: z.enum(['unsupported', 'missing', 'incorrect']) }).parse(req.body).reason,
    );
    res.json({ saved: true });
  });
  app.use('/api', () => {
    throw new Problem(404, '接口不存在');
  });
  app.use(express.static('dist', { dotfiles: 'deny' }));
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    const problem =
      err instanceof Problem
        ? err
        : err instanceof z.ZodError || err.type === 'entity.parse.failed' || err.type === 'entity.too.large'
          ? new Problem(400, '输入格式或长度不正确')
          : new Problem(500, '本地服务异常，请检查数据库');
    res.status(problem.status).json({ error: problem.message });
  };
  app.use(errors);
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('端口不可用');
  origin = 'http://127.0.0.1:' + address.port;
  // Cookies on 127.0.0.1 are shared across ports, including parallel practice servers.
  cookieName = 'rd_session_' + address.port;
  const stop = options.worker === false ? async () => {} : startWorker(db, models, options.delay ?? 0);
  return {
    origin,
    close: async () => {
      for (const end of streams) end();
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
      await Promise.all([closed, stop()]);
      await db.close();
    },
  };
}
if (import.meta.main) {
  const db = await openLocal();
  await seedExamples(db);
  const app = await serve(db, {
    port: Number(process.env.RD_PORT ?? 4178),
    models: modelsFromEnv(),
    worker: process.env.RD_EXTERNAL_WORKER !== '1',
    delay: 600,
  });
  console.log('ResearchDesk  ' + app.origin);
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => void app.close());
}
