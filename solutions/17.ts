export function compatible(
  a: { model: string; dims: number },
  b: { model: string; dims: number },
): boolean {
  return a.model === b.model && a.dims === b.dims && a.dims > 0;
}
