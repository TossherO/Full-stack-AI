export function newer(
  current: { id: string; revision: number },
  incoming: { id: string; revision: number },
): boolean {
  return current.id === incoming.id && incoming.revision > current.revision;
}
