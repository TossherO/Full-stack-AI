import { StrictMode } from 'react';
import { afterEach, beforeEach, test, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AsyncLab } from '../../src/examples/AsyncLab';
import { createMockApi } from '../../src/mocks/mockApi';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  try {
    cleanup();
    // 先验证真实清理，绝不先 clearAllTimers 把泄漏藏掉。
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

test('真实 Mock＋StrictMode：活动详情卸载后立即清理 timer', async () => {
  const api = createMockApi({ listDelayMs: 10, detailDelayMs: 1000 });
  const view = render(<StrictMode><AsyncLab api={api} /></StrictMode>);
  expect(vi.getTimerCount()).toBe(1);
  await advance(10);
  expect(screen.getByRole('status', { name: '详情读取状态' })).toHaveTextContent('正在读取详情');
  expect(vi.getTimerCount()).toBe(1);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
  await advance(1000);
  expect(vi.getTimerCount()).toBe(0);
});

test('真实 Mock＋StrictMode：首片段前卸载活动摘要清理 timer', async () => {
  const api = createMockApi({ listDelayMs: 10, detailDelayMs: 10, chunkDelayMs: 500 });
  const view = render(<StrictMode><AsyncLab api={api} /></StrictMode>);
  await advance(10);
  await advance(10);
  expect(screen.getByRole('button', { name: '生成模拟摘要' })).toBeEnabled();
  // 此文件专测 Mock 资源，用同步事件避免用户交互工具的调度 timer 混入计数。
  // 完整用户交互已在 async.test.tsx 中用 user-event 覆盖。
  fireEvent.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('等待首片段');
  expect(vi.getTimerCount()).toBe(1);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
  await advance(1000);
  expect(vi.getTimerCount()).toBe(0);
});

test('真实 Mock：生成中切空列表条件，旧 timer 取消，新列表完成后 timer 为零', async () => {
  render(<StrictMode><AsyncLab /></StrictMode>);
  await advance(150);
  await advance(150);
  fireEvent.click(screen.getByRole('button', { name: '生成模拟摘要' }));
  expect(vi.getTimerCount()).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: '空列表条件' }));
  // 只剩新列表的 timer，不允许旧摘要和新列表各留一个。
  expect(vi.getTimerCount()).toBe(1);
  await advance(150);
  expect(screen.getByText('资料为空，没有可选项目。')).toBeInTheDocument();
  expect(screen.getByRole('status', { name: '摘要状态' })).toHaveTextContent('未开始');
  expect(vi.getTimerCount()).toBe(0);
  await advance(1000);
  expect(screen.getByRole('status', { name: '模拟摘要文本' })).toHaveTextContent('尚无摘要文本');
  expect(vi.getTimerCount()).toBe(0);
});
