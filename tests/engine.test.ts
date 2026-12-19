import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, validate } from '../packages/engine/answer.ts';
import { chunks, cosine, rank } from '../packages/engine/retrieve.ts';
import { library } from '../packages/engine/corpus.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';
import type { Question } from '../packages/contracts/index.ts';
import { evaluate } from '../evals/run.ts';
import { order } from '../solutions/14.ts';
import { covers } from '../solutions/01.ts';

const docs = library.slice(0, 3);
const input: Question = {
  mode: 'extract',
  strategy: 'lexical',
  question: sampleQuestions[0],
  sources: docs.map(({ id, version }) => ({ id, version })),
};
test('同一问题移除通知后只能给出两项事实', async () => {
  const full = await answer(input, docs);
  assert.equal(full.claims.length, 3);
  assert.equal(full.missing, '');
  assert.equal(full.tokens, null);
  const partial = await answer({ ...input, sources: input.sources.slice(0, 2) }, docs.slice(0, 2));
  assert.equal(partial.claims.length, 2);
  assert.match(partial.missing, /生效日期/);
  assert.equal((await answer({ ...input, question: sampleQuestions[2] }, docs)).claims.length, 0);
});
test('冻结原文与 Unicode 半开区间，错误引文必须被拒绝', () => {
  const d = { ...docs[0], text: '甲😀乙\r\n第二行' };
  const pool = chunks(d, 2);
  assert.deepEqual(
    pool.map((p) => [p.start, p.end, p.quote]),
    [
      [0, 2, '甲😀'],
      [2, 3, '乙'],
      [5, 7, '第二'],
      [7, 8, '行'],
    ],
  );
  const draft = { claims: [{ text: '摘录', refs: [pool[0].key] }], missing: '' };
  assert.deepEqual(validate(draft, pool, [d]), draft);
  for (const edit of [
    { start: 0.5 },
    { end: 2.5 },
    { doc: 'other' },
    { version: 99 },
    { end: 10 },
    { quote: '虚构' },
  ]) {
    assert.throws(() => validate(draft, [{ ...pool[0], ...edit }], [d]));
  }
  assert.throws(() => validate(draft, [], [d]));
  assert.throws(() =>
    validate({ claims: [{ text: '重复', refs: [pool[0].key, pool[0].key] }], missing: '' }, pool, [d]),
  );
  assert.throws(() => validate({ ...draft, action: 'write' }, pool, [d]));
  assert.throws(() => validate({ claims: [], missing: '' }, pool, [d]));
});
test('精确向量与融合，拒绝零向量及不匹配的维数', () => {
  const pool = chunks(docs[0]);
  const vectors = [
    [1, 0],
    [0, 1],
    [1, 0],
    [-1, 0],
  ];
  assert.equal(rank('旧版方案', pool, 'vector', vectors)[0].key, pool[1].key);
  assert.equal(rank('旧版方案', pool, 'hybrid', vectors)[0].key, pool[1].key);
  assert.equal(cosine([1e250], [1e250]), 1);
  assert.equal(cosine([1e-250], [-1e-250]), -1);
  assert.throws(() => cosine([1], [0]));
  assert.throws(() => cosine([1, 1], [1]));
});
test('评测能识别错误排序，首位与实际引用分开统计', () => {
  const good = evaluate(covers, order);
  assert.ok(good.every((r) => r.ok));
  assert.ok(good.some((r) => r.first < r.returned));
  assert.ok(evaluate(covers, (pool) => pool.slice(-1).map((p) => p.key)).some((r) => !r.ok));
  assert.throws(() => evaluate(covers, () => ['foreign']));
});
test('Ollama 传输合同 · 只给出允许的材料，校验生成和向量响应', async () => {
  let calls = 0;
  const transport: typeof fetch = async (url, opts) => {
    calls++;
    const body = JSON.parse(String(opts?.body));
    assert.equal(opts?.redirect, 'error');
    if (String(url).endsWith('embed')) {
      assert.equal(body.model, 'demo-embed');
      return Response.json({ embeddings: body.input.map(() => [0, 1]) });
    }
    assert.equal(body.stream, false);
    assert.equal(body.model, 'demo-gen');
    const payload = JSON.parse(body.messages[1].content);
    assert.equal(payload.question, input.question);
    assert.deepEqual(Object.keys(payload.evidence[0]), ['key', 'title', 'quote']);
    const raw = JSON.stringify({
      claims: [{ text: '摘录', refs: [payload.evidence[0].key] }],
      missing: '',
    });
    return Response.json({ done: true, message: { content: raw }, prompt_eval_count: 7, eval_count: 4 });
  };
  const result = await answer({ ...input, mode: 'ollama', strategy: 'hybrid' }, docs, {
    generation: 'demo-gen',
    embedding: 'demo-embed',
    transport,
  });
  assert.equal(calls, 2);
  assert.equal(result.tokens, 11);
  assert.equal(result.claims.length, 1);
});
test('模型未配置、JSON 损坏、伪造引用、服务错误均不可静默回放', async () => {
  const q = { ...input, mode: 'ollama' as const };
  await assert.rejects(answer(q, docs));
  for (const content of ['not-json', '{"claims":[{"text":"x","refs":["other"]}],"missing":""}']) {
    await assert.rejects(
      answer(q, docs, {
        generation: 'demo',
        transport: async () => Response.json({ done: true, message: { content } }),
      }),
    );
  }
  await assert.rejects(
    answer(q, docs, { generation: 'demo', transport: async () => new Response(null, { status: 429 }) }),
  );
});

test('证据覆盖不能靠恒真判断得满分，标注也不能被学员代码改写', () => {
  const wrong = evaluate(() => true, order);
  assert.ok(wrong.some((row) => row.disagreements > 0 && !row.ok));
  assert.throws(() =>
    evaluate((_p, g) => {
      g.doc = 'new';
      return true;
    }, order),
  );
  assert.ok(evaluate(covers, order).every((row) => row.ok && row.disagreements === 0));
});
test('新用户不等于新版，询问版本和询问适用人群分开处理', async () => {
  for (const [question, days] of [
    ['旧版标准版新用户的试用期是多少天？', '14 天'],
    ['新版试用期从开通起算几天？', '7 天'],
  ]) {
    const result = await answer({ ...input, question }, docs);
    assert.equal(result.claims.length, 1);
    assert.ok(result.claims[0].text.includes(days));
  }
});
test('在生成或向量化之前按 ID 和版本限定资料，缺失版本不调用模型', async () => {
  const one = { ...input, strategy: 'full' as const, sources: input.sources.slice(0, 1) };
  const result = await answer(one, docs);
  assert.ok(result.passages.length > 0 && result.passages.every((p) => p.doc === docs[0].id));
  assert.match(result.missing, /新版/);
  let called = false;
  await assert.rejects(
    answer({ ...one, strategy: 'vector', sources: [{ id: docs[0].id, version: 3 }] }, docs, {
      embedding: 'test',
      transport: async () => {
        called = true;
        return new Response();
      },
    }),
    /资料快照/,
  );
  assert.equal(called, false);
});
