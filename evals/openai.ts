import { createOpenAI, MODEL } from '../packages/engine/openai.ts';
import { answer } from '../packages/engine/answer.ts';
import { library } from '../packages/engine/corpus.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';
import type { Draft, Passage } from '../packages/contracts/index.ts';

// A number in one claim must not be credited using a different claim's source.
export function checkPolicy(result: Draft & { passages: Passage[] }) {
  const targets: [string, RegExp][] = [
    ['policy-2025', /(?<!\d)14\s*天/],
    ['policy-2026', /(?<!\d)7\s*天/],
    ['notice', /(?<!\d)2026\s*(?:年|[-/.])\s*0?3\s*(?:月|[-/.])\s*0?1(?!\d)/],
  ];
  return targets.map(([id, pattern]) =>
    result.claims.some(
      (claim) =>
        pattern.test(claim.text) &&
        claim.refs.some((key) =>
          result.passages.some((p) => p.key === key && p.doc === id && pattern.test(p.quote)),
        ),
    ),
  );
}

if (import.meta.main) {
  if (process.argv.length !== 3 || process.argv[2] !== '--confirm')
    throw new Error('需要 --confirm 才会发起付费调用');
  try {
    const docs = library.slice(0, 3);
    const result = await answer(
      {
        mode: 'openai',
        question: sampleQuestions[0],
        strategy: 'lexical',
        sources: docs.map(({ id, version }) => ({ id, version })),
      },
      docs,
      { openai: createOpenAI() },
    );
    const cited = new Set(result.claims.flatMap((c) => c.refs));
    const evidence = result.passages.filter((p) => cited.has(p.key));
    const checks = checkPolicy(result);
    console.log({
      model: result.model,
      tokens: result.tokens,
      ms: result.ms,
      claims: result.claims.length,
      sources: evidence.map((p) => p.doc),
      checks,
    });
    if (!checks.every(Boolean) || !result.model.startsWith(MODEL) || !result.tokens) process.exitCode = 1;
  } catch (e) {
    console.error(
      e instanceof Error && /^(OpenAI HTTP|OpenAI 代理|请求超时|未设置代理)/.test(e.message)
        ? e.message
        : '检查密钥、响应格式或模型输出。未重试。',
    );
    process.exitCode = 1;
  }
}
