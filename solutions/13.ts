export function nextVersion(before: string | null, after: string, version: number): number {
  return before === null ? 1 : before === after ? version : version + 1;
}
