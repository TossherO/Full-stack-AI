import { ApiFailure, createHttpApis } from '../api/http/client';
import { parseFailure } from '../api/http/validators';
import type { RequestOptions } from '../api/contract';
import { parseCursorPage, parseDataDocument } from '../data/validators';
import type { AiApis, AiTask, AiTaskInput } from './contracts';
import { terminal } from './contracts';
import { parseAccepted, parseApproval, parseResult, parseSource, parseTask } from './validators';
type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export interface EventStream { addEventListener(type: string, listener: EventListener): void; close(): void; onerror: ((event: Event) => void) | null }
export function createAiApis(options: { fetcher?: Fetcher; timeoutMs?: number; eventSource?: (url: string) => EventStream; reconnectMs?: number } = {}): AiApis {
  const fetcher = options.fetcher ?? ((input, init) => fetch(input, init)); const base = createHttpApis({ fetcher });
  const timeout = options.timeoutMs ?? 8000; if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 30000) throw new Error('timeoutMs 必须为 1–30000');
  const eventSource = options.eventSource ?? ((url) => new EventSource(url));
  let csrf: string | undefined; let epoch = 0; const subscriptions = new Set<() => void>();
  function closeStreams() { for (const close of [...subscriptions]) close(); }
  function clear() { epoch++; csrf = undefined; closeStreams(); base.clearSessionState(); }
  async function bounded<T>(write: boolean, opts: RequestOptions | undefined, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (opts?.signal?.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled');
    const controller = new AbortController(); let expired = false;
    const abort = () => controller.abort(); opts?.signal?.addEventListener('abort', abort, { once: true });
    let rejectAbort: (() => void) | undefined;
    const stopped = new Promise<never>((_resolve, reject) => { rejectAbort = () => reject(new ApiFailure(expired ? '短请求等待超时。' : '已停止等待请求。', 'cancelled', undefined, undefined, undefined, write)); controller.signal.addEventListener('abort', rejectAbort, { once: true }); });
    const timer = setTimeout(() => { expired = true; controller.abort(); }, timeout);
    try { return await Promise.race([operation(controller.signal), stopped]); }
    finally { clearTimeout(timer); opts?.signal?.removeEventListener('abort', abort); if (rejectAbort) controller.signal.removeEventListener('abort', rejectAbort); }
  }
  async function request<T>(path: string, parser: (v: unknown) => T, opts?: RequestOptions, body?: unknown, key?: string, expected = 200): Promise<T> {
    const write = body !== undefined;
    if (write && !csrf) throw new ApiFailure('请先确认当前会话 CSRF token。', 'protocol');
    if (key !== undefined && !/^[A-Za-z0-9_-]{8,80}$/.test(key)) throw new ApiFailure('幂等键需为 8–80 位字母、数字、下划线或连字符。', 'protocol');
    const headers = new Headers({ Accept: 'application/json' });
    if (write) { headers.set('Content-Type', 'application/json'); headers.set('X-CSRF-Token', csrf!); }
    if (key) headers.set('Idempotency-Key', key);
    return bounded(write, opts, async (signal) => {
      let response: Response;
      try { response = await fetcher(path, { method: write ? 'POST' : 'GET', headers, credentials: 'same-origin', signal, ...(write ? { body: JSON.stringify(body) } : {}) }); }
      catch { throw new ApiFailure(signal.aborted ? '已停止等待请求。' : '网络请求失败。', signal.aborted ? 'cancelled' : 'network', undefined, undefined, undefined, write); }
      if (signal.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, undefined, write);
      const requestId = response.headers.get('x-request-id') ?? undefined;
      if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new ApiFailure('AI 接口未返回 JSON。', 'protocol', response.status, undefined, requestId, write);
      let value: unknown; try { value = await response.json(); } catch { throw new ApiFailure('AI JSON 无法解析。', 'protocol', response.status, undefined, requestId, write); }
      if (signal.aborted) throw new ApiFailure('已停止等待请求。', 'cancelled', response.status, undefined, requestId, write);
      if (!response.ok) { let failure: ReturnType<typeof parseFailure>; try { failure = parseFailure(value); } catch { throw new ApiFailure('AI 错误 DTO 无效。', 'protocol', response.status, undefined, requestId, write); } throw new ApiFailure(failure.message, 'http', response.status, failure.code, failure.requestId, write && response.status >= 500); }
      if (response.status !== expected) throw new ApiFailure('AI 成功状态码无效。', 'protocol', response.status, undefined, requestId, write);
      try { return parser(value); } catch { throw new ApiFailure('AI DTO 不符合严格合同。', 'protocol', response.status, undefined, requestId, write); }
    }).catch(failure => { if (failure instanceof ApiFailure && failure.status === 401) clear(); throw failure; });
  }
  const path = (id: string) => `/api/ai/v1/tasks/${encodeURIComponent(id)}`;
  function getTask(id: string, opts?: RequestOptions) { return request(path(id), parseTask, opts); }
  return {
    clearSessionState: clear,
    auth: {
      async csrf(opts) { const current = epoch; const token = await bounded(false, opts, (signal) => base.auth.csrf({ signal })); if (current === epoch) csrf = token; return token; },
      async login(credentials, opts) { closeStreams(); const current = ++epoch; csrf = undefined; return bounded(true, opts, async (signal) => { const user = await base.auth.login(credentials, { signal }); const token = await base.auth.csrf({ signal }); if (!signal.aborted && current === epoch) csrf = token; return user; }); },
      me(opts) { return bounded(false, opts, (signal) => base.auth.me({ signal })); },
      async logout(opts) { closeStreams(); epoch++; csrf = undefined; try { await bounded(true, opts, (signal) => base.auth.logout({ signal })); } finally { base.clearSessionState(); } },
    },
    business: {
      listDocuments(cursor, opts) { const query = new URLSearchParams({ limit: '20', ...(cursor ? { cursor } : {}) }); return request(`/api/data/v1/documents?${query}`, parseCursorPage, opts); },
      async createDocument(input, opts) { const doc = await bounded(true, opts, (signal) => base.business.createDocument(input, { signal })); return request(`/api/data/v1/documents/${encodeURIComponent(doc.id)}`, parseDataDocument, opts); },
      createTask(input, key, opts) {
        if (Array.from(input.question).length < 1 || Array.from(input.question).length > 1000 || input.sources.length < 1 || input.sources.length > 5 || new Set(input.sources.map(x => x.documentId)).size !== input.sources.length || input.sources.some(x => !Number.isSafeInteger(x.expectedVersion) || x.expectedVersion < 1)) return Promise.reject(new ApiFailure('问题与资料版本参数不符合合同。', 'protocol'));
        const body: AiTaskInput = { operation: input.operation, question: input.question, sources: input.sources.map(x => ({ documentId: x.documentId, expectedVersion: x.expectedVersion })), ...(input.config ? { config: { model: input.config.model, embedding: input.config.embedding, chunkSize: input.config.chunkSize, overlap: input.config.overlap, topK: input.config.topK, fault: input.config.fault } } : {}) };
        return request('/api/ai/v1/tasks', parseAccepted, opts, body, key, 202);
      },
      getTask,
      getResult(id, opts) { return request(`${path(id)}/result`, parseResult, opts); },
      getSource(id, opts) { return request(`/api/ai/v1/sources/${encodeURIComponent(id)}`, parseSource, opts); },
      getApproval(id, opts) { return request(`${path(id)}/approval`, parseApproval, opts); },
      decideApproval(id, input, opts) { return request(`${path(id)}/approval`, parseTask, opts, { approvalId: input.approvalId, expectedRevision: input.expectedRevision, decision: input.decision }); },
      cancelTask(id, opts) { return request(`${path(id)}/cancel`, parseTask, opts, {}); },
      subscribe(id, onTask, onError) {
        let closed = false; let recovering = false; let stream: EventStream | undefined; let timer: ReturnType<typeof setTimeout> | undefined; let retries = 0; let revision = 0;
        const controller = new AbortController(); const current = epoch;
        function close() { if (closed) return; closed = true; if (stream) { stream.onerror = null; stream.close(); } if (timer) clearTimeout(timer); controller.abort(); subscriptions.delete(close); }
        function publish(task: AiTask) { if (closed || current !== epoch) return; if (task.id !== id) throw new ApiFailure('SSE 任务 ID 不一致。', 'protocol'); if (task.revision <= revision) return; revision = task.revision; onTask(task); if (terminal(task)) close(); }
        async function disconnected() {
          if (closed || recovering) return; recovering = true;
          if (stream) { stream.onerror = null; stream.close(); }
          try { const task = await getTask(id, { signal: controller.signal }); publish(task); if (!closed && current === epoch) { if (retries++ >= 3) { close(); onError(new ApiFailure('已达到 SSE 重连上限，请手动读取状态。', 'network')); } else timer = setTimeout(connect, (options.reconnectMs ?? 250) * retries); } }
          catch (failure) { if (!closed || (failure instanceof ApiFailure && failure.status === 401)) { close(); onError(failure); } }
          finally { recovering = false; }
        }
        function connect() {
          if (closed || current !== epoch) return;
          try { stream = eventSource(`${path(id)}/events`); stream.addEventListener('task', ((event: MessageEvent<string>) => { try { publish(parseTask(JSON.parse(event.data))); } catch (failure) { close(); onError(failure instanceof ApiFailure ? failure : new ApiFailure('SSE DTO 无效。', 'protocol')); } }) as EventListener); stream.onerror = () => { void disconnected(); }; }
          catch (failure) { close(); onError(failure); }
        }
        subscriptions.add(close); connect(); return close;
      },
    },
  };
}
