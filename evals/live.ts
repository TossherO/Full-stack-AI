import { answer, modelsFromEnv } from '../packages/engine/answer.ts';
import { cases, docs } from './cases.ts';
import { covers } from '../solutions/01.ts';

// Only synthetic fixtures go into this explicit local experiment. Never read user data.
const models = modelsFromEnv();
const count = Number(process.argv[2] ?? 1);
if (!models.generation || !Number.isInteger(count) || count < 1 || count > 12) {
  console.error('请先选择已安装的本地 RD_MODEL，题目数范围为 1 到 12。每题最多两次生成。');
  process.exit(2);
}
for (const c of cases.slice(0, count)) {
  const offered = c.ids.map((id) => docs.find((d) => d.id === id)!);
  for (const strategy of ['full', 'lexical'] as const) {
    const input = {
      question: c.q,
      sources: offered.map(({ id, version }) => ({ id, version })),
      strategy,
      mode: 'ollama' as const,
    };
    const result = await answer(input, offered, models);
    const ids = new Set(result.claims.flatMap((cl) => cl.refs));
    const evidence = result.passages.filter((p) => ids.has(p.key));
    const covered = c.truth.filter((g) => evidence.some((p) => covers(p, g))).length;
    console.log(
      JSON.stringify({
        id: c.id,
        strategy,
        question: c.q,
        model: result.model,
        generated: result.model !== 'extract-v1',
        tokens: result.tokens,
        ms: result.ms,
        claims: result.claims,
        missing: result.missing,
        evidence,
        covered,
        required: c.truth.length,
        manualReview: null,
      }),
    );
  }
}
