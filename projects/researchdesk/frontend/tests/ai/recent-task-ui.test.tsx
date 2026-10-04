import { act, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import AiReference from '../../src/ai/reference/AiReference';
import { ApiFailure } from '../../src/api/http/client';
import { createAiApis } from '../../src/ai/client';
import { RECENT_TASK_KEY, RECENT_TASK_TTL_MS } from '../../src/ai/reference/recent-task';
import { deferred, document, makeApi, result, task, taskId, user } from './fixtures';

const storageKey = RECENT_TASK_KEY;
beforeEach(() => window.sessionStorage.removeItem(storageKey));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); window.sessionStorage.removeItem(storageKey); });
function seed(overrides = {}) {
  const savedAt = Date.now() - 1000;
  const handle = { version: 1, entry: 'ai-reference', mode: 'learner', ownerId: user.id, taskId, savedAt, expiresAt: savedAt + RECENT_TASK_TTL_MS, ...overrides };
  window.sessionStorage.setItem(storageKey, JSON.stringify(handle)); return handle;
}
function noWrites(api: ReturnType<typeof makeApi>) {
  expect(api.business.createTask).not.toHaveBeenCalled(); expect(api.business.cancelTask).not.toHaveBeenCalled(); expect(api.business.decideApproval).not.toHaveBeenCalled(); expect(api.business.createDocument).not.toHaveBeenCalled();
}

test('C2刷新同一tab从服务端恢复最近任务，不重提业务POST', async () => {
  const api = makeApi();
  const first = render(<AiReference api={api} />);
  await screen.findByText('alice');
  await userEvent.click(screen.getByLabelText(`${document.title} · v1`));
  await userEvent.type(screen.getByLabelText('问题或摘要要求'), '合成资料讲了什么？');
  await userEvent.click(screen.getByRole('button', { name: '提交 AI 任务' }));
  await screen.findByText('running');
  first.unmount();
  vi.mocked(api.business.getTask).mockClear();
  render(<AiReference api={api} />);
  await screen.findByText('alice');
  await waitFor(() => expect(screen.getByLabelText('AI 任务 ID')).toHaveValue(taskId));
  await screen.findByText('running');
  expect(api.business.getTask).toHaveBeenCalledTimes(1);
  expect(api.business.createTask).toHaveBeenCalledTimes(1);
  expect(api.business.cancelTask).not.toHaveBeenCalled();
  expect(api.business.decideApproval).not.toHaveBeenCalled();
});

test.each(['session-401', 'task-401'])('真实HTTP客户端在%s清状态后显式登录仍获得当前CSRF', async initial => {
  if (initial === 'task-401') seed();
  let loggedIn = initial === 'task-401';
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path === '/api/auth/csrf') return json({ csrfToken: 'synthetic-current-csrf' });
    if (path === '/api/auth/me') return loggedIn ? json({ user }) : json({ error: { code: 'SESSION_REQUIRED', message: '合成会话未登录', requestId: 'synthetic' } }, 401);
    if (path === '/api/auth/login') { expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('synthetic-current-csrf'); loggedIn = true; return json({ user, csrfToken: 'synthetic-login-csrf' }); }
    if (path.startsWith('/api/data/v1/documents?')) return json({ items: [document], limit: 20, nextCursor: null });
    if (path === `/api/ai/v1/tasks/${taskId}`) return json({ error: { code: 'SESSION_REQUIRED', message: '合成任务读取会话失效', requestId: 'synthetic' } }, 401);
    throw new Error('未预期的合成HTTP路径');
  });
  const api = createAiApis({ fetcher }); render(<AiReference api={api} />);
  await screen.findByRole('alert'); await screen.findByRole('button', { name: '登录' });
  await userEvent.type(screen.getByLabelText('用户名'), 'alice'); await userEvent.type(screen.getByLabelText('密码'), 'synthetic-only');
  await userEvent.click(screen.getByRole('button', { name: '登录' }));
  await screen.findByText('alice');
  const calls = fetcher.mock.calls;
  const index = calls.findIndex(call => String(call[0]) === '/api/auth/login');
  expect(index).toBeGreaterThan(0); expect(String(calls[index - 1]![0])).toBe('/api/auth/csrf');
  expect(calls.filter(call => call[1]?.method === 'POST').map(call => String(call[0]))).toEqual(['/api/auth/login']);
});

