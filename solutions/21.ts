export function dedupe(oldPayload: string | null, payload: string): string {
  return oldPayload === null ? 'create' : oldPayload === payload ? 'reuse' : 'conflict';
}
