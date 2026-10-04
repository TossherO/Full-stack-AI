import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import ReferenceIntegration from '../../src/integration/reference/ReferenceIntegration';
import LearnerIntegration from '../../src/integration/learner/LearnerIntegration';
import { ApiFailure } from '../../src/api/http/client';
import { documentA, documentB, noteA, page, stubApis, userA, userB, deferred } from './fixtures';
import type { HttpDocument, HttpNote } from '../../src/api/http/contracts';

test('learner入口明确TODO，无真实请求或成品CRUD', () => {
  render(<LearnerIntegration />);
  expect(screen.getByRole('button', { name: '登录（尚未连接）' })).toBeDisabled();
  expect(screen.getByText(/这里不自动发送真实业务请求/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '创建资料' })).not.toBeInTheDocument();
});

test('参考启动读取真实合同；空列表不是失败；StrictMode清理旧活动初始化', async () => {
  const api = stubApis(); api.business.listDocuments.mockResolvedValue(page([]));
  const view = render(<StrictMode><ReferenceIntegration api={api} /></StrictMode>);
  expect(await screen.findByText(userA.username, { exact: true })).toBeInTheDocument();
  expect(await screen.findByText('暂无资料，请创建自己的练习资料。')).toBeInTheDocument();
  const signals = api.auth.csrf.mock.calls.map(([options]) => options?.signal);
  expect(signals.some((signal) => signal?.aborted)).toBe(true);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('活动请求：0'));
  view.unmount(); // 已完成的请求无需再 abort；下方另一用例专门验证活动请求卸载。
});

test('参考能创建/修改/删除资料，不把服务器归属字段发回去', async () => {
  const api = stubApis(); api.business.listDocuments.mockResolvedValue(page([]));
  render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await screen.findByText(userA.username, { exact: true });
  await user.type(screen.getByRole('textbox', { name: '资料标题' }), '新资料');
  await user.type(screen.getByRole('textbox', { name: '标签（英文逗号分隔）' }), '甲,乙');
  await user.type(screen.getByRole('textbox', { name: '资料正文' }), '人工内容');
  await user.click(screen.getByRole('button', { name: '创建资料' }));
  await waitFor(() => expect(api.business.createDocument).toHaveBeenCalled());
  expect(api.business.createDocument.mock.calls[0]?.[0]).toEqual({ title: '新资料', sourceUrl: 'https://example.invalid/learning', tags: ['甲', '乙'], content: '人工内容' });
  await waitFor(() => expect(screen.getByRole('button', { name: '保存资料修改' })).toBeEnabled());
  await user.clear(screen.getByRole('textbox', { name: '资料标题' })); await user.type(screen.getByRole('textbox', { name: '资料标题' }), '修改资料');
  await user.click(screen.getByRole('button', { name: '保存资料修改' })); await waitFor(() => expect(api.business.updateDocument).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByRole('button', { name: '删除当前资料' })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: '删除当前资料' })); await waitFor(() => expect(api.business.deleteDocument).toHaveBeenCalledWith(documentA.id, expect.anything()));
  expect(await screen.findByRole('button', { name: '创建资料' })).toBeInTheDocument();
});

test('笔记创建/修改/删除；不可信文本仅作为文本输出', async () => {
  const api = stubApis(); render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(documentA.title) }));
  const unsafe = '<img src=x onerror=alert(1)>人工文本';
  await user.type(await screen.findByRole('textbox', { name: '新笔记内容' }), unsafe);
  await user.click(screen.getByRole('button', { name: '创建笔记' }));
  expect(await screen.findByText(unsafe, { exact: true })).toBeInTheDocument(); expect(document.querySelector('img')).toBeNull();
  await user.click(screen.getByRole('button', { name: '编辑笔记' }));
  await user.clear(screen.getByRole('textbox', { name: '修改笔记内容' })); await user.type(screen.getByRole('textbox', { name: '修改笔记内容' }), '更新笔记');
  await user.click(screen.getByRole('button', { name: '保存笔记修改' })); expect(await screen.findByText('更新笔记', { exact: true })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '删除笔记' })); await waitFor(() => expect(api.business.deleteNote).toHaveBeenCalledWith(noteA.id, expect.anything()));
  await waitFor(() => expect(screen.queryByText('更新笔记', { exact: true })).not.toBeInTheDocument());
});

test('409可解释且不自动重放文档删除', async () => {
  const api = stubApis(); api.business.deleteDocument.mockRejectedValue(new ApiFailure('请先删除笔记', 'http', 409, 'CONFLICT', 'trace-409'));
  render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(documentA.title) }));
  await user.click(await screen.findByRole('button', { name: '删除当前资料' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 409'); expect(screen.getByRole('alert')).toHaveTextContent('trace-409');
  expect(api.business.deleteDocument).toHaveBeenCalledTimes(1);
});

test('退出A并登录B后，不合作的A详情迟到不能显示给B', async () => {
  const api = stubApis(); const old = deferred<HttpDocument>(); api.business.getDocument.mockReturnValueOnce(old.promise);
  render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(documentA.title) }));
  await user.click(screen.getByRole('button', { name: '退出' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '登录' })).toBeEnabled());
  api.business.listDocuments.mockResolvedValue(page([documentB]));
  await user.type(screen.getByRole('textbox', { name: '用户名' }), userB.username); await user.type(screen.getByLabelText('密码'), '人工密码');
  await user.click(screen.getByRole('button', { name: '登录' }));
  expect(await screen.findByText(userB.username, { exact: true })).toBeInTheDocument(); await screen.findByRole('button', { name: new RegExp(documentB.title) });
  await act(async () => { old.resolve(documentA); });
  expect(screen.queryByDisplayValue(documentA.title)).not.toBeInTheDocument(); expect(screen.queryByText(documentA.title, { exact: true })).not.toBeInTheDocument();
});

test('停止等待不伪称撤销；迟到写结果不恢复身份或笔记', async () => {
  const api = stubApis(); const late = deferred<HttpNote>(); api.business.createNote.mockReturnValue(late.promise);
  render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(documentA.title) }));
  await user.type(await screen.findByRole('textbox', { name: '新笔记内容' }), '迟到写入'); await user.click(screen.getByRole('button', { name: '创建笔记' }));
  await user.click(screen.getByRole('button', { name: '停止等待（不撤销写入）' }));
  expect(screen.getByRole('status')).toHaveTextContent('结果未确认'); expect(screen.queryByText(userA.username, { exact: true })).not.toBeInTheDocument();
  expect(api.business.createNote.mock.calls[0]?.[2]?.signal?.aborted).toBe(true);
  await act(async () => { late.resolve({ ...noteA, text: '迟到写入' }); });
  expect(screen.queryByText('迟到写入', { exact: true })).not.toBeInTheDocument(); expect(api.business.createNote).toHaveBeenCalledTimes(1);
});

test('卸载abort活动业务请求，迟到结果不更新已卸载页面', async () => {
  const api = stubApis(); const late = deferred<HttpDocument>(); api.business.getDocument.mockReturnValue(late.promise);
  const view = render(<ReferenceIntegration api={api} />); const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: new RegExp(documentA.title) })); view.unmount();
  expect(api.business.getDocument.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  await act(async () => { late.resolve(documentA); }); expect(screen.queryByText(documentA.title)).not.toBeInTheDocument();
});
