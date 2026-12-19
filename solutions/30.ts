export function gate(results: string[]): boolean {
  return results.length > 0 && results.every((x) => x === 'pass');
}
