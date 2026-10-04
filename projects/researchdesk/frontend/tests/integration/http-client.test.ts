import { expect, test, vi } from 'vitest';
import { ApiFailure, createHttpApis, describeFailure } from '../../src/api/http/client';
import { documentA, json, noteA, page, userA, deferred } from './fixtures';

const fetchMock = () => vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

test('同源请求携带credentials；登录后轮换token；无body logout正确接受204', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'anonymous' })).mockResolvedValueOnce(json({ user: userA, csrfToken: 'authenticated' })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  const api = createHttpApis({ fetcher });
  await api.auth.csrf(); await api.auth.login({ username: '甲', password: '人工密码' }); await api.auth.logout();
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(['/api/auth/csrf', '/api/auth/login', '/api/auth/logout']);
  expect(fetcher.mock.calls.every(([, init]) => init?.credentials === 'same-origin')).toBe(true);
  expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).get('x-csrf-token')).toBe('anonymous');
  expect(new Headers(fetcher.mock.calls[2]?.[1]?.headers).get('x-csrf-token')).toBe('authenticated');
  expect(fetcher.mock.calls[2]?.[1]?.body).toBeUndefined();
  expect(new Headers(fetcher.mock.calls[2]?.[1]?.headers).has('content-type')).toBe(false);
});

test('完整document分页DTO与当前UI子集显式兼容', async () => {
  const fetcher = fetchMock().mockResolvedValue(json(page([documentA])));
  const result = await createHttpApis({ fetcher }).business.listDocuments({ limit: 5, offset: 0 });
  expect(result.items[0]).toEqual(documentA);
  expect(fetcher).toHaveBeenCalledWith('/api/documents?limit=5&offset=0', expect.objectContaining({ method: 'GET' }));
});

test('缺token不发送写请求；非法分页不发送请求', async () => {
  const fetcher = fetchMock(); const api = createHttpApis({ fetcher });
  await expect(api.business.createNote(documentA.id, '笔记')).rejects.toMatchObject({ kind: 'protocol', outcomeUnknown: false });
  await expect(api.business.listDocuments({ limit: 0, offset: 0 })).rejects.toMatchObject({ kind: 'protocol' });
  expect(fetcher).not.toHaveBeenCalled();
});

test.each([401, 403, 404, 409, 503])('HTTP %s保留错误/status/requestId，且不自动重试', async (status) => {
  const fetcher = fetchMock().mockResolvedValue(json({ error: { code: 'TEST_FAILURE', message: '人工错误', requestId: 'trace-test' } }, status));
  await expect(createHttpApis({ fetcher }).auth.me()).rejects.toMatchObject({ kind: 'http', status, code: 'TEST_FAILURE', requestId: 'trace-test' });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test.each([
  ['HTML回退', () => new Response('<html>不是API</html>', { status: 200, headers: { 'content-type': 'text/html' } })],
  ['坏JSON', () => new Response('{', { headers: { 'content-type': 'application/json' } })],
  ['非法DTO', () => json({ user: { ...userA, passwordHash: '不应泄漏' } })],
] as const)('%s不能伪装为成功', async (_label, response) => {
  await expect(createHttpApis({ fetcher: fetchMock().mockResolvedValue(response()) }).auth.me()).rejects.toMatchObject({ kind: 'protocol' });
});

test.each([
  { ...documentA, id: 'doc-a' },
  { ...documentA, sourceUrl: 'javascript:alert(1)' },
  { ...documentA, createdAt: '2026-02-30T00:00:00.000Z' },
  { ...documentA, tags: [123] },
  { ...documentA, content: undefined },
])('运行时拒绝不可信document字段 %#', async (payload) => {
  await expect(createHttpApis({ fetcher: fetchMock().mockResolvedValue(json(payload)) }).business.getDocument(documentA.id)).rejects.toMatchObject({ kind: 'protocol' });
});

test('notes列表和单对象严格解码；路径ID编码而不是拼接路径', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ items: [noteA] })).mockResolvedValueOnce(json(noteA));
  const api = createHttpApis({ fetcher });
  expect(await api.business.listNotes(documentA.id)).toEqual([noteA]);
  expect(await api.business.getNote('a/b?c')).toEqual(noteA);
  expect(fetcher.mock.calls[1]?.[0]).toBe('/api/notes/a%2Fb%3Fc');
});

