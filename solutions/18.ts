export function cosine(a: number[], b: number[]): number | null {
  if (!a.length || a.length !== b.length || ![...a, ...b].every(Number.isFinite)) return null;
  const scale = (v: number[]) => v.reduce((largest, x) => Math.max(largest, Math.abs(x)), 0);
  const sa = scale(a),
    sb = scale(b);
  if (!sa || !sb) return null;
  const x = a.map((n) => n / sa),
    y = b.map((n) => n / sb);
  const dot = (l: number[], r: number[]) => l.reduce((sum, n, i) => sum + n * r[i], 0);
  const score = dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y));
  return Math.min(1, Math.max(-1, score));
}
