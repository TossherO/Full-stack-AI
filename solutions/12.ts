export function cas(stored: number, expected: number): number | null {
  return stored === expected ? stored + 1 : null;
}
