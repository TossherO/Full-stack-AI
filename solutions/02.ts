export function parseIds(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > 5 ||
    !value.every((v) => typeof v === 'string' && v.trim() === v && v.length > 0)
  )
    return null;
  return new Set(value).size === value.length ? value : null;
}
