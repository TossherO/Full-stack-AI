import { createHmac, randomUUID } from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction, Router } from 'express';
import session from 'express-session';
import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import connectPgSimple from 'connect-pg-simple';
import { csrfSync } from 'csrf-sync';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { ZodError } from 'zod';
import type { Pool } from 'pg';
import { documentInput, documentPatch, idSchema, loginInput, noteInput, paginationInput } from './contracts/index.js';
import type { Repository, SafeUser } from './contracts/index.js';
import { ApiError, notFound } from './infrastructure/errors.js';
import { verifyPassword } from './infrastructure/password.js';
import { DatabaseUnavailableError } from './infrastructure/database.js';
import { databaseStatus } from './infrastructure/migrations.js';
import { operationLabel, nonBlockingLog } from './ops/infrastructure/observability.js';

declare global { namespace Express { interface User extends SafeUser {} } }
declare module 'express-session' { interface SessionData { authIssuedAt?: number } }
export const MEMORY_USER_ID = '11111111-1111-4111-8111-111111111111';
interface AppOptions {
  repository: Repository; pool?: Pool; stage: 'memory' | 'pg';
  identity?: Pick<Repository, 'findUser' | 'getUser'>;
  dataRouter?: Router; aiRouter?: Router;
  implementation: 'learner' | 'reference'; sessionSecret: string; appOrigin: string;
  dummyHash: string; allowDevIdentity?: boolean; deadlineMs?: number;
  idleMs?: number; absoluteMs?: number; loginLimit?: number;
  logger?: (event: { requestId: string; method: string; status: number; elapsedMs: number; operation: string; releaseId?: string; code?: string }) => void;
}
function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
}
function current(req: Request, res: Response): boolean {
  return !res.locals.cancelled && !res.writableEnded && Date.now() < res.locals.deadline;
}
function assertCurrent(req: Request, res: Response): void {
  if (!current(req, res)) throw new ApiError(503, 'REQUEST_DEADLINE', '请求超时，操作结果需要重新确认');
}
function send(req: Request, res: Response, value: unknown, status = 200): void {
  if (current(req, res)) res.status(status).json(value);
}
const id = (req: Request, name = 'id') => idSchema.parse(req.params[name]);
const owner = (req: Request) => { if (!req.user) throw new ApiError(401, 'UNAUTHENTICATED', '请先登录'); return req.user.id; };

