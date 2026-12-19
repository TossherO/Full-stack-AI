export function httpStatus(kind: 'invalid' | 'missing' | 'conflict' | 'queued'): number {
  return { invalid: 400, missing: 404, conflict: 409, queued: 202 }[kind];
}