test('身份尚未me确认时不读句柄或请求任务；确认后使用SafeUser.id', async () => {
  seed(); const api = makeApi(); const pending = deferred<typeof user>(); vi.mocked(api.auth.me).mockReturnValue(pending.promise);
  render(<AiReference api={api} />); await waitFor(() => expect(api.auth.me).toHaveBeenCalled());
  expect(api.business.getTask).not.toHaveBeenCalled(); expect(screen.queryByLabelText('AI 任务 ID')).not.toBeInTheDocument();
  await act(async () => pending.resolve(user)); await screen.findByText('running'); expect(api.business.getTask).toHaveBeenCalledWith(taskId, expect.anything()); noWrites(api);
});
test('同username不同ownerId不恢复旧任务，也不请求旧owner任务', async () => {
  seed(); const api = makeApi(); vi.mocked(api.auth.me).mockResolvedValue({ ...user, id: '00000000-0000-4000-8000-000000000088' });
  render(<AiReference api={api} />); await screen.findByText('alice'); await waitFor(() => expect(screen.getByLabelText('AI 任务 ID')).toHaveValue(''));
  expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).not.toHaveBeenCalled(); noWrites(api);
});
test.each(['reference', 'future-mode'])('不同或未知代理模式%s失效而不降级授权', async storedMode => {
  seed({ mode: storedMode }); const api = makeApi(); render(<AiReference api={api} />); await screen.findByText('alice');
  expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).not.toHaveBeenCalled(); noWrites(api);
});
test('当前入口模式改变后只读重验，旧模式句柄不能继续使用', async () => {
  seed(); const api = makeApi(); const view = render(<AiReference api={api} />); await screen.findByText('running');
  vi.stubEnv('VITE_BACKEND_MODE', 'reference'); view.rerender(<AiReference api={api} />);
  await waitFor(() => expect(screen.getByLabelText('AI 任务 ID')).toHaveValue(''));
  expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).toHaveBeenCalledTimes(1); noWrites(api);
});
test.each([401, 503])('me错误%s：只有401失效身份，503保留句柄', async status => {
  const handle = seed(); const api = makeApi(); vi.mocked(api.auth.me).mockRejectedValue(new ApiFailure('合成会话失败', 'http', status));
  render(<AiReference api={api} />); await screen.findByRole('alert');
  expect(window.sessionStorage.getItem(storageKey)).toBe(status === 401 ? null : JSON.stringify(handle)); expect(api.business.getTask).not.toHaveBeenCalled(); noWrites(api);
});
test.each([401, 403, 404, 503])('恢复任务GET错误%s：权限/不存在失效，503保留', async status => {
  const handle = seed(); const api = makeApi(); vi.mocked(api.business.getTask).mockRejectedValue(new ApiFailure('合成读取失败', 'http', status));
  render(<AiReference api={api} />); await screen.findByRole('alert');
  expect(window.sessionStorage.getItem(storageKey)).toBe(status === 503 ? JSON.stringify(handle) : null); noWrites(api);
});
test('恢复任务GET网络失败保留句柄并允许手工读取', async () => {
  const handle = seed(); const api = makeApi(); vi.mocked(api.business.getTask).mockRejectedValueOnce(new ApiFailure('合成网络失败', 'network'));
  render(<AiReference api={api} />); await screen.findByRole('alert'); expect(window.sessionStorage.getItem(storageKey)).toBe(JSON.stringify(handle));
  await userEvent.click(screen.getByRole('button', { name: '读取任务并订阅' })); await screen.findByText('running'); expect(api.business.getTask).toHaveBeenCalledTimes(2); noWrites(api);
});
test('202已受理但首次GET503仍保存句柄；不自动重试受理POST', async () => {
  const api = makeApi(); vi.mocked(api.business.getTask).mockRejectedValue(new ApiFailure('合成暂不可读', 'http', 503)); render(<AiReference api={api} />); await screen.findByText('alice');
  await userEvent.click(screen.getByLabelText(`${document.title} · v1`)); await userEvent.type(screen.getByLabelText('问题或摘要要求'), '合成问题'); await userEvent.click(screen.getByRole('button', { name: '提交 AI 任务' })); await screen.findByRole('alert');
  const saved = JSON.parse(window.sessionStorage.getItem(storageKey)!); expect(saved.taskId).toBe(taskId); expect(saved.ownerId).toBe(user.id); expect(Object.keys(saved).sort()).toEqual(['entry', 'expiresAt', 'mode', 'ownerId', 'savedAt', 'taskId', 'version']); expect(api.business.createTask).toHaveBeenCalledTimes(1);
});
test('受理回调迟到且用户已编辑选择时不写回ID/句柄', async () => {
  const api = makeApi(); const pending = deferred<{ taskId: string; status: 'queued' }>(); vi.mocked(api.business.createTask).mockReturnValue(pending.promise); render(<AiReference api={api} />); await screen.findByText('alice');
  await userEvent.click(screen.getByLabelText(`${document.title} · v1`)); await userEvent.type(screen.getByLabelText('问题或摘要要求'), '合成问题'); await userEvent.click(screen.getByRole('button', { name: '提交 AI 任务' }));
  const nextId = '00000000-0000-4000-8000-000000000099'; await userEvent.type(screen.getByLabelText('AI 任务 ID'), nextId); await act(async () => pending.resolve({ taskId, status: 'queued' }));
  expect(screen.getByLabelText('AI 任务 ID')).toHaveValue(nextId); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).not.toHaveBeenCalled(); expect(api.business.createTask).toHaveBeenCalledTimes(1);
});
test('SSE断线后状态GET403只失效当前任务，网络订阅错误保留', async () => {
  seed(); const api = makeApi(); render(<AiReference api={api} />); await screen.findByText('running'); const failure = vi.mocked(api.business.subscribe).mock.calls[0]![2];
  await act(async () => failure(new ApiFailure('合成断连', 'network'))); expect(window.sessionStorage.getItem(storageKey)).not.toBeNull();
  await userEvent.click(screen.getByRole('button', { name: '读取任务并订阅' })); await screen.findByText('running'); const denied = vi.mocked(api.business.subscribe).mock.calls[1]![2];
  await act(async () => denied(new ApiFailure('合成状态权限拒绝', 'http', 403))); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); noWrites(api);
});
test('不因结果GET的404清除仍存在的任务句柄', async () => {
  const handle = seed(); const api = makeApi(); vi.mocked(api.business.getTask).mockResolvedValue({ ...task, status: 'succeeded', phase: 'done' }); vi.mocked(api.business.getResult).mockRejectedValue(new ApiFailure('合成结果尚不可读', 'http', 404));
  render(<AiReference api={api} />); await screen.findByRole('alert'); expect(window.sessionStorage.getItem(storageKey)).toBe(JSON.stringify(handle)); noWrites(api);
});
test.each(['running', 'queued', 'succeeded', 'waiting_approval', 'cancel_requested', 'cancelled', 'failed'] as const)('恢复%s仅按服务端状态读取/订阅，不重放写入', async status => {
  const handle = seed(); const api = makeApi(); vi.mocked(api.business.getTask).mockResolvedValue({ ...task, status, ...(status === 'waiting_approval' ? { operation: 'archive_proposal', phase: 'approval' } : {}) });
  render(<AiReference api={api} />); await screen.findByText(status); await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('无活动短请求'));
  expect(window.sessionStorage.getItem(storageKey)).toBe(JSON.stringify(handle)); expect(api.business.getResult).toHaveBeenCalledTimes(status === 'succeeded' ? 1 : 0); expect(api.business.getApproval).toHaveBeenCalledTimes(status === 'waiting_approval' ? 1 : 0); expect(api.business.subscribe).toHaveBeenCalledTimes(['succeeded', 'failed', 'cancelled'].includes(status) ? 0 : 1); noWrites(api);
});
test('StrictMode、刷新会话和卸载不提前删句柄，也不延长24h过期策略', async () => {
  const handle = seed(); const api = makeApi(); const view = render(<StrictMode><AiReference api={api} /></StrictMode>); await screen.findByText('running');
  expect(api.business.getTask).toHaveBeenCalledTimes(1); expect(window.sessionStorage.getItem(storageKey)).toBe(JSON.stringify(handle));
  await userEvent.click(screen.getByRole('button', { name: '刷新会话与资料' })); await screen.findByText('running'); expect(api.business.getTask).toHaveBeenCalledTimes(2);
  view.unmount(); expect(window.sessionStorage.getItem(storageKey)).toBe(JSON.stringify(handle)); noWrites(api);
});
test('退出清句柄及页面，未清理其他功能key；迟到恢复不会写回', async () => {
  seed(); window.sessionStorage.setItem('unrelated-learning-key', 'keep'); const api = makeApi(); const pending = deferred<typeof task>(); vi.mocked(api.business.getTask).mockReturnValue(pending.promise);
  render(<AiReference api={api} />); await screen.findByText('alice'); await userEvent.click(screen.getByRole('button', { name: '退出' })); await screen.findByRole('button', { name: '登录' });
  await act(async () => pending.resolve(task)); expect(screen.queryByText('running')).not.toBeInTheDocument(); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(window.sessionStorage.getItem('unrelated-learning-key')).toBe('keep'); window.sessionStorage.removeItem('unrelated-learning-key'); noWrites(api);
});
test('刷新身份变为Bob清掉已读Alice任务与结果，不再次请求旧任务', async () => {
  seed(); const api = makeApi(); const pending = deferred<typeof result>(); vi.mocked(api.business.getTask).mockResolvedValue({ ...task, status: 'succeeded' }); vi.mocked(api.business.getResult).mockReturnValue(pending.promise);
  render(<AiReference api={api} />); await screen.findByText('succeeded');
  // UI短请求中刷新按钮禁用；cookie身份改变将在下一次主动会话确认读取。
  await act(async () => pending.resolve(result)); await screen.findByRole('heading', { name: '已提交结果' });
  vi.mocked(api.auth.me).mockResolvedValue({ id: '00000000-0000-4000-8000-000000000088', username: 'bob' });
  await userEvent.click(screen.getByRole('button', { name: '刷新会话与资料' })); await screen.findByText('bob');
  expect(screen.getByLabelText('AI 任务 ID')).toHaveValue(''); expect(screen.queryByRole('heading', { name: '已提交结果' })).not.toBeInTheDocument(); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).toHaveBeenCalledTimes(1); noWrites(api);
});
test('迟到旧任务404不删除后来选择的有效句柄', async () => {
  seed(); const api = makeApi(); const pending = deferred<typeof task>(); vi.mocked(api.business.getTask).mockReturnValueOnce(pending.promise); render(<AiReference api={api} />); await screen.findByText('alice');
  const nextId = '00000000-0000-4000-8000-000000000099'; const input = screen.getByLabelText('AI 任务 ID'); await userEvent.clear(input); await userEvent.type(input, nextId);
  // 一个旧请求尚未返回时按钮按既有短请求策略禁用；先失效旧回调，再让它结束。
  await act(async () => pending.reject(new ApiFailure('旧任务不存在', 'http', 404))); vi.mocked(api.business.getTask).mockResolvedValue({ ...task, id: nextId }); await userEvent.click(screen.getByRole('button', { name: '读取任务并订阅' })); await screen.findByText('running');
  expect(JSON.parse(window.sessionStorage.getItem(storageKey)!).taskId).toBe(nextId); expect(screen.queryByRole('alert')).not.toBeInTheDocument(); noWrites(api);
});
test.each(['property', 'get', 'set', 'remove'])('sessionStorage %s拒绝时不崩溃且可手动查', async failure => {
  const api = makeApi();
  if (failure === 'property') vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('synthetic denied'); });
  else vi.spyOn(Storage.prototype, failure === 'get' ? 'getItem' : failure === 'set' ? 'setItem' : 'removeItem').mockImplementation(() => { throw new Error('synthetic denied'); });
  render(<AiReference api={api} />); await screen.findByText('alice'); await userEvent.type(screen.getByLabelText('AI 任务 ID'), taskId); await userEvent.click(screen.getByRole('button', { name: '读取任务并订阅' })); await screen.findByText('running');
  await userEvent.click(screen.getByRole('button', { name: '退出' })); await screen.findByRole('button', { name: '登录' }); noWrites(api);
});
test.each(['{bad', JSON.stringify({ version: 1 }), 'x'.repeat(513)])('损坏/过大句柄失效且不进行任务请求 %s', async raw => {
  window.sessionStorage.setItem(storageKey, raw); const api = makeApi(); render(<AiReference api={api} />); await screen.findByText('alice'); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).not.toHaveBeenCalled(); noWrites(api);
});
test.each(['expired', 'future'])('句柄%s不借用deadline恢复终态', async kind => {
  const now = Date.now(); seed({ savedAt: kind === 'expired' ? now - RECENT_TASK_TTL_MS - 1 : now + 60_000, expiresAt: kind === 'expired' ? now - 1 : now + 60_000 + RECENT_TASK_TTL_MS }); const api = makeApi(); render(<AiReference api={api} />); await screen.findByText('alice'); expect(window.sessionStorage.getItem(storageKey)).toBeNull(); expect(api.business.getTask).not.toHaveBeenCalled(); noWrites(api);
});
