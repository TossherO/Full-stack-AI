import { StrictMode } from 'react';
import { test, expect, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AsyncLab } from '../../src/examples/AsyncLab';
import type { RequestOptions } from '../../src/api/contract';
import type { DocumentDetail } from '../../src/types';
import { createStubApi, deferred, documentA, documentB, documents } from './helpers';

const summaryText = () => screen.getByRole('status', { name: '模拟摘要文本' });
async function waitUntilDetailReady() {
  await waitFor(() => expect(screen.getByRole('button', { name: '生成模拟摘要' })).toBeEnabled());
}

test('列表失败明确报错，重新加载可恢复', async () => {
  const user = userEvent.setup();
  const listDocuments = vi.fn().mockRejectedValueOnce(new Error('人工读取失败')).mockResolvedValue(documents);
  render(<AsyncLab api={createStubApi({ listDocuments })} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('人工读取失败');
  await user.click(screen.getByRole('button', { name: '重新加载资料' }));
  expect(await screen.findByRole('button', { name: '打开 测试资料 A' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('合法空列表有明确状态，不能生成摘要', async () => {
  render(<AsyncLab api={createStubApi({ listDocuments: async () => [] })} />);
  expect(await screen.findByText('资料为空，没有可选项目。')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '生成模拟摘要' })).toBeDisabled();
});

test('模拟摘要逐段消费后完成，不依赖真实网络或定时等待', async () => {
  const user = userEvent.setup();
  render(<AsyncLab api={createStubApi()} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('摘要完成（模拟）'));
  expect(summaryText()).toHaveTextContent('第一段。第二段。');
});

test('停止保留首片段；即使接口忽略 abort，晚到片段也不能追加或解析 HTML', async () => {
  const user = userEvent.setup();
  const finish = deferred<void>();
  let signal: AbortSignal | undefined;
  const api = createStubApi({ streamSummary: async function* (_id, options) {
    signal = options?.signal;
    yield '<img src=x onerror=alert(1)>';
    await finish.promise;
    yield '不应出现的旧片段';
  } });
  render(<AsyncLab api={api} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(summaryText()).toHaveTextContent('<img src=x onerror=alert(1)>'));
  await user.click(screen.getByRole('button', { name: '停止模拟摘要' }));
  expect(signal?.aborted).toBe(true);
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('已取消');
  await act(async () => { finish.resolve(undefined); await finish.promise; });
  expect(summaryText()).not.toHaveTextContent('不应出现的旧片段');
  expect(document.querySelector('img')).toBeNull();
});

test('首片段之前停止，旧片段到达也不改变取消状态', async () => {
  const user = userEvent.setup();
  const first = deferred<void>();
  const api = createStubApi({ streamSummary: async function* () { await first.promise; yield '旧首片段'; } });
  render(<AsyncLab api={api} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await user.click(screen.getByRole('button', { name: '停止模拟摘要' }));
  await act(async () => { first.resolve(undefined); await first.promise; });
  expect(summaryText()).not.toHaveTextContent('旧首片段');
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('已取消');
});

test('摘要失败后再次生成从空文本重试并完成', async () => {
  const user = userEvent.setup();
  let attempt = 0;
  const api = createStubApi({ streamSummary: async function* () {
    if (++attempt === 1) { yield '失败前片段'; throw new Error('人工摘要失败'); }
    yield '恢复后的摘要';
  } });
  render(<AsyncLab api={api} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('人工摘要失败');
  expect(summaryText()).toHaveTextContent('失败前片段');
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('摘要完成'));
  expect(summaryText()).toHaveTextContent('恢复后的摘要');
  expect(summaryText()).not.toHaveTextContent('失败前片段');
});

test('A 慢 B 快：不遵守 abort 的旧 A 也不能覆盖当前 B', async () => {
  const user = userEvent.setup();
  const slow = deferred<DocumentDetail>();
  let signalA: AbortSignal | undefined;
  const api = createStubApi({ getDocument: async (id, options) => {
    if (id === documentA.id) { signalA = options?.signal; return slow.promise; }
    return documentB;
  } });
  render(<AsyncLab api={api} />);
  await waitFor(() => expect(signalA).toBeDefined());
  await user.click(screen.getByRole('button', { name: '打开 测试资料 B' }));
  expect(await screen.findByText(documentB.content)).toBeInTheDocument();
  expect(signalA?.aborted).toBe(true);
  await act(async () => { slow.resolve(documentA); await slow.promise; });
  expect(screen.getByText(documentB.content)).toBeInTheDocument();
  expect(screen.queryByText(documentA.content)).not.toBeInTheDocument();
});

test('卸载清理未完成的列表请求，晚到结果不发布', async () => {
  const pending = deferred<typeof documents>();
  let signal: AbortSignal | undefined;
  const api = createStubApi({ listDocuments: async (options) => { signal = options?.signal; return pending.promise; } });
  const view = render(<AsyncLab api={api} />);
  expect(signal).toBeDefined();
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => { pending.resolve(documents); await pending.promise; });
});

test('卸载清理活动摘要；忽略取消的旧生成器晚到也不会写回 UI', async () => {
  const user = userEvent.setup();
  const pending = deferred<void>();
  let signal: AbortSignal | undefined;
  const api = createStubApi({ streamSummary: async function* (_id, options) {
    signal = options?.signal;
    yield '首片段';
    await pending.promise;
    yield '旧片段';
  } });
  const view = render(<AsyncLab api={api} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(summaryText()).toHaveTextContent('首片段'));
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => { pending.resolve(undefined); await pending.promise; });
});

test('StrictMode 重复挂载检查清理首轮请求，最终仍可读取详情', async () => {
  const signals: AbortSignal[] = [];
  const api = createStubApi({ listDocuments: async (options?: RequestOptions) => {
    if (options?.signal) signals.push(options.signal);
    return documents;
  } });
  const view = render(<StrictMode><AsyncLab api={api} /></StrictMode>);
  await waitUntilDetailReady();
  expect(signals.length).toBeGreaterThanOrEqual(2);
  expect(signals[0]?.aborted).toBe(true);
  view.unmount();
  expect(signals.every((signal) => signal.aborted)).toBe(true);
});

test('详情读取失败可以独立重试，不需要重新加载整个列表', async () => {
  const user = userEvent.setup();
  const getDocument = vi.fn().mockRejectedValueOnce(new Error('人工详情失败')).mockResolvedValue(documentA);
  render(<AsyncLab api={createStubApi({ getDocument })} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('人工详情失败');
  await user.click(screen.getByRole('button', { name: '重新读取详情' }));
  expect(await screen.findByText(documentA.content)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '生成模拟摘要' })).toBeEnabled();
});

test('替换 API 后，旧列表晚到不能覆盖新 API 的空状态', async () => {
  const pending = deferred<typeof documents>();
  let oldSignal: AbortSignal | undefined;
  const oldApi = createStubApi({ listDocuments: async (options) => {
    oldSignal = options?.signal;
    return pending.promise;
  } });
  const view = render(<AsyncLab api={oldApi} />);
  view.rerender(<AsyncLab api={createStubApi({ listDocuments: async () => [] })} />);
  expect(await screen.findByText('资料为空，没有可选项目。')).toBeInTheDocument();
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => { pending.resolve(documents); await pending.promise; });
  expect(screen.getByText('资料为空，没有可选项目。')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '打开 测试资料 A' })).not.toBeInTheDocument();
});

