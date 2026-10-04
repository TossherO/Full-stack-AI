import { expect, test, vi } from 'vitest';
import { createDataApis } from '../../src/data/client';
import { describeFailure } from '../../src/api/http/client';
import { parseDataDocument, parseDataNote, parseTask, parseResult } from '../../src/data/validators';
import { accepted, deferred, document, json, note, result, task, user } from './fixtures';

const fetchMock = () => vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
test('游标路径同源且安全编码，不把cursor当URL', async () => {
  const fetcher = fetchMock().mockResolvedValue(json({ items: [document], limit: 5, nextCursor: null }));
  await createDataApis({ fetcher }).business.listDocuments({ limit: 5, cursor: 'safe/value?x' });
  expect(fetcher.mock.calls[0]?.[0]).toBe('/api/data/v1/documents?limit=5&cursor=safe%2Fvalue%3Fx');
  expect(fetcher.mock.calls[0]?.[1]?.credentials).toBe('same-origin');
});
test('复用auth登录轮换token；导入携带幂等键且严格202', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'anonymous' })).mockResolvedValueOnce(json({ user, csrfToken: 'rotated' })).mockResolvedValueOnce(json({ csrfToken: 'rotated' })).mockResolvedValueOnce(json(accepted, 202));
  const api = createDataApis({ fetcher }); await api.auth.csrf(); await api.auth.login({ username: 'alice', password: '人工' });
  await api.business.importDocument(document, 'import_0001');
  const [, init] = fetcher.mock.calls[3]!; const headers = new Headers(init?.headers);
  expect(headers.get('x-csrf-token')).toBe('rotated'); expect(headers.get('idempotency-key')).toBe('import_0001');
  expect(JSON.parse(String(init?.body))).toEqual({ title: document.title, sourceUrl: document.sourceUrl, tags: document.tags, content: document.content });
});
test('PATCH只发送白名单字段和expectedVersion；路径ID编码', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(json(document));
  const api = createDataApis({ fetcher }); await api.auth.csrf(); await api.business.updateDocument('a/b', { ...document, expectedVersion: 1 });
  expect(fetcher.mock.calls[1]?.[0]).toBe('/api/data/v1/documents/a%2Fb');
  expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({ expectedVersion: 1, title: document.title, sourceUrl: document.sourceUrl, tags: document.tags, content: document.content });
});
test('提交和显式retry以不同操作载荷发送', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockImplementation(async () => json(accepted, 202));
  const api = createDataApis({ fetcher }); await api.auth.csrf(); await api.business.submitTask(document.id, 2, 'submit_001'); await api.business.retryTask(task.id, 3, 'retry_0001');
  expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({ expectedVersion: 2 });
  expect(JSON.parse(String(fetcher.mock.calls[2]?.[1]?.body))).toEqual({ expectedRun: 3 });
});
test('无token/非法版本/越界分页/非法幂等键拒绝且不发请求', async () => {
  const fetcher = fetchMock(); const api = createDataApis({ fetcher });
  await expect(api.business.importDocument(document, 'valid_000')).rejects.toMatchObject({ kind: 'protocol' });
  await expect(api.business.submitTask(document.id, 0, 'valid_000')).rejects.toMatchObject({ kind: 'protocol' });
  await expect(api.business.listDocuments({ limit: 51 })).rejects.toMatchObject({ kind: 'protocol' });
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockResolvedValue(json({ csrfToken: 'token' })); await api.auth.csrf();
  await expect(api.business.importDocument(document, 'bad:key')).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(1);
});
test.each([401, 403, 404, 409, 503])('HTTP %s保留错误码/requestId，不自动重放', async (status) => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(json({ error: { code: 'EXAMPLE', message: '人工错误', requestId: 'safe-trace' } }, status));
  const api = createDataApis({ fetcher }); await api.auth.csrf();
  await expect(api.business.submitTask(document.id, 1, 'submit_001')).rejects.toMatchObject({ status, code: 'EXAMPLE', requestId: 'safe-trace', outcomeUnknown: status >= 500 });
  expect(fetcher).toHaveBeenCalledTimes(2);
  if (status === 401) { await expect(api.business.submitTask(document.id, 1, 'submit_001')).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(2); }
});
test('网络写失败结果未知且不重试', async () => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockRejectedValueOnce(new TypeError('人工')); const api = createDataApis({ fetcher }); await api.auth.csrf();
  const failure = await api.business.importDocument(document, 'import_001').catch((error: unknown) => error);
  expect(failure).toMatchObject({ kind: 'network', outcomeUnknown: true }); expect(describeFailure(failure)).toContain('结果未确认'); expect(fetcher).toHaveBeenCalledTimes(2);
});
test('即使fetch实现忽略signal，超时也有限返回，写结果未知', async () => {
  const never = deferred<Response>(); const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockReturnValueOnce(never.promise);
  const api = createDataApis({ fetcher, timeoutMs: 25 }); await api.auth.csrf();
  await expect(api.business.importDocument(document, 'import_001')).rejects.toMatchObject({ kind: 'cancelled', outcomeUnknown: true });
  never.resolve(json(accepted, 202)); expect(fetcher).toHaveBeenCalledTimes(2);
});
test('abort发生于json读取期间仍是结果未知，不误判成功', async () => {
  const body = deferred<unknown>(); const started = deferred<void>(); const response = json(accepted, 202);
  vi.spyOn(response, 'json').mockImplementation(() => { started.resolve(); return body.promise; });
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(response); const api = createDataApis({ fetcher }); await api.auth.csrf();
  const controller = new AbortController(); const promise = api.business.importDocument(document, 'import_001', { signal: controller.signal }); await started.promise; controller.abort();
  await expect(promise).rejects.toMatchObject({ kind: 'cancelled', outcomeUnknown: true }); body.resolve(accepted);
});
test('清身份后迟到csrf不能恢复token', async () => {
  const late = deferred<Response>(); const fetcher = fetchMock().mockReturnValueOnce(late.promise); const api = createDataApis({ fetcher }); const pending = api.auth.csrf(); api.clearSessionState(); late.resolve(json({ csrfToken: 'old' })); await pending;
  await expect(api.business.importDocument(document, 'import_001')).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(1);
});
test.each([
  { ...document, version: 0 }, { ...document, version: 1.5 }, { ...document, privateColumn: '禁止' }, { ...document, content: undefined },
])('data document严格拒绝无效version和未知字段 %#', (input) => { expect(() => parseDataDocument(input)).toThrow(); });
test('旧/new DTO不偷偷互相接受；笔记/任务/结果均严格校验', () => {
  expect(parseDataNote(note).version).toBe(1); expect(parseTask(task).status).toBe('succeeded'); expect(parseResult(result).documentVersion).toBe(1);
  const { version: _version, ...old } = document; expect(() => parseDataDocument(old)).toThrow();
  expect(() => parseTask({ ...task, status: 'stalled' })).toThrow(); expect(() => parseTask({ ...task, attempt: 4 })).toThrow();
  expect(() => parseResult({ ...result, stats: { ...result.stats, inputSha256: 'bad' } })).toThrow();
});
test.each([
  new Response('<html>', { headers: { 'content-type': 'text/html' } }),
  new Response('{', { headers: { 'content-type': 'application/json' } }),
  json(accepted, 200), json({ ...accepted, ownerId: user.id }, 202),
])('非JSON/损坏JSON/错误成功状态/额外字段不能伪装成功 %#', async (response) => {
  const fetcher = fetchMock().mockResolvedValueOnce(json({ csrfToken: 'token' })).mockResolvedValueOnce(response); const api = createDataApis({ fetcher }); await api.auth.csrf();
  await expect(api.business.importDocument(document, 'import_001')).rejects.toMatchObject({ kind: 'protocol', outcomeUnknown: true });
});
