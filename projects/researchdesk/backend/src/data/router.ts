import { Router } from 'express';
import type { Request, Response } from 'express';
import { documentInput, idSchema } from '../contracts/index.js';
import { ApiError, notFound } from '../infrastructure/errors.js';
import { cursorPagination, dataDocumentPatch, dataNotePatch, idempotencyKeySchema, retryInput, taskInput } from './contracts/index.js';
import type { DataDocument, DataRepository } from './contracts/index.js';
const owner = (request: Request) => { if (!request.user) throw new ApiError(401, 'UNAUTHENTICATED', '请先登录'); return request.user.id; };
const id = (request: Request) => idSchema.parse(request.params.id);
const key = (request: Request) => idempotencyKeySchema.parse(request.get('Idempotency-Key'));
function send(request: Request, response: Response, value: unknown, status = 200) {
  if (!response.locals.cancelled && !response.writableEnded && Date.now() < response.locals.deadline) response.status(status).json(value);
}
function current(response: Response) {
  if (response.locals.cancelled || response.writableEnded || Date.now() >= response.locals.deadline) throw new ApiError(503, 'REQUEST_DEADLINE', '请求超时，操作结果需要重新确认');
}
/** 挂载在共同Origin、JSON、session、CSRF与owner中间件后，不另造身份体系。 */
export function createDataRouter(repository: DataRepository, cache?: { get: (owner: string, id: string) => Promise<DataDocument | null> }) {
  const router = Router();
  router.get('/documents', async (req, res) => { const input = cursorPagination.parse(req.query); send(req, res, await repository.listDocuments(owner(req), input.limit, input.cursor)); });
  router.get('/documents/:id', async (req, res) => { const result = cache ? await cache.get(owner(req), id(req)) : await repository.getDocument(owner(req), id(req)); send(req, res, result ?? notFound()); });
  router.get('/documents/:id/notes', async (req, res) => send(req, res, { items: await repository.listNotes(owner(req), id(req)) ?? notFound() }));
  router.get('/notes/:id', async (req, res) => send(req, res, await repository.getNote(owner(req), id(req)) ?? notFound()));
  router.patch('/documents/:id', async (req, res) => { const patch = dataDocumentPatch.parse(req.body); current(res); send(req, res, await repository.updateDocument(owner(req), id(req), patch) ?? notFound()); });
  router.patch('/notes/:id', async (req, res) => { const patch = dataNotePatch.parse(req.body); current(res); send(req, res, await repository.updateNote(owner(req), id(req), patch) ?? notFound()); });
  router.post('/imports', async (req, res) => { const input = documentInput.parse(req.body), requestKey = key(req); current(res); send(req, res, await repository.importDocument(owner(req), input, requestKey), 202); });
  router.post('/documents/:id/tasks', async (req, res) => { const input = taskInput.parse(req.body), requestKey = key(req); current(res); send(req, res, await repository.submitTask(owner(req), id(req), input.expectedVersion, requestKey) ?? notFound(), 202); });
  router.get('/tasks/:id', async (req, res) => send(req, res, await repository.getTask(owner(req), id(req)) ?? notFound()));
  router.get('/tasks/:id/result', async (req, res) => send(req, res, await repository.getResult(owner(req), id(req)) ?? notFound()));
  router.post('/tasks/:id/retry', async (req, res) => { const input = retryInput.parse(req.body), requestKey = key(req); current(res); send(req, res, await repository.retryTask(owner(req), id(req), input.expectedRun, requestKey) ?? notFound(), 202); });
  return router;
}
