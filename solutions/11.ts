export function authorized(
  session: string | null,
  owner: string,
  csrf: boolean,
  write: boolean,
): boolean {
  return !!session && session === owner && (!write || csrf);
}
