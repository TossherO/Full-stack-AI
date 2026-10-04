import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StateLab } from '../../src/examples/StateLab';
import { documents } from './helpers';

test('标题搜索是派生值，去空白并忽略大小写，不修改输入数据', async () => {
  const user = userEvent.setup();
  const before = structuredClone(documents);
  render(<StateLab documents={documents} />);
  await user.type(screen.getByRole('searchbox', { name: '搜索资料标题' }), ' b ');
  expect(screen.getByRole('button', { name: /^打开 测试资料 B/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^打开 测试资料 A/ })).not.toBeInTheDocument();
  expect(documents).toEqual(before);
});

test('无匹配有空状态；标签过滤不把列表位置当资料身份', async () => {
  const user = userEvent.setup();
  render(<StateLab documents={documents} />);
  await user.click(screen.getByRole('button', { name: /^打开 测试资料 B/ }));
  await user.selectOptions(screen.getByRole('combobox', { name: '资料标签' }), '前端');
  expect(screen.getByRole('heading', { name: '测试资料 B' })).toBeInTheDocument();
  expect(screen.getByText(/当前筛选隐藏了已选资料/)).toBeInTheDocument();
  await user.type(screen.getByRole('searchbox', { name: '搜索资料标题' }), '不存在');
  const listRegion = screen.getByRole('region', { name: '资料列表' });
  expect(within(listRegion).getByRole('status')).toHaveTextContent('没有匹配资料');
});

test('笔记按稳定文档 ID 保存；切换资料不串写', async () => {
  const user = userEvent.setup();
  render(<StateLab documents={documents} />);
  await user.type(screen.getByRole('textbox', { name: '笔记内容' }), '我的笔记 A');
  await user.click(screen.getByRole('button', { name: '保存笔记' }));
  expect(screen.getByRole('status', { name: '笔记保存状态' })).toHaveTextContent('已保存「测试资料 A」');
  await user.click(screen.getByRole('button', { name: /^打开 测试资料 B/ }));
  expect(screen.getByRole('textbox', { name: '笔记内容' })).toHaveValue('');
  await user.type(screen.getByRole('textbox', { name: '笔记内容' }), '我的笔记 B');
  await user.click(screen.getByRole('button', { name: '保存笔记' }));
  await user.click(screen.getByRole('button', { name: /^打开 测试资料 A/ }));
  expect(screen.getByRole('textbox', { name: '笔记内容' })).toHaveValue('我的笔记 A');
  expect(screen.getByText('已保存笔记：我的笔记 A')).toBeInTheDocument();
});

test('收藏使用原生按钮和明确 pressed 状态，可逆且不重复添加', async () => {
  const user = userEvent.setup();
  render(<StateLab documents={documents} />);
  await user.click(screen.getByRole('button', { name: '收藏当前资料' }));
  expect(screen.getByRole('button', { name: '取消收藏当前资料' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: '取消收藏当前资料' }));
  expect(screen.getByRole('button', { name: '收藏当前资料' })).toHaveAttribute('aria-pressed', 'false');
});

test('源列表排序变化后，选中资料保持稳定 ID', async () => {
  const user = userEvent.setup();
  const view = render(<StateLab documents={documents} />);
  await user.click(screen.getByRole('button', { name: /^打开 测试资料 B/ }));
  view.rerender(<StateLab documents={[...documents].reverse()} />);
  expect(screen.getByRole('button', { name: /^打开 测试资料 B/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('heading', { name: '测试资料 B' })).toBeInTheDocument();
});
