export function needsReview(sources: Record<string, number>, current: Record<string, number>): boolean {
  return Object.entries(sources).some(([k, v]) => current[k] !== v);
}
