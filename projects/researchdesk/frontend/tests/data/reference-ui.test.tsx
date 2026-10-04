import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import DataReference from '../../src/data/reference/DataReference';
import DataLearner from '../../src/data/learner/DataLearner';
import { ApiFailure } from '../../src/api/http/client';
import { accepted, deferred, document, makeApi, note, otherUser, task } from './fixtures';

async function select() { await screen.findByRole('button', { name: new RegExp(document.title) }); await userEvent.click(screen.getByRole('button', { name: new RegExp(document.title) })); await screen.findByRole('button', { name: '按当前版本保存资料' }); }
test('默认learner页面全禁用，没有隐式业务请求', () => { render(<DataLearner />); for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled(); expect(screen.getByText(/初始禁用业务按钮/)).toBeInTheDocument(); });
test('资料409保留输入和旧基线；显式读服务器后仍不自动重放', async () => {
  const api = makeApi(); vi.mocked(api.business.updateDocument).mockRejectedValue(new ApiFailure('版本冲突', 'http', 409)); render(<DataReference api={api} />); await select();
  const title = screen.getByLabelText('资料标题'); await userEvent.clear(title); await userEvent.type(title, '我的未覆盖草稿'); await userEvent.click(screen.getByRole('button', { name: '按当前版本保存资料' }));
  await screen.findByRole('alert'); expect(title).toHaveValue('我的未覆盖草稿'); expect(api.business.updateDocument).toHaveBeenCalledTimes(1);
  vi.mocked(api.business.getDocument).mockResolvedValue({ ...document, title: '别人的新标题', version: 2 }); await userEvent.click(screen.getByRole('button', { name: '读取服务器版本（保留输入）' })); await screen.findByRole('button', { name: /采用服务器基线/ });
  expect(title).toHaveValue('我的未覆盖草稿'); expect(api.business.updateDocument).toHaveBeenCalledTimes(1);
});
test('笔记409保留草稿，读取新version不自动采用或重放', async () => {
  const api = makeApi(); vi.mocked(api.business.updateNote).mockRejectedValue(new ApiFailure('版本冲突', 'http', 409)); render(<DataReference api={api} />); await select(); await userEvent.click(screen.getByRole('button', { name: '编辑笔记 v1' }));
  const textarea = screen.getByLabelText('笔记草稿'); await userEvent.clear(textarea); await userEvent.type(textarea, '未保存笔记草稿'); await userEvent.click(screen.getByRole('button', { name: '按当前版本保存笔记' })); await screen.findByRole('alert');
  expect(textarea).toHaveValue('未保存笔记草稿'); vi.mocked(api.business.getNote).mockResolvedValue({ ...note, text: '服务器新笔记', version: 2 }); await userEvent.click(screen.getByRole('button', { name: '读取服务器笔记（保留输入）' })); await screen.findByText('服务器新笔记');
  expect(textarea).toHaveValue('未保存笔记草稿'); expect(api.business.updateNote).toHaveBeenCalledTimes(1); expect(screen.getByText('笔记编辑基线 v1')).toBeInTheDocument();
});
test('同键重复导入由用户主动提交且保持键，显示受理而非已完成', async () => {
  const api = makeApi(); render(<DataReference api={api} />); await screen.findByText('alice'); await userEvent.type(screen.getByLabelText('资料标题'), '手工文本'); await userEvent.type(screen.getByLabelText('人工正文'), 'alpha beta');
  const key = (screen.getByLabelText('幂等键') as HTMLInputElement).value; await userEvent.click(screen.getByRole('button', { name: '导入资料并提交任务' })); await screen.findByText(new RegExp(accepted.taskId)); await userEvent.click(screen.getByRole('button', { name: '导入资料并提交任务' }));
  await waitFor(() => expect(api.business.importDocument).toHaveBeenCalledTimes(2)); expect(vi.mocked(api.business.importDocument).mock.calls.every((call) => call[1] === key)).toBe(true); expect(api.business.getResult).not.toHaveBeenCalled();
});
test('任务结果明确旧版本，不当作当前正文完成', async () => {
  const api = makeApi(); vi.mocked(api.business.getDocument).mockResolvedValue({ ...document, version: 2 }); render(<DataReference api={api} />); await select();
  await userEvent.type(screen.getByLabelText('任务 ID'), task.id); await userEvent.click(screen.getByRole('button', { name: '读取任务状态' })); await screen.findByRole('button', { name: '读取任务结果' }); await userEvent.click(screen.getByRole('button', { name: '读取任务结果' })); await screen.findByText(/这是旧版本结果/);
});
test('failed才允许显式重跑，包含旧run和原输入框幂等键', async () => {
  const api = makeApi(); vi.mocked(api.business.getTask).mockResolvedValue({ ...task, status: 'failed', run: 2, lastError: { code: 'FAKE_ERROR', message: '教学失败' } }); render(<DataReference api={api} />); await screen.findByText('alice');
  await userEvent.type(screen.getByLabelText('任务 ID'), task.id); await userEvent.click(screen.getByRole('button', { name: '读取任务状态' })); const button = await screen.findByRole('button', { name: /显式重跑 failed/ }); const key = (screen.getByLabelText('幂等键') as HTMLInputElement).value; await userEvent.click(button);
  expect(api.business.retryTask).toHaveBeenCalledWith(task.id, 2, key, expect.anything());
});
test('退出清草稿，迟到旧任务不能污染新身份', async () => {
  const api = makeApi(); const late = deferred<typeof task>(); vi.mocked(api.business.getTask).mockReturnValue(late.promise); render(<DataReference api={api} />); await screen.findByText('alice');
  await userEvent.type(screen.getByLabelText('资料标题'), 'alice私有草稿'); await userEvent.type(screen.getByLabelText('任务 ID'), task.id); await userEvent.click(screen.getByRole('button', { name: '读取任务状态' })); await userEvent.click(screen.getByRole('button', { name: '退出' }));
  await screen.findByRole('button', { name: '登录' }); vi.mocked(api.auth.login).mockResolvedValue(otherUser); vi.mocked(api.business.listDocuments).mockResolvedValue({ items: [], limit: 5, nextCursor: null });
  await userEvent.type(screen.getByLabelText('用户名'), 'bob'); await userEvent.type(screen.getByLabelText('密码'), '人工密码'); await userEvent.click(screen.getByRole('button', { name: '登录' })); await screen.findByText('bob'); late.resolve(task);
  await waitFor(() => expect(screen.getByLabelText('资料标题')).toHaveValue('')); expect(screen.getByLabelText('任务 ID')).toHaveValue(''); expect(screen.queryByText(/业务状态：/)).not.toBeInTheDocument();
});
test('401清身份与资料，写失败不自动重投', async () => {
  const api = makeApi(); vi.mocked(api.business.updateDocument).mockRejectedValue(new ApiFailure('会话失效', 'http', 401)); render(<DataReference api={api} />); await select(); await userEvent.click(screen.getByRole('button', { name: '按当前版本保存资料' })); await screen.findByRole('alert');
  expect(screen.getByRole('button', { name: '登录' })).toBeInTheDocument(); expect(screen.queryByLabelText('资料标题')).not.toBeInTheDocument(); expect(api.business.updateDocument).toHaveBeenCalledTimes(1);
});
