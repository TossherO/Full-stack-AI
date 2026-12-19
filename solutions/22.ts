export function canCommit(
  token: string,
  active: string,
  expiry: number,
  now: number,
  status: string,
): boolean {
  return status === 'running' && token === active && expiry > now;
}