export function createApp(options: AppOptions) {
  if (options.stage === 'pg' && !options.pool) throw new Error('PG 模式必须提供真实连接池');
  if (options.dataRouter && options.stage !== 'pg') throw new Error('数据模块必须使用真实PG与持久会话');
  if (options.aiRouter && options.stage !== 'pg') throw new Error('AI模块必须使用真实PG与持久会话');
  if (options.stage === 'memory' && options.allowDevIdentity !== true) throw new Error('内存身份模式必须显式启用，仅限本地 B2');
  if (Buffer.byteLength(options.sessionSecret) < 32) throw new Error('会话密钥至少需要32字节');
  const app = express();
  app.disable('x-powered-by'); app.set('trust proxy', false);
  const metrics = { activeTimers: 0 };
  const cookieName = options.implementation === 'reference' ? 'researchdesk.reference.sid' : 'researchdesk.sid';
  // 同一私有配置派生不同模式密钥；标准HMAC，不让改Cookie名绕过模式隔离。
  const modeSecret = createHmac('sha256', options.sessionSecret).update(`researchdesk-session:v1:${options.implementation}`).digest('hex');
  const idleMs = options.idleMs ?? 30 * 60 * 1000;
  const absoluteMs = options.absoluteMs ?? 8 * 60 * 60 * 1000;
  app.use(helmet());
  app.use((req, res, next) => {
    const started = Date.now();
    const originalPath = req.path;
    res.locals.requestId = randomUUID(); res.locals.deadline = started + (options.deadlineMs ?? 5000);
    res.set('X-Request-Id', res.locals.requestId); res.set('Cache-Control', 'no-store');
    metrics.activeTimers++;
    const timer = setTimeout(() => {
      res.locals.cancelled = true;
      if (!res.headersSent && !res.writableEnded) {
        res.locals.errorCode = 'REQUEST_DEADLINE';
        res.status(503).json({ error: { code: 'REQUEST_DEADLINE', message: '请求超时，操作结果需要重新确认', requestId: res.locals.requestId } });
      } else if (!res.writableEnded) res.destroy();
    }, options.deadlineMs ?? 5000);
    let cleaned = false;
    const cleanup = () => { if (!cleaned) { cleaned = true; clearTimeout(timer); metrics.activeTimers--; } };
    // 只让精确AI事件路由在完成身份/任务授权后进入独立流生命周期。
    // 普通API仍5秒，不能以路径前缀或客户端参数全局绕过deadline。
    res.locals.beginEventStream = () => {
      if (!options.aiRouter || req.method !== 'GET' || !/^\/api\/ai\/v1\/tasks\/[a-f0-9-]{36}\/events$/i.test(originalPath)
        || !req.user || !req.session.authIssuedAt || res.headersSent) throw new ApiError(403, 'STREAM_SCOPE_REJECTED', '请求不能进入流生命周期');
      assertCurrent(req, res); cleanup(); res.locals.deadline = Infinity;
    };
    req.on('aborted', () => { res.locals.cancelled = true; cleanup(); });
    res.on('close', () => { if (!res.writableFinished) res.locals.cancelled = true; cleanup(); });
    res.on('finish', () => {
      cleanup();
      nonBlockingLog(options.logger, { requestId: res.locals.requestId, method: req.method, status: res.statusCode,
        elapsedMs: Date.now() - started, operation: operationLabel(originalPath),
        ...(process.env.RESEARCHDESK_RELEASE_ID ? { releaseId: process.env.RESEARCHDESK_RELEASE_ID } : {}),
        ...(res.locals.errorCode ? { code: res.locals.errorCode } : {}) });
    });
    next();
  });
  // live 不进入 session store；PG 断连且浏览器带 Cookie 仍能检查进程。
  app.get('/api/health/live', (req, res) => send(req, res, { status: 'live', stage: options.stage, implementation: options.implementation }));
  app.get('/api/health/ready', async (req, res) => {
    if (options.stage !== 'pg') return send(req, res, { status: 'memory-only', persistent: false });
    try {
      const status = await databaseStatus(options.pool!);
      if (status.pending.length) throw new Error('迁移未完成');
    } catch { throw new ApiError(503, 'DATABASE_NOT_READY', '数据库或迁移尚未就绪'); }
    const marker = await options.pool!.query('SELECT 1 FROM backend_meta.environment WHERE project=$1', ['fullstack-ai/researchdesk']);
    if (marker.rowCount !== 1) throw new ApiError(503, 'DATABASE_NOT_READY', '数据库环境标记缺失');
    const tables = await options.pool!.query("SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('public.documents') IS NOT NULL AND to_regclass('public.notes') IS NOT NULL AND to_regclass('public.session') IS NOT NULL AS ready");
    if (!tables.rows[0]?.ready) throw new ApiError(503, 'DATABASE_NOT_READY', '数据库迁移尚未完成');
    send(req, res, { status: 'ready', persistent: true });
  });
  app.use((req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('Origin') !== options.appOrigin)
      return next(new ApiError(403, 'ORIGIN_REJECTED', '请求来源不符合本地应用配置'));
    next();
  });
  app.use((req, _res, next) => {
    const bodyExpected = req.method === 'PATCH' || req.method === 'POST' && req.path !== '/api/auth/logout';
    if (bodyExpected && !req.is('application/json')) return next(new ApiError(415, 'JSON_REQUIRED', '该接口要求 application/json'));
    if ((req.method === 'DELETE' || req.path === '/api/auth/logout') &&
      (Number(req.get('Content-Length') ?? 0) > 0 || req.get('Transfer-Encoding')))
      return next(new ApiError(400, 'BODY_NOT_ALLOWED', '该接口不接收请求体'));
    next();
  });
  app.use(express.json({ limit: '16kb', strict: true }));
  const PgStore = connectPgSimple(session);
  const store = options.stage === 'pg' ? new PgStore({
    pool: options.pool, tableName: 'session', createTableIfMissing: false, pruneSessionInterval: false,
    errorLog: () => { /* 请求错误统一脱敏；不把 store 的连接串/堆栈写入控制台。 */ },
  }) : new session.MemoryStore();
  app.use(session({
    name: cookieName, secret: modeSecret, store,
    resave: false, saveUninitialized: false, rolling: true,
    cookie: { httpOnly: true, secure: false, sameSite: 'lax', path: '/', maxAge: idleMs },
  }));
  const auth = new passport.Passport();
  const identity = options.identity ?? options.repository;
  auth.serializeUser((user, done) => done(null, user.id));
  auth.deserializeUser(async (userId: string, done) => {
    try { done(null, await identity.getUser(userId) ?? false); } catch (error) { done(error); }
  });
  auth.use(new LocalStrategy(async (username, password, done) => {
    try {
      const record = await identity.findUser(username);
      const valid = await verifyPassword(password, record?.passwordHash ?? options.dummyHash);
      done(null, record && valid ? { id: record.id, username: record.username } : false);
    } catch (error) { done(error); }
  }));
  app.use(auth.initialize()); app.use(auth.session());
  const csrf = csrfSync({ getTokenFromRequest: req => req.get('X-CSRF-Token') });
  app.get('/api/auth/csrf', async (req, res) => {
    const csrfToken = csrf.generateToken(req); await saveSession(req); send(req, res, { csrfToken });
  });
  app.use(csrf.csrfSynchronisedProtection);
  app.use((req, res, next) => {
    if (req.user) {
      const issued = req.session.authIssuedAt;
      if (typeof issued !== 'number' || !Number.isFinite(issued) || issued > Date.now() || Date.now() - issued >= absoluteMs)
        return req.session.destroy(error => next(error ?? new ApiError(401, 'SESSION_EXPIRED', '会话已到期，请重新登录')));
    }
    assertCurrent(req, res); next();
  });
  const limited = () => new ApiError(429, 'LOGIN_RATE_LIMIT', '登录尝试过于频繁');
  const ipLimiter = rateLimit({ windowMs: 60000, limit: options.loginLimit ?? 20,
    standardHeaders: 'draft-8', legacyHeaders: false, handler: (_req, _res, next) => next(limited()) });
  const accountLimiter = rateLimit({ windowMs: 60000, limit: options.loginLimit ?? 20,
    standardHeaders: false, legacyHeaders: false, keyGenerator: req => `account:${req.body.username}`,
    handler: (_req, _res, next) => next(limited()) });
  app.post('/api/auth/login', (req, _res, next) => { req.body = loginInput.parse(req.body); next(); }, ipLimiter, accountLimiter,
    (req, res, next) => {
      if (options.stage !== 'pg') return next(new ApiError(409, 'MEMORY_MODE', '内存身份模式不提供真实登录'));
      auth.authenticate('local', (error: unknown, user: Express.User | false) => {
        if (error) return next(error);
        if (!current(req, res)) return;
        if (!user) return next(new ApiError(401, 'LOGIN_FAILED', '用户名或密码错误'));
        req.logIn(user, async loginError => {
          if (loginError) return next(loginError);
          if (!current(req, res)) return;
          try {
            req.session.authIssuedAt = Date.now();
            const csrfToken = csrf.generateToken(req, true);
            await saveSession(req); send(req, res, { user, csrfToken });
          } catch (saveError) { next(saveError); }
        });
      })(req, res, next);
    });
  app.get('/api/auth/me', (req, res) => { owner(req); send(req, res, { user: req.user }); });
  app.post('/api/auth/logout', async (req, res) => {
    owner(req); assertCurrent(req, res);
    await new Promise<void>((resolve, reject) => req.logout(error => error ? reject(error) : resolve()));
    await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    if (current(req, res)) { res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/', secure: false }); res.status(204).end(); }
  });
  app.use('/api', (req, _res, next) => {
    if (options.stage === 'memory') req.user = { id: MEMORY_USER_ID, username: 'dev-stub' };
    owner(req); next();
  });
  if (options.dataRouter) app.use('/api/data/v1', options.dataRouter);
  if (options.aiRouter) app.use('/api/ai/v1', options.aiRouter);
  app.get('/api/documents', async (req, res) => {
    const { limit, offset } = paginationInput.parse(req.query);
    send(req, res, await options.repository.listDocuments(owner(req), limit, offset));
  });
  app.post('/api/documents', async (req, res) => {
    const data = documentInput.parse(req.body); assertCurrent(req, res);
    send(req, res, await options.repository.createDocument(owner(req), data), 201);
  });
  app.get('/api/documents/:id', async (req, res) => send(req, res, await options.repository.getDocument(owner(req), id(req)) ?? notFound()));
  app.patch('/api/documents/:id', async (req, res) => {
    const data = documentPatch.parse(req.body); const docId = id(req); assertCurrent(req, res);
    send(req, res, await options.repository.updateDocument(owner(req), docId, data) ?? notFound());
  });
  app.delete('/api/documents/:id', async (req, res) => {
    const docId = id(req); assertCurrent(req, res);
    if (!await options.repository.deleteDocument(owner(req), docId)) notFound();
    if (current(req, res)) res.status(204).end();
  });
  app.get('/api/documents/:id/notes', async (req, res) => {
    const items = await options.repository.listNotes(owner(req), id(req)); send(req, res, { items: items ?? notFound() });
  });
  app.post('/api/documents/:id/notes', async (req, res) => {
    const { text } = noteInput.parse(req.body); const docId = id(req); assertCurrent(req, res);
    send(req, res, await options.repository.createNote(owner(req), docId, text) ?? notFound(), 201);
  });
  app.get('/api/notes/:id', async (req, res) => send(req, res, await options.repository.getNote(owner(req), id(req)) ?? notFound()));
  app.patch('/api/notes/:id', async (req, res) => {
    const { text } = noteInput.parse(req.body); const noteId = id(req); assertCurrent(req, res);
    send(req, res, await options.repository.updateNote(owner(req), noteId, text) ?? notFound());
  });
  app.delete('/api/notes/:id', async (req, res) => {
    const noteId = id(req); assertCurrent(req, res);
    if (!await options.repository.deleteNote(owner(req), noteId)) notFound();
    if (current(req, res)) res.status(204).end();
  });
  app.use((_req, _res, next) => next(new ApiError(404, 'ROUTE_NOT_FOUND', '接口不存在')));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) { if (!res.writableEnded) res.destroy(); return; }
    if (res.writableEnded || res.locals.cancelled) return;
    const info = error as { code?: string; type?: string };
    const mapped = error instanceof ApiError ? error : error instanceof ZodError || info.type === 'entity.parse.failed'
      ? new ApiError(400, 'INVALID_INPUT', '参数或 JSON 不符合接口规则')
      : info.type === 'entity.too.large' ? new ApiError(413, 'BODY_TOO_LARGE', '请求体超过16KiB')
      : error === csrf.invalidCsrfTokenError || info.code === 'EBADCSRFTOKEN' ? new ApiError(403, 'CSRF_REJECTED', '请求校验失败，请重新确认会话')
      : ['23001', '23503', '23505'].includes(info.code ?? '') ? new ApiError(409, 'DATA_CONFLICT', '存在关联笔记或数据约束冲突')
      : error instanceof DatabaseUnavailableError || /^(08|53|57|ECONN|ETIMEDOUT|EHOSTUNREACH)/.test(info.code ?? '') || info.code === '55P03'
        || /Query read timeout|timeout exceeded when trying to connect|Connection terminated|connection timeout/i.test(error instanceof Error ? error.message : '')
        ? new ApiError(503, 'DEPENDENCY_UNAVAILABLE', '数据库或会话服务暂不可用')
      : new ApiError(500, 'INTERNAL_ERROR', '服务内部错误');
    res.locals.errorCode = mapped.code;
    res.status(mapped.status).json({ error: { code: mapped.code, message: mapped.message, requestId: res.locals.requestId } });
  });
  return { app, store, cookieName, metrics, close: async () => { if ('close' in store && typeof store.close === 'function') await store.close(); } };
}
