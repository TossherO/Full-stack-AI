import type { RequestOptions } from '../contract';
import type { HttpApis } from './contracts';
import { parseCsrf, parseDocument, parseFailure, parseLogin, parseMe, parseNote, parseNotes, parsePage } from './validators';

export type FailureKind = 'http' | 'protocol' | 'network' | 'cancelled';
export class ApiFailure extends Error {
  readonly name = 'ApiFailure';
  constructor(
    message: string,
    readonly kind: FailureKind,
    readonly status?: number,
    readonly code?: string,
    readonly requestId?: string,
    readonly outcomeUnknown = false,
  ) { super(message); }
}
export function describeFailure(error: unknown): string {
  if (!(error instanceof ApiFailure)) return '发生未预期错误，请查看脱敏日志。';
  const status = error.status === undefined ? '' : `（HTTP ${error.status}）`;
  const trace = error.requestId ? `；requestId：${error.requestId}` : '';
  const uncertain = error.outcomeUnknown ? '；写操作结果未确认，请刷新核对，不要直接重复提交。' : '';
  return `${error.message}${status}${trace}${uncertain}`;
}
type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** 只请求固定同源 /api；无自动登录、自动重试或自动重放写入。 */
export function createHttpApis(options: { fetcher?: Fetcher } = {}): HttpApis {
  const fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
  let csrfToken: string | undefined;
  let authGeneration = 0;

  async function request<T>(path: string, parse: ((value: unknown) => T) | undefined, method: Method, requestOptions?: RequestOptions, body?: unknown): Promise<T> {
    const write = method !== 'GET';
    const headers = new Headers({ Accept: 'application/json' });
    if (write) {
      if (!csrfToken) throw new ApiFailure('请先获取当前会话 CSRF token，再提交写请求。', 'protocol');
      headers.set('X-CSRF-Token', csrfToken);
    }
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    const signal = requestOptions?.signal;
    if (signal?.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled');
    let response: Response;
    try {
      response = await fetcher(`/api${path}`, { method, headers, credentials: 'same-origin', signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    } catch (error) {
      const aborted = signal?.aborted || (error instanceof Error && error.name === 'AbortError');
      throw new ApiFailure(aborted ? '已停止等待请求。' : '网络请求失败，请确认 API 和同源代理已启动。', aborted ? 'cancelled' : 'network', undefined, undefined, undefined, write);
    }
    if (signal?.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, undefined, write);
    const requestId = response.headers.get('x-request-id') ?? undefined;
    if (response.ok && parse === undefined) {
      if (response.status !== 204) throw new ApiFailure('接口未返回约定的 204 空响应。', 'protocol', response.status, undefined, requestId, write);
      return undefined as T;
    }
    if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      throw new ApiFailure('接口没有返回 JSON；可能是错误代理或 HTML 回退。', 'protocol', response.status, undefined, requestId, write);
    }
    let value: unknown;
    try { value = await response.json(); } catch (failure) {
      if (signal?.aborted || (failure instanceof Error && failure.name === 'AbortError')) {
        throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, requestId, write);
      }
      throw new ApiFailure('接口返回的 JSON 无法解析。', 'protocol', response.status, undefined, requestId, write);
    }
    if (signal?.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, requestId, write);
    if (!response.ok) {
      let failure: ReturnType<typeof parseFailure>;
      try { failure = parseFailure(value); } catch {
        throw new ApiFailure('接口错误响应不符合合同。', 'protocol', response.status, undefined, requestId, write);
      }
      throw new ApiFailure(failure.message, 'http', response.status, failure.code, failure.requestId, write && response.status >= 500);
    }
    if (!parse) throw new ApiFailure('接口没有返回约定的空响应。', 'protocol', response.status, undefined, requestId, write);
    try { return parse(value); } catch {
      throw new ApiFailure('接口数据不符合运行时 DTO 合同。', 'protocol', response.status, undefined, requestId, write);
    }
  }
  const get = <T>(path: string, parse: (value: unknown) => T, options?: RequestOptions) => request(path, parse, 'GET', options);
  const pathId = (id: string) => encodeURIComponent(id);
  return {
    clearSessionState() { authGeneration += 1; csrfToken = undefined; },
    auth: {
      async csrf(options) {
        const generation = authGeneration;
        const token = await get('/auth/csrf', parseCsrf, options);
        if (generation === authGeneration) csrfToken = token;
        return token;
      },
      async login(credentials, options) {
        const generation = ++authGeneration;
        const result = await request('/auth/login', parseLogin, 'POST', options, credentials);
        if (generation === authGeneration) csrfToken = result.csrfToken;
        return result.user;
      },
      me(options) { return get('/auth/me', parseMe, options); },
      async logout(options) {
        const generation = ++authGeneration;
        try { await request<void>('/auth/logout', undefined, 'POST', options); }
        finally { if (generation === authGeneration) csrfToken = undefined; }
      },
    },
    business: {
      listDocuments(page, options) {
        if (!Number.isSafeInteger(page.limit) || page.limit < 1 || page.limit > 100 || !Number.isSafeInteger(page.offset) || page.offset < 0) {
          return Promise.reject(new ApiFailure('分页参数非法。', 'protocol'));
        }
        return get(`/documents?limit=${page.limit}&offset=${page.offset}`, parsePage, options);
      },
      getDocument(id, options) { return get(`/documents/${pathId(id)}`, parseDocument, options); },
      createDocument(input, options) { return request('/documents', parseDocument, 'POST', options, input); },
      updateDocument(id, input, options) { return request(`/documents/${pathId(id)}`, parseDocument, 'PATCH', options, input); },
      deleteDocument(id, options) { return request<void>(`/documents/${pathId(id)}`, undefined, 'DELETE', options); },
      listNotes(documentId, options) { return get(`/documents/${pathId(documentId)}/notes`, parseNotes, options); },
      getNote(id, options) { return get(`/notes/${pathId(id)}`, parseNote, options); },
      createNote(documentId, text, options) { return request(`/documents/${pathId(documentId)}/notes`, parseNote, 'POST', options, { text }); },
      updateNote(id, text, options) { return request(`/notes/${pathId(id)}`, parseNote, 'PATCH', options, { text }); },
      deleteNote(id, options) { return request<void>(`/notes/${pathId(id)}`, undefined, 'DELETE', options); },
    },
  };
}
