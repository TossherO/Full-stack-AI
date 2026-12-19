export function filterTitles(items: string[], keyword: string): string[] {
  return items.filter((t) => t.toLowerCase().includes(keyword.trim().toLowerCase()));
}
