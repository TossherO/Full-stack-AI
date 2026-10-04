import { expect, login, readJson, browserWrite, pagePath, submitAi, taskState, waitTask, type Journey } from '../fixtures/browser.js';
import { captureBrowserSessions } from '../fixtures/sessions.js';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export async function session({ page, context, fixture }: Journey) {
  await page.goto(pagePath(fixture, 'ai'));
  const before = (await readJson(page, '/api/auth/csrf')).body.csrfToken;
  await login(page, fixture, 'alice');
  const after = (await readJson(page, '/api/auth/csrf')).body.csrfToken;
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.getByText(fixture.accounts.alice.username, { exact: true })).toBeVisible();
  const oldPage = await context.newPage();
  await oldPage.goto(pagePath(fixture, 'ai'));
  await expect(oldPage.getByText(fixture.accounts.alice.username, { exact: true })).toBeVisible();
  const loggedOut = page.waitForResponse(response => response.url().endsWith('/api/auth/logout'));
  await page.getByRole('button', { name: '退出', exact: true }).click();
  expect((await loggedOut).status()).toBe(204);
  await expect(page.getByLabel('用户名', { exact: true })).toBeVisible();
  expect((await readJson(oldPage, '/api/auth/me')).status).toBe(401);
  expect((await readJson(oldPage, `/api/data/v1/documents/${fixture.documents.alice[0]!.id}`)).status).toBe(401);
  await oldPage.reload();
  await expect(oldPage.getByLabel('用户名', { exact: true })).toBeVisible();
  await expect(oldPage.getByText(fixture.documents.alice[0]!.content, { exact: true })).toHaveCount(0);
  await oldPage.close();
}
export async function documentsAndNotes({ page, context, fixture }: Journey) {
  await login(page, fixture, 'alice', 'integration');
  const created: { id: string; title: string }[] = [];
  for (const suffix of ['甲', '乙']) {
    await page.getByRole('button', { name: '切换到新建资料', exact: true }).click();
    const title = `O1_${fixture.runId.slice(0, 12)}_${suffix}`;
    await page.getByLabel('资料标题', { exact: true }).fill(title);
    await page.getByRole('textbox', { name: '资料正文', exact: true }).fill(`这是${title}的合成资料。只有当前批次测试可以读写。`);
    const response = page.waitForResponse(response => response.url().endsWith('/api/documents') && response.request().method() === 'POST');
    await page.getByRole('button', { name: '创建资料', exact: true }).click();
    const received = await response; expect(received.status()).toBe(201);
    created.push({ id: (await received.json()).id, title });
  }
  const doc = created[1]!;
  await page.getByRole('textbox', { name: '新笔记内容', exact: true }).fill('初稿：先比较版本。');
  await page.getByRole('button', { name: '创建笔记', exact: true }).click();
  await expect(page.getByText('初稿：先比较版本。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '编辑笔记', exact: true }).click();
  await page.getByRole('textbox', { name: '修改笔记内容', exact: true }).fill('修订：冲突时保留输入。');
  await page.getByRole('button', { name: '保存笔记修改', exact: true }).click();
  await expect(page.getByText('修订：冲突时保留输入。', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: new RegExp(doc.title) }).click();
  await expect(page.getByText('修订：冲突时保留输入。', { exact: true })).toBeVisible();
  await page.goto(pagePath(fixture, 'data'));
  await page.getByRole('button', { name: new RegExp(doc.title) }).click();
  await expect(page.getByRole('textbox', { name: '人工正文', exact: true })).not.toHaveValue('');
  const stale = await context.newPage();
  await stale.goto(pagePath(fixture, 'data'));
  await stale.getByRole('button', { name: new RegExp(doc.title) }).click();
  await expect(stale.getByRole('button', { name: '按当前版本保存资料', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: '人工正文', exact: true }).fill('新版本：已经保存。');
  const saved = page.waitForResponse(response => response.url().endsWith(`/api/data/v1/documents/${doc.id}`) && response.request().method() === 'PATCH');
  await page.getByRole('button', { name: '按当前版本保存资料', exact: true }).click();
  const updated = await saved; expect(updated.status()).toBe(200);
  expect((await updated.json()).content).toBe('新版本：已经保存。');
  // A follow-up cursor refresh replaces the generic status notice. Persisted data,
  // the real PATCH response and visible draft are stable completion contracts.
  await expect(page.getByRole('textbox', { name: '人工正文', exact: true })).toHaveValue('新版本：已经保存。');
  await stale.getByRole('textbox', { name: '人工正文', exact: true }).fill('旧基线上的草稿：必须保留。');
  const conflict = stale.waitForResponse(response => response.url().endsWith(`/api/data/v1/documents/${doc.id}`) && response.request().method() === 'PATCH');
  await stale.getByRole('button', { name: '按当前版本保存资料', exact: true }).click();
  expect((await conflict).status()).toBe(409);
  await expect(stale.getByRole('alert')).toContainText('不会自动覆盖或重放');
  await expect(stale.getByRole('textbox', { name: '人工正文', exact: true })).toHaveValue('旧基线上的草稿：必须保留。');
  expect((await readJson(page, `/api/data/v1/documents/${doc.id}`)).body.content).toBe('新版本：已经保存。');
  await stale.close();
}
export async function isolation({ page, context, fixture }: Journey) {
  await login(page, fixture, 'alice');
  const bob = await context.browser()!.newContext({ baseURL: fixture.baseURL });
  const finish = captureBrowserSessions(bob, resolve(process.env.OPS_BROWSER_WORKSPACE ?? resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..')), fixture.runId);
  try {
    const other = await bob.newPage(); await login(other, fixture, 'bob');
    await expect(other.getByRole('checkbox', { name: `${fixture.documents.bob[0]!.title} · v${fixture.documents.bob[0]!.version}`, exact: true })).toBeVisible();
    await expect(other.getByRole('checkbox', { name: new RegExp(fixture.documents.alice[0]!.title) })).toHaveCount(0);
    const forbidden = await readJson(other, `/api/data/v1/documents/${fixture.documents.alice[0]!.id}`);
    expect(forbidden.status).toBe(404);
    expect(JSON.stringify(forbidden.body)).not.toContain(fixture.documents.alice[0]!.content);
    // Alice starts a real task; Bob may neither query, subscribe nor cancel it.
    const id = await submitAi(page, fixture, 'answer', true);
    expect((await readJson(other, `/api/ai/v1/tasks/${id}`)).status).toBe(404);
    expect((await browserWrite(other, `/api/ai/v1/tasks/${id}/cancel`, {})).status).toBe(404);
    const eventStatus = await other.evaluate(async id => { const response = await fetch(`/api/ai/v1/tasks/${id}/events`, { credentials: 'same-origin' }); await response.body?.cancel(); return response.status; }, id);
    expect(eventStatus).toBe(404);
    // An opener/copied tab can inherit Alice's sessionStorage, but that is not authority.
    const copiedHandle = await page.evaluate(() => sessionStorage.getItem('researchdesk.ai-reference.recent-task.v1'));
    expect(copiedHandle).not.toBeNull();
    await other.evaluate(raw => sessionStorage.setItem('researchdesk.ai-reference.recent-task.v1', raw!), copiedHandle);
    let restoredReads = 0; let restoredWrites = 0;
    const copiedWatch = (request: { url(): string; method(): string }) => {
      if (request.url().endsWith(`/api/ai/v1/tasks/${id}`) && request.method() === 'GET') restoredReads++;
      if (request.url().includes('/api/') && request.method() === 'POST') restoredWrites++;
    };
    other.on('request', copiedWatch);
    await other.reload();
    await expect(other.getByText(fixture.accounts.bob.username, { exact: true })).toBeVisible();
    await expect(other.getByRole('status')).toContainText('无活动短请求');
    await expect(other.getByLabel('AI 任务 ID', { exact: true })).toHaveValue('');
    expect(await other.evaluate(() => sessionStorage.getItem('researchdesk.ai-reference.recent-task.v1'))).toBeNull();
    expect(restoredReads).toBe(0); expect(restoredWrites).toBe(0); other.off('request', copiedWatch);
    await waitTask(page, id, 'succeeded');
    await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toBeVisible();
    // Same browser context, not merely two isolated contexts: logout clears Alice's handle.
    const loggedOut = page.waitForResponse(response => response.url().endsWith('/api/auth/logout'));
    await page.getByRole('button', { name: '退出', exact: true }).click();
    expect((await loggedOut).status()).toBe(204);
    await expect(page.getByLabel('用户名', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('researchdesk.ai-reference.recent-task.v1'))).toBeNull();
    let oldTaskReads = 0;
    const identityWatch = (request: { url(): string; method(): string }) => { if (request.url().endsWith(`/api/ai/v1/tasks/${id}`) && request.method() === 'GET') oldTaskReads++; };
    page.on('request', identityWatch);
    await login(page, fixture, 'bob');
    await expect(page.getByText(fixture.accounts.bob.username, { exact: true })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('无活动短请求');
    await expect(page.getByLabel('AI 任务 ID', { exact: true })).toHaveValue('');
    await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: new RegExp(fixture.documents.alice[0]!.title) })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('researchdesk.ai-reference.recent-task.v1'))).toBeNull();
    expect(oldTaskReads).toBe(0); page.off('request', identityWatch);
  } finally { await finish(); await bob.close(); }
}
export async function tasksAndCitations({ page, fixture }: Journey) {
  await login(page, fixture, 'alice', 'data');
  const source = fixture.documents.alice[0]!;
  await page.getByRole('button', { name: new RegExp(source.title) }).click();
  const accepted = page.waitForResponse(response => response.url().endsWith(`/api/data/v1/documents/${source.id}/tasks`) && response.request().method() === 'POST');
  await page.getByRole('button', { name: '为当前版本提交任务', exact: true }).click();
  expect((await accepted).status()).toBe(202);
  const dataId = (await (await accepted).json()).taskId;
  await expect.poll(async () => (await readJson(page, `/api/data/v1/tasks/${dataId}`)).body.status, { timeout: 45_000, intervals: [250, 500, 1000] }).toBe('succeeded');
  await page.getByRole('button', { name: '读取任务状态', exact: true }).click();
  await expect(taskState(page)).toContainText('succeeded');
  await page.getByRole('button', { name: '读取任务结果', exact: true }).click();
  await expect(page.getByRole('heading', { name: new RegExp('固定输入版本.*的结果') })).toBeVisible();
  await page.addInitScript(() => {
    const history: { phase: string; status: string }[] = [];
    Object.assign(window, { __opsAiHistory: history });
    const observe = () => {
      for (const p of document.querySelectorAll('p')) {
        const found = /^业务状态：([^·]+) · 阶段：([^·]+) ·/.exec(p.textContent ?? '');
        if (found && history.length < 200) {
          const item = { status: found[1]!.trim(), phase: found[2]!.trim() };
          if (history.at(-1)?.phase !== item.phase || history.at(-1)?.status !== item.status) history.push(item);
        }
      }
    };
    document.addEventListener('DOMContentLoaded', () => { new MutationObserver(observe).observe(document.body, { subtree: true, childList: true, characterData: true }); observe(); });
  });
  await page.goto(pagePath(fixture, 'ai'));
  const id = await submitAi(page, fixture, 'answer', true);
  await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toBeVisible({ timeout: 45_000 });
  const phases = await page.evaluate(() => {
    const history = (window as typeof window & { __opsAiHistory: { phase: string; status: string }[] }).__opsAiHistory;
    return [...new Set(history.filter(x => !['succeeded', 'failed', 'cancelled'].includes(x.status) && !['queued', 'done'].includes(x.phase)).map(x => x.phase))];
  });
  expect(phases.length, 'At least three distinct actual UI stages before terminal state').toBeGreaterThanOrEqual(3);
  await page.getByRole('button', { name: /^查看引用快照 v/ }).first().click();
  await expect(page.getByRole('heading', { name: new RegExp(`引用原文快照：${source.title}`) })).toBeVisible();
  const quote = await page.locator('blockquote').innerText();
  expect(source.content).toContain(quote);
  await expect(page.getByText(`引用 v${source.version}；当前 v${source.version}。`, { exact: true })).toBeVisible();
  let posts = 0;
  const watch = (request: { url(): string; method(): string }) => { if (request.url().includes('/api/') && request.method() === 'POST') posts++; };
  page.on('request', watch);
  await page.reload();
  await expect(page.getByLabel('AI 任务 ID', { exact: true })).toHaveValue(id);
  await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toBeVisible();
  expect(posts).toBe(0); page.off('request', watch);
}
export async function cancellation({ page, fixture }: Journey) {
  await login(page, fixture, 'alice');
  const id = await submitAi(page, fixture, 'answer', true);
  await expect(taskState(page)).toContainText('generate', { timeout: 20_000 });
  await page.getByRole('button', { name: '停止订阅（不取消任务）', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('后台任务没有取消');
  expect((await readJson(page, `/api/ai/v1/tasks/${id}`)).body.status).toBe('running');
  await page.getByRole('button', { name: '读取任务并订阅', exact: true }).click();
  const cancelling = page.waitForResponse(response => response.url().endsWith(`/api/ai/v1/tasks/${id}/cancel`));
  await page.getByRole('button', { name: '请求取消任务', exact: true }).click();
  expect((await (await cancelling).json()).status).toBe('cancel_requested');
  await expect(taskState(page)).toContainText('cancelled', { timeout: 45_000 });
  await expect(page.getByText(/^业务取消已确认：/)).toBeVisible();
  const late = await readJson(page, `/api/ai/v1/tasks/${id}/result`);
  expect(late.status).toBe(409);
  expect((await readJson(page, `/api/ai/v1/tasks/${id}`)).body.status).toBe('cancelled');
  await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toHaveCount(0);
  // Persistent cancelling state is fenced; deeper forced late-submit tests live in the Node suite.
  await page.reload();
  await expect(page.getByLabel('AI 任务 ID', { exact: true })).toHaveValue(id);
  await expect(taskState(page)).toContainText('cancelled');
}
export async function approval({ page, fixture }: Journey) {
  await login(page, fixture, 'alice');
  const source = fixture.documents.alice[0]!;
  const rejectedId = await submitAi(page, fixture, 'archive_proposal');
  await expect(page.getByRole('heading', { name: '待审批：从 AI 资料库归档', exact: true })).toBeVisible({ timeout: 45_000 });
  const original = await readJson(page, `/api/ai/v1/tasks/${rejectedId}/approval`);
  expect(original.body.decision).toBeNull(); expect(original.body.executed).toBe(false);
  await page.getByRole('button', { name: '拒绝（不改资料）', exact: true }).click();
  await expect(taskState(page)).toContainText('cancelled');
  expect((await readJson(page, `/api/data/v1/documents/${source.id}`)).status).toBe(200);
  await page.getByRole('button', { name: '读取首批资料', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: `${source.title} · v${source.version}`, exact: true })).toBeVisible();
  const id = await submitAi(page, fixture, 'archive_proposal');
  await expect(page.getByRole('heading', { name: '待审批：从 AI 资料库归档', exact: true })).toBeVisible({ timeout: 45_000 });
  const ticket = (await readJson(page, `/api/ai/v1/tasks/${id}/approval`)).body;
  expect(ticket.executed).toBe(false);
  await page.getByRole('button', { name: '批准上列固定动作', exact: true }).click();
  await expect(page.getByRole('heading', { name: '已提交结果', exact: true })).toBeVisible({ timeout: 45_000 });
  const committed = (await readJson(page, `/api/ai/v1/tasks/${id}`)).body;
  const repeated = await browserWrite(page, `/api/ai/v1/tasks/${id}/approval`, { approvalId: ticket.id, expectedRevision: ticket.revision, decision: 'approve' });
  expect(repeated.status).toBe(200);
  expect(repeated.body.revision).toBe(committed.revision);
  expect(repeated.body.generation).toBe(committed.generation);
  const after = await readJson(page, `/api/ai/v1/tasks/${id}/approval`);
  expect(after.body.decision).toBe('approve'); expect(after.body.executed).toBe(true);
  expect(after.body.actionHash).toBe(ticket.actionHash);
  await page.getByRole('button', { name: '读取首批资料', exact: true }).click();
  // The current UI uses the ordinary data list. The archived item remains visible,
  // but a NEW AI submission must fail at the real server authorization boundary.
  await expect(page.getByRole('checkbox', { name: `${source.title} · v${source.version}`, exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: `${source.title} · v${source.version}`, exact: true }).check();
  await page.getByRole('combobox', { name: '任务类型', exact: true }).selectOption('answer');
  await page.getByRole('button', { name: '生成新操作的键', exact: true }).click();
  const refused = page.waitForResponse(response => response.url().endsWith('/api/ai/v1/tasks') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '提交 AI 任务', exact: true }).click();
  expect((await refused).status()).toBe(409);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.goto(pagePath(fixture, 'integration'));
  await expect(page.getByRole('button', { name: new RegExp(source.title) })).toBeVisible();
}
