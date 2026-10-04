import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPublicDescriptor } from './public-descriptor.mjs';
import { captureBrowserSessions, recordSyntheticSetCookies } from './sessions.js';
import { actualBrowserBinary } from './browser-binary.js';
export interface PublicDocument { id: string; title: string; content: string; version: number }
export interface PublicAccount { username: string; password: string }
export interface PublicDescriptor {
  schemaVersion: 1; target: 'test'; mode: 'reference' | 'learner'; runId: string; releaseId: string;
  baseURL: 'http://127.0.0.1:4173'; accounts: Record<'alice' | 'bob', PublicAccount>;
  documents: Record<'alice' | 'bob', PublicDocument[]>;
}
export interface Journey { page: Page; context: BrowserContext; fixture: PublicDescriptor }
const workspace = resolve(process.env.OPS_BROWSER_WORKSPACE ?? resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..'));
export const test = base.extend<{ fixture: PublicDescriptor; sessionCapture: void }>({
  fixture: async ({}, use) => {
    const fixture = readPublicDescriptor(process.env.OPS_BROWSER_PUBLIC ?? resolve(workspace, '.local/ops/browser-public.json')) as PublicDescriptor;
    await use(fixture);
  },
  sessionCapture: [async ({ context, fixture }, use, info) => {
    info.annotations.push({ type: 'actual-browser-version', description: context.browser()!.version() }, { type: 'chromium-sandbox', description: 'true' });
    const binary = await actualBrowserBinary(context.browser()!, workspace);
    info.annotations.push({ type: 'actual-browser-binary', description: JSON.stringify(binary) });
    const finish = captureBrowserSessions(context, workspace, fixture.runId);
    try { await use(); } finally { await finish(); }
  }, { auto: true }],
});
export { expect };
export function pagePath(fixture: PublicDescriptor, kind: 'integration' | 'data' | 'ai') {
  return `/${kind}${fixture.mode === 'reference' ? '-reference' : ''}.html`;
}
export async function login(page: Page, fixture: PublicDescriptor, name: 'alice' | 'bob', kind: 'integration' | 'data' | 'ai' = 'ai') {
  await page.goto(pagePath(fixture, kind));
  await page.getByLabel('用户名', { exact: true }).fill(fixture.accounts[name].username);
  await page.getByLabel('密码', { exact: true }).fill(fixture.accounts[name].password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByText(fixture.accounts[name].username, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '刷新会话与资料', exact: true })).toBeEnabled();
}
export async function readJson(page: Page, path: string) {
  if (!/^\/api\/(?:auth\/|data\/v1\/|ai\/v1\/)/.test(path) || path.includes('://')) throw new Error('Only authenticated public API paths are allowed.');
  const response = await page.request.get(path, { timeout: 10_000 });
  recordSyntheticSetCookies(page.context(), response.headersArray().filter(header => header.name.toLowerCase() === 'set-cookie').map(header => header.value));
  return { status: response.status(), body: await response.json() };
}
export async function browserWrite(page: Page, path: string, body: object) {
  if (!/^\/api\/ai\/v1\/tasks\/[0-9a-f-]+\/(?:approval|cancel)$/.test(path)) throw new Error('Only bounded public approval/cancel supplements are allowed.');
  return page.evaluate(async ({ path, body }) => {
    const token = await (await fetch('/api/auth/csrf', { credentials: 'same-origin' })).json();
    const response = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token.csrfToken }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }, { path, body });
}
export function taskState(page: Page) { return page.locator('p').filter({ hasText: /^业务状态：/ }).first(); }
export async function submitAi(page: Page, fixture: PublicDescriptor, operation: string, slow = false) {
  const source = fixture.documents.alice[0]!;
  await page.getByRole('checkbox', { name: `${source.title} · v${source.version}`, exact: true }).check();
  await page.getByRole('combobox', { name: '任务类型', exact: true }).selectOption(operation);
  // Exact source text supplies >=2 lexical bigrams; no semantic quality claim.
  await page.getByRole('textbox', { name: '问题或摘要要求', exact: true }).fill(source.content.slice(0, 60));
  await page.getByRole('checkbox', { name: '慢 fake（观察进度或取消）', exact: true }).setChecked(slow);
  await page.getByRole('button', { name: '生成新操作的键', exact: true }).click();
  const response = page.waitForResponse(response => response.url().endsWith('/api/ai/v1/tasks') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '提交 AI 任务', exact: true }).click();
  const accepted = await response;
  expect(accepted.status()).toBe(202);
  const value = await accepted.json();
  expect(value.taskId).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByLabel('AI 任务 ID', { exact: true })).toHaveValue(value.taskId);
  return value.taskId as string;
}
export async function waitTask(page: Page, id: string, status: string) {
  await expect.poll(async () => (await readJson(page, `/api/ai/v1/tasks/${id}`)).body.status, { timeout: 45_000, intervals: [250, 500, 1000] }).toBe(status);
}
