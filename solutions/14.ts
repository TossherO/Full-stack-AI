export function order(pool: { key: string; score: number }[]): string[] {
  return [...pool]
    .filter((p) => p.score >= 2)
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key, 'en'))
    .slice(0, 5)
    .map((p) => p.key);
}
