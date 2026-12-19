export function release(
  independent: boolean,
  system: boolean,
  reviewed: number,
  modelRan: boolean,
): string {
  return !system || !independent ? 'blocked' : modelRan && reviewed >= 10 ? 'reviewed' : 'offline';
}
