export function validRefs(claims: { refs: string[] }[], offered: string[], missing: string): boolean {
  return (
    (claims.length > 0 || missing.trim().length > 0) &&
    claims.every((c) => c.refs.length > 0 && c.refs.every((r) => offered.includes(r)))
  );
}
