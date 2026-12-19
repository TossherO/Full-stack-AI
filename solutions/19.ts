export function rrf(ranks: number[]): number {
  return ranks.reduce((s, r) => s + 1 / (60 + r), 0);
}
