export function restore(original: string[], recovered: string[], pendingWrites: number): boolean {
  return (
    pendingWrites === 0 && JSON.stringify([...original].sort()) === JSON.stringify([...recovered].sort())
  );
}
