export function settle(usage: (number | null)[]): number | null {
  return usage.some((v) => v === null) ? null : usage.reduce<number>((n, v) => n + (v ?? 0), 0);
}
