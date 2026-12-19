export function versionKey(owner: string, id: string, version: number): string {
  return JSON.stringify([owner, id, version]);
}
