import type { RequestOptions } from '../api/contract';
import { ApiFailure, createHttpApis } from '../api/http/client';
import { parseFailure, parseNote } from '../api/http/validators';
import type { DataApis } from './contracts';
import { parseAccepted, parseCursorPage, parseDataDocument, parseDataNote, parseDataNotes, parseResult, parseTask } from './validators';

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const idPath = (id: string) => encodeURIComponent(id);
const validVersion = (version: number) => Number.isSafeInteger(version) && version > 0 && version <= 2147483647;
const validKey = (key: string) => /^[A-Za-z0-9_-]{8,80}$/.test(key);

/** 同源、有界等待；复用成熟 auth，但 data DTO/命名空间独立。写请求永不自动重放。 */
export function createDataApis(options: { fetcher?: Fetcher; timeoutMs?: number } = {}): DataApis {
  const fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
  const timeoutMs = options.timeoutMs ?? 8000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new Error('timeoutMs 必须为 1–30000');
  const base = createHttpApis({ fetcher });
  let token: string | undefined; let generation = 0;
  function clear() { generation += 1; token = undefined; base.clearSessionState(); }
  async function bounded<T>(write: boolean, options: RequestOptions | undefined, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (options?.signal?.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled');
    const controller = new AbortController(); let timedOut = false;
    const abort = () => controller.abort(); options?.signal?.addEventListener('abort', abort, { once: true });
    let rejectAbort: (() => void) | undefined;
    const stopped = new Promise<never>((_resolve, reject) => {
      rejectAbort = () => reject(new ApiFailure(timedOut ? '请求等待超时。' : '已停止等待请求。', 'cancelled', undefined, undefined, undefined, write));
      controller.signal.addEventListener('abort', rejectAbort, { once: true });
    });
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try { return await Promise.race([operation(controller.signal), stopped]); }
    finally { clearTimeout(timer); options?.signal?.removeEventListener('abort', abort); if (rejectAbort) controller.signal.removeEventListener('abort', rejectAbort); }
  }
  async function request<T>(path: string, parse: (value: unknown) => T, method: 'GET' | 'POST' | 'PATCH', requestOptions?: RequestOptions, body?: unknown, key?: string): Promise<T> {
    const write = method !== 'GET';
    if (write && !token) throw new ApiFailure('请先确认当前会话 CSRF token。', 'protocol');
    if (key !== undefined && !validKey(key)) throw new ApiFailure('Idempotency-Key 必须为 8–80 位英文字母、数字、下划线或连字符。', 'protocol');
    const headers = new Headers({ Accept: 'application/json' });
    if (write && token) headers.set('X-CSRF-Token', token);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    if (key !== undefined) headers.set('Idempotency-Key', key);
    return bounded(write, requestOptions, async (signal) => {
      let response: Response;
      try { response = await fetcher(`/api/data/v1${path}`, { method, headers, credentials: 'same-origin', signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }
      catch { throw new ApiFailure(signal.aborted ? '已停止等待请求。' : '网络请求失败。', signal.aborted ? 'cancelled' : 'network', undefined, undefined, undefined, write); }
      if (signal.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, undefined, write);
      const requestId = response.headers.get('x-request-id') ?? undefined;
      if (response.status === 401) clear();
      if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new ApiFailure('数据接口未返回 JSON。', 'protocol', response.status, undefined, requestId, write);
      let value: unknown;
      try { value = await response.json(); } catch { throw new ApiFailure(signal.aborted ? '已停止等待请求。' : 'JSON 无法解析。', signal.aborted ? 'cancelled' : 'protocol', response.status, undefined, requestId, write); }
      if (signal.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, requestId, write);
      if (!response.ok) {
        let error: ReturnType<typeof parseFailure>;
        try { error = parseFailure(value); } catch { throw new ApiFailure('错误 DTO 不符合合同。', 'protocol', response.status, undefined, requestId, write); }
        throw new ApiFailure(error.message, 'http', response.status, error.code, error.requestId, write && response.status >= 500);
      }
      const expectedStatus = method === 'POST' ? 202 : 200;
      if (response.status !== expectedStatus) throw new ApiFailure('数据接口成功状态码不符合合同。', 'protocol', response.status, undefined, requestId, write);
      try { return parse(value); } catch { throw new ApiFailure('数据章节 DTO 无效。', 'protocol', response.status, undefined, requestId, write); }
    });
  }
  const invalidVersion = <T>() => Promise.reject<T>(new ApiFailure('expectedVersion/expectedRun 必须为正整数。', 'protocol'));
  return {
    clearSessionState: clear,
    async createPracticeNote(documentId, text, opts) {
      const note = await bounded(true, opts, (signal) => base.business.createNote(documentId, text, { signal }));
      // 新 DTO 中 version 来源为 PG，不把旧响应假装成 version=1。
      return request(`/notes/${idPath(parseNote(note).id)}`, parseDataNote, 'GET', opts);
    },
    auth: {
      async csrf(requestOptions) {
        const epoch = generation;
        const result = await bounded(false, requestOptions, (signal) => base.auth.csrf({ signal }));
        if (generation === epoch) token = result;
        return result;
      },
      async login(credentials, requestOptions) {
        const epoch = ++generation; token = undefined;
        return bounded(true, requestOptions, async (signal) => {
          const user = await base.auth.login(credentials, { signal });
          // 旧 auth 明确保存轮换后的 token；通过公开 csrf 方法读取，不反射私有状态。
          const rotated = await base.auth.csrf({ signal });
          if (!signal.aborted && epoch === generation) token = rotated;
          return user;
        });
      },
      me(requestOptions) { return bounded(false, requestOptions, (signal) => base.auth.me({ signal })); },
      async logout(requestOptions) {
        const epoch = ++generation; token = undefined;
        try { await bounded(true, requestOptions, (signal) => base.auth.logout({ signal })); }
        finally { if (epoch === generation) base.clearSessionState(); }
      },
    },
    business: {
      listDocuments(page, opts) {
        if (!Number.isSafeInteger(page.limit) || page.limit < 1 || page.limit > 50 || (page.cursor !== undefined && (page.cursor.length === 0 || page.cursor.length > 1024))) return Promise.reject(new ApiFailure('游标分页参数非法。', 'protocol'));
        const query = new URLSearchParams({ limit: String(page.limit), ...(page.cursor === undefined ? {} : { cursor: page.cursor }) });
        return request(`/documents?${query}`, parseCursorPage, 'GET', opts);
      },
      getDocument(id, opts) { return request(`/documents/${idPath(id)}`, parseDataDocument, 'GET', opts); },
      listNotes(id, opts) { return request(`/documents/${idPath(id)}/notes`, parseDataNotes, 'GET', opts); },
      getNote(id, opts) { return request(`/notes/${idPath(id)}`, parseDataNote, 'GET', opts); },
      updateDocument(id, input, opts) {
        if (!validVersion(input.expectedVersion)) return invalidVersion();
        // 白名单构造，避免意外把 owner/id/timestamps 从选中 DTO 提交。
        const { expectedVersion, title, sourceUrl, tags, content } = input;
        return request(`/documents/${idPath(id)}`, parseDataDocument, 'PATCH', opts, { expectedVersion, ...(title === undefined ? {} : { title }), ...(sourceUrl === undefined ? {} : { sourceUrl }), ...(tags === undefined ? {} : { tags }), ...(content === undefined ? {} : { content }) });
      },
      updateNote(id, input, opts) { return validVersion(input.expectedVersion) ? request(`/notes/${idPath(id)}`, parseDataNote, 'PATCH', opts, { expectedVersion: input.expectedVersion, text: input.text }) : invalidVersion(); },
      importDocument(input, key, opts) { return request('/imports', parseAccepted, 'POST', opts, { title: input.title, sourceUrl: input.sourceUrl, tags: input.tags, content: input.content }, key); },
      submitTask(id, version, key, opts) { return validVersion(version) ? request(`/documents/${idPath(id)}/tasks`, parseAccepted, 'POST', opts, { expectedVersion: version }, key) : invalidVersion(); },
      getTask(id, opts) { return request(`/tasks/${idPath(id)}`, parseTask, 'GET', opts); },
      getResult(id, opts) { return request(`/tasks/${idPath(id)}/result`, parseResult, 'GET', opts); },
      retryTask(id, run, key, opts) { return validVersion(run) ? request(`/tasks/${idPath(id)}/retry`, parseAccepted, 'POST', opts, { expectedRun: run }, key) : invalidVersion(); },
    },
  };
}