test('替换 API 后，旧详情晚到不能改变新 API 的 idle 详情', async () => {
  const pending = deferred<DocumentDetail>();
  let oldSignal: AbortSignal | undefined;
  const oldApi = createStubApi({ getDocument: async (_id, options) => {
    oldSignal = options?.signal;
    return pending.promise;
  } });
  const view = render(<AsyncLab api={oldApi} />);
  await waitFor(() => expect(oldSignal).toBeDefined());
  view.rerender(<AsyncLab api={createStubApi({ listDocuments: async () => [] })} />);
  expect(await screen.findByText('资料为空，没有可选项目。')).toBeInTheDocument();
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => { pending.resolve(documentA); await pending.promise; });
  expect(screen.getByRole('status', { name: '详情读取状态' })).toHaveTextContent('请选择资料');
  expect(screen.queryByText(documentA.content)).not.toBeInTheDocument();
});

test('替换 API 后，旧摘要晚到不能覆盖新错误和 idle 摘要状态', async () => {
  const user = userEvent.setup();
  const pending = deferred<void>();
  let oldSignal: AbortSignal | undefined;
  const oldApi = createStubApi({ streamSummary: async function* (_id, options) {
    oldSignal = options?.signal;
    yield '旧首片段';
    await pending.promise;
    yield '旧后续片段';
  } });
  const view = render(<AsyncLab api={oldApi} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(summaryText()).toHaveTextContent('旧首片段'));
  view.rerender(<AsyncLab api={createStubApi({ listDocuments: async () => { throw new Error('新 API 失败'); } })} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('新 API 失败');
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => { pending.resolve(undefined); await pending.promise; });
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('未开始');
  expect(summaryText()).not.toHaveTextContent('旧首片段');
  expect(summaryText()).not.toHaveTextContent('旧后续片段');
});

test('同一 API 正常重载会清理旧摘要并重新准备详情', async () => {
  const user = userEvent.setup();
  const pending = deferred<void>();
  let signal: AbortSignal | undefined;
  const api = createStubApi({ streamSummary: async function* (_id, options) {
    signal = options?.signal;
    yield '重载前首片段';
    await pending.promise;
    yield '重载前迟到片段';
  } });
  render(<AsyncLab api={api} />);
  await waitUntilDetailReady();
  await user.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  await waitFor(() => expect(summaryText()).toHaveTextContent('重载前首片段'));
  await user.click(screen.getByRole('button', { name: '重新加载资料' }));
  await waitUntilDetailReady();
  expect(signal?.aborted).toBe(true);
  await act(async () => { pending.resolve(undefined); await pending.promise; });
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('未开始');
  expect(summaryText()).not.toHaveTextContent('重载前迟到片段');
});
