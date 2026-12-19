import type { Doc, Passage, Strategy } from '../contracts/index.ts';

export function chunks(d: Doc, size = 240): Passage[] {
  if (!Number.isInteger(size) || size < 1) throw new Error('非法分块长度');
  const list: Passage[] = [];
  // Walk the original once. CR and LF each consume a code point, including in CRLF.
  const points = Array.from(d.text);
  let from = 0;
  for (let until = 0; until <= points.length; until++) {
    if (until < points.length && points[until] !== '\r' && points[until] !== '\n') continue;
    if (points.slice(from, until).join('').trim()) {
      for (let start = from; start < until; start += size) {
        const end = Math.min(start + size, until);
        list.push({
          key: d.id + '@' + d.version + '#' + start,
          doc: d.id,
          title: d.title,
          version: d.version,
          start,
          end,
          quote: points.slice(start, end).join(''),
          score: 0,
        });
      }
    }
    from = until + 1;
  }
  return list;
}

export function terms(text: string) {
  const tokens = new Set<string>();
  for (const part of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const chars = Array.from(part);
    for (let i = 0; i < chars.length - 1; i++) tokens.add(chars[i] + chars[i + 1]);
    if (/^[a-z0-9]+$/.test(part)) tokens.add(part);
  }
  return tokens;
}
export function lexical(question: string, pool: Passage[]) {
  const q = terms(question);
  return pool
    .map((p) => {
      const t = terms(p.quote);
      const overlap = [...q].filter((token) => t.has(token)).length;
      return { ...p, score: overlap };
    })
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key, 'en'));
}

export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length || ![...a, ...b].every(Number.isFinite))
    throw new Error('向量不兼容');
  // Scale each side independently so neither the dot product nor the norms overflow.
  const normalize = (v: number[]) => {
    const scale = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (!scale) throw new Error('零向量');
    const scaled = v.map((x) => x / scale);
    const length = Math.sqrt(scaled.reduce((sum, x) => sum + x * x, 0));
    return scaled.map((x) => x / length);
  };
  const left = normalize(a),
    right = normalize(b);
  const dot = left.reduce((sum, x, i) => sum + x * right[i], 0);
  return Math.min(1, Math.max(-1, dot));
}

export function rank(question: string, pool: Passage[], strategy: Strategy, vectors?: number[][]) {
  if (strategy === 'full') return pool;
  const lex = lexical(question, pool);
  if (strategy === 'lexical') {
    const threshold = Math.min(2, Math.max(1, terms(question).size));
    return lex.filter((p) => p.score >= threshold).slice(0, 5);
  }
  if (!vectors || vectors.length !== pool.length + 1) throw new Error('向量数量不符');
  const dense = pool
    .map((p, i) => ({ ...p, score: cosine(vectors[0], vectors[i + 1]) }))
    .sort((a, b) => b.score - a.score);
  if (strategy === 'vector') return dense.slice(0, 5);
  const positions = new Map(lex.map((p, i) => [p.key, i]));
  return dense
    .map((p, i) => ({ ...p, score: 1 / (61 + i) + 1 / (61 + positions.get(p.key)!) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
