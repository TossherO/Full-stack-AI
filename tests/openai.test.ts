import { checkPolicy } from '../evals/openai.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyUrl, MODEL } from '../packages/engine/openai.ts';
import { answer } from '../packages/engine/answer.ts';
import { library } from '../packages/engine/corpus.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';

const response = (...items: object[]) => ({
  model: MODEL,
  status: 'completed',
  usage: { input_tokens: 125, output_tokens: 16, total_tokens: 141 },
  output: items,
});
const message = (payload: object) => ({
  type: 'message',
  content: [{ type: 'output_text', text: JSON.stringify(payload) }],
});
test('OpenAI 必须使用代理。拒答、中断与错引不可降级为示例', async () => {
  assert.throws(() => proxyUrl({}));
  assert.throws(() => proxyUrl({ HTTPS_PROXY: 'file:///x' }));
  assert.equal(proxyUrl({ HTTPS_PROXY: 'http://127.0.0.1:7890', NO_PROXY: '*' }), 'http://127.0.0.1:7890/');
  const docs = library.slice(0, 1);
  const q = {
    mode: 'openai' as const,
    strategy: 'lexical' as const,
    question: sampleQuestions[0],
    sources: docs.map(({ id, version }) => ({ id, version })),
  };
  const v = await answer(q, docs, {
    openai: async (b) => {
      const item = b.input[0] as { content: string };
      const payload = JSON.parse(item.content);
      assert.deepEqual(Object.keys(payload.evidence[0]), ['key', 'title', 'quote']);
      assert.ok(!item.content.includes('运营中心'));
      return response(
        message({
          claims: [{ text: '旧版 14 天', refs: [payload.evidence[0].key] }],
          missing: '生效日期未知',
        }),
      );
    },
  });
  assert.equal(v.tokens, 141);
  assert.equal(v.model, MODEL);
  for (const mock of [
    { ...response(message({ claims: [], missing: '未知' })), status: 'incomplete' },
    response({ type: 'message', content: [{ type: 'refusal' }] }),
    response(message({ claims: [{ text: '伪造', refs: ['outside'] }], missing: '' })),
  ]) {
    await assert.rejects(answer(q, docs, { openai: async () => mock }));
  }
});

test('付费实验评分只承认同一结论附带的对应原文，整句日期必须匹配', async () => {
  const docs = library.slice(0, 3);
  const result = await answer(
    {
      question: sampleQuestions[0],
      mode: 'extract',
      strategy: 'lexical',
      sources: docs.map(({ id, version }) => ({ id, version })),
    },
    docs,
  );
  assert.deepEqual(checkPolicy(result), [true, true, true]);
  const [old, latest, notice] = result.claims;
  const mixed = {
    ...result,
    claims: [
      { ...old, refs: latest.refs },
      { ...latest, refs: old.refs },
      { ...notice, text: '2026 年 3 月 10 日' },
    ],
  };
  assert.deepEqual(checkPolicy(mixed), [false, false, false]);
  assert.deepEqual(
    checkPolicy({
      ...result,
      claims: [
        { ...latest, text: '17 天' },
        { ...notice, text: '2026-03-01' },
      ],
    }),
    [false, false, true],
  );
});
