/** Finite operation labels: never return a raw URL, owner, task ID or question. */
export function operationLabel(path: string): string {
  if (/^\/api\/health\/(live|ready)$/.test(path)) return 'health';
  if (/^\/api\/auth\/(csrf|login|logout|me)$/.test(path)) return 'auth';
  if (path.startsWith('/api/ai/v1/tasks')) return 'ai-task';
  if (path.startsWith('/api/ai/v1/sources')) return 'ai-source';
  if (path.startsWith('/api/data/v1/tasks')) return 'data-task';
  if (path.startsWith('/api/data/v1/documents') || path === '/api/data/v1/imports') return 'data-document';
  if (path.startsWith('/api/notes') || path.startsWith('/api/data/v1/notes')) return 'note';
  if (path.startsWith('/api/documents')) return 'document';
  return 'other';
}
export function nonBlockingLog<T>(logger: ((event: T) => void) | undefined, event: T): void {
  try { logger?.(event); } catch { /* Business commits/cancellation must not depend on observability. */ }
}
