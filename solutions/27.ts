export function review(original: string, draft: string, confirmed: boolean): string {
  return confirmed && draft.trim() ? draft : original;
}
