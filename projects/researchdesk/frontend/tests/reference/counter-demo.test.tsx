import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CounterDemo } from '../../src/examples/CounterDemo';

test('测试入门：一次点击更新用户可见计数', async () => {
  // 准备：创建用户操作工具，渲染独立教学组件，先确认初始结果。
  const user = userEvent.setup();
  render(<CounterDemo />);
  expect(screen.getByRole('status')).toHaveTextContent('已点击 0 次');

  // 操作：按原生按钮的角色和可访问名称查找，等待一次用户点击。
  await user.click(screen.getByRole('button', { name: '记录点击' }));

  // 断言：检查用户看见的结果，不读取内部 state 或只检查 setter 被调用。
  expect(screen.getByRole('status')).toHaveTextContent('已点击 1 次');
});
