import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { connect } from '../apps/api/database.ts';
import { serve } from '../apps/api/server.ts';
import { seedExamples } from '../apps/api/demo.ts';
import { mkdirSync } from 'node:fs';

const db = await connect();
await seedExamples(db);
// These mocks stay in-process, even if RD_OPENAI=1 in the test runner's environment.
let sent = 0;
const app = await serve(db, {
  delay: 1000,
  models: {
    openai: async (body) => {
      sent++;
      const data = {
        claims: [
          {
            text: '模拟摘录结果',
            refs: [JSON.parse((body.input[0] as { content: string }).content).evidence[0].key],
          },
        ],
        missing: '',
      };
      const output = { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(data) }] };
      return {
        model: 'gpt-6.1-terra',
        status: 'completed',
        usage: { input_tokens: 22, output_tokens: 19, total_tokens: 41 },
        output: [output],
      };
    },
  },
});
const errors: string[] = [];
try {
  const browser = await chromium.launch({ executablePath: process.env.RD_CHROMIUM || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 980 } });
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (!r.url().startsWith(app.origin)) errors.push('unexpected external request');
    });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const click = (name: string) => button(name).click();
    const shot = async (name: string) => {
      if (process.env.RD_SCREENSHOTS === '1') {
        mkdirSync('.local/screens', { recursive: true });
        await page.screenshot({ path: '.local/screens/' + name + '.png', fullPage: true });
      }
    };
    const evidence = page.locator('mark');
    const fit = async () =>
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'page overflow',
      );
    await page.goto(app.origin);
    await evidence.waitFor();
    await fit();
    await shot('workspace');
    assert.match(await evidence.innerText(), /14 天/);
    await click('核对引用 2');
    await page.locator('mark').filter({ hasText: '7 天' }).waitFor();
    await click('保存为笔记');
    await page.getByLabel('可编辑的笔记草稿').fill('只保留人工核对过的文字');
    await click('关闭');
    await page.locator('nav button').nth(2).click();
    await page.getByText('暂无笔记', { exact: false }).waitFor();
    await click('研究工作台');
    await click('保存为笔记');
    await page.getByLabel('可编辑的笔记草稿').fill('旧版 14 天，新版 7 天。');
    await click('确认保存');
    await page.getByText('已保存到研究笔记').waitFor();
    await page.locator('nav button').nth(2).click();
    await page.getByText('旧版 14 天，新版 7 天。', { exact: true }).waitFor();
    await click('查看研究与原文');
    await page.locator('.soft').click();
    await page.getByRole('checkbox').nth(2).uncheck();
    await click('完成');
    await click('开始研究');
    await button('取消研究').waitFor();
    await page.reload();
    await page.getByText('所选资料无法确认生效日期。').waitFor();
    assert.equal(await page.locator('.claim').count(), 2);
    await click('开始研究');
    await click('取消研究');
    await page.getByText('研究已取消').waitFor();
    await click('添加资料');
    await page.getByLabel('资料标题').fill('标注练习');
    await page.getByLabel('原文（纯文本或 Markdown）').fill('😀 测试原文。<b>只显示文本</b>');
    await click('保存资料');
    await page.getByText('资料已保存', { exact: false }).waitFor();
    await click('资料库');
    await page.getByText('标注练习', { exact: true }).waitFor();
    await click('编辑 产品试用方案（旧版）');
    await page.getByLabel('原文（纯文本或 Markdown）').fill('修订版 v2 的原文');
    await click('保存资料');
    await page.getByText('资料已保存 · v2').waitFor();
    await page.locator('nav button').nth(2).click();
    await page.getByText('原始资料已更新').waitFor();
    await click('查看研究与原文');
    await page.getByText('引用来自历史版本', { exact: false }).waitFor();
    await page.locator('mark').filter({ hasText: '14 天' }).waitFor();
    await click('编辑笔记');
    await page.getByLabel('可编辑的笔记草稿').fill('旧版本不应覆盖');
    await click('确认保存');
    await page.getByRole('alert').filter({ hasText: '重新核对' }).waitFor();
    await click('关闭');
    await page.locator('.profile').click();
    await click('Bob');
    await page.getByText('Bob', { exact: true }).waitFor();
    await page.locator('nav button').nth(2).click();
    await page.getByText('暂无笔记', { exact: false }).waitFor();
    await click('资料库');
    assert.equal(await page.getByText('标注练习').count(), 0);
    await click('研究工作台');
    await evidence.waitFor();
    for (const width of [375, 320, 768, 1024]) {
      await page.setViewportSize({ width, height: 812 });
      await fit();
      if (width === 375) await shot('mobile');
    }
    await click('学习路径');
    const lessons = page.locator('.lesson select');
    assert.equal(await lessons.locator('option').count(), 32);
    await page.locator('.challenge').getByRole('button', { name: '通过', exact: true }).click();
    await page.locator('.challenge .warning').waitFor();
    await page.locator('.challenge').getByRole('button', { name: '不通过', exact: true }).click();
    await page.locator('.challenge .ok').waitFor();
    await click('核对结论');
    await page.locator('.experiment [role=status]').filter({ hasText: '不支持' }).waitFor();
    await click('切换出处');
    await click('核对结论');
    await page.locator('.experiment [role=status]').filter({ hasText: '明确给出 14 天' }).waitFor();
    await shot('lesson');
    assert.ok(await page.locator('.lesson article .experiment').isVisible());
    const progress = page.getByRole('progressbar', { name: '完成周数' });
    assert.equal(await progress.getAttribute('value'), '0');
    for (const task of ['我的函数通过了测试', '我做过本周实验', '我能独立解释结果'])
      await page.getByLabel(task).check();
    assert.equal(await progress.getAttribute('value'), '1');
    await click('继续学第 2 周');
    assert.equal(await lessons.inputValue(), '1');
    assert.equal(await page.getByLabel('我做过本周实验').isChecked(), false);
    await page.reload();
    await click('学习路径');
    assert.equal(await lessons.inputValue(), '1');
    assert.equal(await progress.getAttribute('value'), '1');
    await click('上一周');
    assert.equal(await page.getByLabel('我能独立解释结果').isChecked(), true);
    await page.getByLabel('我能独立解释结果').uncheck();
    assert.equal(await progress.getAttribute('value'), '0');
    await page.getByLabel('我能独立解释结果').check();
    await lessons.selectOption('3');
    await click('研究工作台');
    await click('学习路径');
    assert.equal(await lessons.inputValue(), '3');
    await page.setViewportSize({ width: 320, height: 740 });
    for (let n = 0; n < 32; n++) {
      await lessons.selectOption(String(n));
      assert.match(
        await page.locator('.lesson article h2').innerText(),
        new RegExp('W' + String(n + 1).padStart(2, '0')),
      );
      const question = page.locator('.challenge');
      assert.equal(await question.getByRole('button').count(), 2);
      assert.match(
        await page.locator('.lesson article pre').filter({ hasText: '// 应得到' }).innerText(),
        /应得到/,
      );
      assert.equal(
        await page.locator('.lesson article').evaluate((a) => a.textContent?.includes('<!--')),
        false,
      );
      await fit();
    }
    await page.setViewportSize({ width: 1440, height: 970 });
    await click('研究工作台');
    await click('离线摘录');
    await page.getByLabel('生成方式').selectOption('openai');
    await click('完成');
    page.once('dialog', (d) => d.dismiss());
    await click('开始研究');
    assert.equal(sent, 0);
    page.once('dialog', (d) => d.accept());
    await click('开始研究');
    await page.getByText('模拟摘录结果', { exact: false }).first().waitFor();
    assert.equal(sent, 1);
    // Two tabs share cookies. The stale tab cannot keep using the previous profile.
    const previous = await page.context().newPage();
    previous.setDefaultTimeout(6500);
    await previous.goto(app.origin);
    await previous.locator('.profile').waitFor();
    await page.locator('.profile').click();
    await click('Alice');
    await previous.getByText(/另一个标签页切换了练习账号/).waitFor();
    assert.equal(await previous.locator('.profile').count(), 0);
    await previous.close();
    await click('学习路径');
    assert.equal(await progress.getAttribute('value'), '0');
    assert.equal(await lessons.inputValue(), '0');
    assert.deepEqual(errors, []);
    console.log(
      'Chromium ✓  引用、审批、回读、刷新、缺证据、取消、导入、历史版本、拒绝过期保存、双标签页切换、学习进度隔离与响应式布局',
    );
  } catch (error) {
    throw new Error(String(error) + ' ' + errors.join(', '));
  } finally {
    await browser.close();
  }
} finally {
  await app.close();
}
