import { cases, docs } from './cases.ts';
import { chunks, lexical } from '../packages/engine/retrieve.ts';
import { extract, validate } from '../packages/engine/answer.ts';
import { covers } from '../solutions/01.ts';
import { order } from '../solutions/14.ts';
import type { Passage } from '../packages/contracts/index.ts';

export function evaluate(coverage: typeof covers, sort: typeof order) {
  return cases.map((c) => {
    const selected = c.ids.map((id) => docs.find((d) => d.id === id)!);
    const pool = lexical(
      c.q,
      selected.flatMap((d) => chunks(d)),
    );
    const ids = sort(pool.map(({ key, score }) => ({ key, score })));
    if (new Set(ids).size !== ids.length || ids.length > 5) throw new Error('检索输出数量或重复项错误');
    const cited: Passage[] = ids.map((id) => {
      const p = pool.find((p) => p.key === id);
      if (!p) throw new Error('越出候选集');
      return p;
    });
    const draft = validate(extract(c.q, cited), cited, selected);
    // Do not let the learner's own predicate grade its output. Check all positive
    // and negative pairs, even those beyond the first matching passage.
    let disagreements = 0;
    for (const p of pool) {
      const { doc, version, start, end } = p;
      for (const g of c.truth) {
        const actual = coverage(Object.freeze({ doc, version, start, end }), Object.freeze({ ...g }));
        if (actual !== covers(p, g)) disagreements++;
      }
    }
    const hits = (ps: Passage[]) => c.truth.filter((g) => ps.some((p) => covers(p, g))).length;
    const used = new Set(draft.claims.flatMap((cl) => cl.refs));
    const returned = cited.filter((p) => used.has(p.key));
    return {
      id: c.id,
      question: c.q,
      top: cited[0]?.title ?? '—',
      truth: c.truth,
      disagreements,
      required: c.truth.length,
      first: hits(cited.slice(0, 1)),
      retrieved: hits(cited),
      returned: hits(returned),
      ok: disagreements === 0 && (c.truth.length ? hits(returned) === c.truth.length : !returned.length),
      refs: [...used],
    };
  });
}
if (import.meta.main) {
  const mode = process.argv[2] ?? '--reference';
  if (process.argv.length > 3 || !['--reference', '--learner', '--negative'].includes(mode))
    throw new Error('选择 --reference / --learner / --negative');
  const learner = mode === '--learner';
  const coverage = learner ? (await import('../work/01.ts')).covers : covers;
  const sort = learner ? (await import('../work/14.ts')).order : mode === '--negative' ? () => [] : order;
  const rows = evaluate(coverage, sort);
  const answerable = rows.filter((r) => r.required > 0);
  const negative = rows.filter((r) => r.required === 0);
  const total = (key: 'required' | 'retrieved' | 'returned' | 'first') =>
    answerable.reduce((n, r) => n + r[key], 0);
  console.log(
    JSON.stringify(
      {
        mode,
        model: 'extract-v1',
        realModel: false,
        coverageDisagreements: rows.reduce((n, r) => n + r.disagreements, 0),
        top1: total('first'),
        top5: total('retrieved'),
        covered: total('returned'),
        required: total('required'),
        refused: negative.filter((r) => r.ok).length,
        unanswerable: negative.length,
        rows,
      },
      null,
      2,
    ),
  );
  if (!rows.every((r) => r.ok)) process.exitCode = 1;
}