test('创建/修改/删除发正确方法和显式数据，不提交owner/id/time', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(json(documentA, 201)).mockResolvedValueOnce(json(documentA)).mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(json(noteA, 201)).mockResolvedValueOnce(json(noteA)).mockResolvedValueOnce(new Response(null, { status: 204 }));
  const api = createHttpApis({ fetcher }); await api.auth.csrf();
  const input = { title: '资料', sourceUrl: documentA.sourceUrl, content: '正文', tags: ['一', '二'] };
  await api.business.createDocument(input); await api.business.updateDocument(documentA.id, { title: '修改' }); await api.business.deleteDocument(documentA.id);
  await api.business.createNote(documentA.id, '笔记'); await api.business.updateNote(noteA.id, '改笔记'); await api.business.deleteNote(noteA.id);
  expect(fetcher.mock.calls.slice(1).map(([, init]) => init?.method)).toEqual(['POST', 'PATCH', 'DELETE', 'POST', 'PATCH', 'DELETE']);
  expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual(input);
  expect(JSON.parse(String(fetcher.mock.calls[4]?.[1]?.body))).toEqual({ text: '笔记' });
});

test('写网络失败和取消均提示结果未确认，且只有一次提交', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockRejectedValueOnce(new TypeError('网络失败'));
  const api = createHttpApis({ fetcher }); await api.auth.csrf();
  const error = await api.business.deleteDocument(documentA.id).catch((failure: unknown) => failure);
  expect(error).toBeInstanceOf(ApiFailure); expect(describeFailure(error)).toContain('结果未确认');
  expect(fetcher).toHaveBeenCalledTimes(2);
  const controller = new AbortController(); const response = deferred<Response>();
  fetcher.mockReturnValueOnce(response.promise);
  const promise = api.business.deleteNote(noteA.id, { signal: controller.signal }); controller.abort(); response.resolve(new Response(null, { status: 204 }));
  await expect(promise).rejects.toMatchObject({ kind: 'cancelled', outcomeUnknown: true });
});

test('清理身份后迟到旧csrf不能恢复token', async () => {
  const response = deferred<Response>(); const fetcher = fetchMock().mockReturnValue(response.promise);
  const api = createHttpApis({ fetcher }); const old = api.auth.csrf(); api.clearSessionState(); response.resolve(json({ csrfToken: 'old' })); await old;
  await expect(api.business.deleteDocument(documentA.id)).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(1);
});

test('迟到匿名csrf不能覆盖新登录token', async () => {
  const late = deferred<Response>();
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'initial' })).mockReturnValueOnce(late.promise).mockResolvedValueOnce(json({ user: userA, csrfToken: 'new-login' })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  const api = createHttpApis({ fetcher }); await api.auth.csrf(); const old = api.auth.csrf(); await api.auth.login({ username: '甲', password: '人工' }); late.resolve(json({ csrfToken: 'late-anonymous' })); await old; await api.business.deleteDocument(documentA.id);
  expect(new Headers(fetcher.mock.calls[3]?.[1]?.headers).get('x-csrf-token')).toBe('new-login');
});

test('响应体读取期间abort仍为取消而非JSON错误；写结果未确认', async () => {
  const response = json(noteA, 201); const body = deferred<unknown>(); const started = deferred<void>();
  vi.spyOn(response, 'json').mockImplementation(() => { started.resolve(); return body.promise; });
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(response);
  const api = createHttpApis({ fetcher }); await api.auth.csrf();
  const controller = new AbortController(); const pending = api.business.createNote(documentA.id, '人工', { signal: controller.signal });
  await started.promise; controller.abort(); body.reject(new DOMException('取消', 'AbortError'));
  await expect(pending).rejects.toMatchObject({ kind: 'cancelled', outcomeUnknown: true });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test('写503不自动重放，保留请求ID和结果不确定提示', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(json({ error: { code: 'REQUEST_DEADLINE', message: '请求超时', requestId: 'deadline-test' } }, 503));
  const api = createHttpApis({ fetcher }); await api.auth.csrf();
  const failure = await api.business.deleteDocument(documentA.id).catch((error: unknown) => error);
  expect(failure).toMatchObject({ kind: 'http', status: 503, outcomeUnknown: true, requestId: 'deadline-test' });
  expect(describeFailure(failure)).toContain('结果未确认'); expect(fetcher).toHaveBeenCalledTimes(2);
});

test('异常token被DTO边界拒绝，不能变成Headers未捕获异常', async () => {
  await expect(createHttpApis({ fetcher: fetchMock().mockResolvedValue(json({ csrfToken: 'bad\ntoken' })) }).auth.csrf()).rejects.toMatchObject({ kind: 'protocol' });
});
