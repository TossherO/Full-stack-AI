export function excerpt(text: string, start: number, end: number): string | null {
  const chars = Array.from(text);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= end ||
    end > chars.length
  )
    return null;
  return chars.slice(start, end).join('');
}
