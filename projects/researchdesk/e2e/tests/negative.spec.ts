import { test, expect, login, submitAi } from '../fixtures/browser.js';
test('teaching negative: accepted 202 is deliberately mistaken for finished', async ({ page, fixture }) => {
  await login(page, fixture, 'alice');
  await submitAi(page, fixture, 'answer', true);
  test.info().annotations.push({ type: 'deliberate-negative', description: 'accepted-202-is-not-terminal' });
  // Intentionally wrong immediate assertion, in a separate opt-in suite.
  // The controller must observe nonzero; this is never a production change.
  expect(await page.getByRole('heading', { name: '已提交结果', exact: true }).count()).toBe(1);
});
