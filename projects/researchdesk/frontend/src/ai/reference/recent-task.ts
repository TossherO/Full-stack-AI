/** 句柄仅用于体验恢复，不是授权凭证；所有业务读取仍由服务端验证。 */
export const RECENT_TASK_KEY = 'researchdesk.ai-reference.recent-task.v1';
export const RECENT_TASK_TTL_MS = 24 * 60 * 60 * 1000;
export const RECENT_TASK_MAX_BYTES = 512;
export type RecentTaskMode = 'learner' | 'reference';
export interface RecentTaskHandle {
  version: 1;
  entry: 'ai-reference';
  mode: RecentTaskMode;
  ownerId: string;
  taskId: string;
  savedAt: number;
  expiresAt: number;
}
export interface HandleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseRecentTask(raw: unknown, ownerId: string, mode: string, now: number): RecentTaskHandle | null {
  if (typeof raw !== 'string' || raw.length > RECENT_TASK_MAX_BYTES || !uuid.test(ownerId) || !Number.isSafeInteger(now) || now < 0) return null;
  if (mode !== 'learner' && mode !== 'reference') return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const fields = ['version', 'entry', 'mode', 'ownerId', 'taskId', 'savedAt', 'expiresAt'];
  if (Object.keys(item).length !== fields.length || fields.some(field => !Object.hasOwn(item, field))) return null;
  if (item.version !== 1 || item.entry !== 'ai-reference' || item.mode !== mode || item.ownerId !== ownerId || typeof item.taskId !== 'string' || !uuid.test(item.taskId)) return null;
  if (!Number.isSafeInteger(item.savedAt) || !Number.isSafeInteger(item.expiresAt)) return null;
  const savedAt = item.savedAt as number; const expiresAt = item.expiresAt as number;
  if (savedAt < 0 || savedAt > now || expiresAt - savedAt !== RECENT_TASK_TTL_MS || expiresAt <= now) return null;
  return item as unknown as RecentTaskHandle;
}
/** provider本身可能在访问window.sessionStorage属性时抛错，所以也置于try内。 */
export function createRecentTaskStore(provider: () => HandleStorage, clock: () => number = Date.now) {
  function clear() { try { provider().removeItem(RECENT_TASK_KEY); } catch { /* 受限存储退回手工查询，不影响后台。 */ } }
  function read(ownerId: string, mode: string) {
    let raw: string | null;
    try { raw = provider().getItem(RECENT_TASK_KEY); } catch { return null; }
    if (raw === null) return null;
    const item = parseRecentTask(raw, ownerId, mode, clock());
    if (!item) clear();
    return item;
  }
  function remember(ownerId: string, mode: string, taskId: string) {
    const savedAt = clock();
    const raw = JSON.stringify({ version: 1, entry: 'ai-reference', mode, ownerId, taskId, savedAt, expiresAt: savedAt + RECENT_TASK_TTL_MS });
    if (!parseRecentTask(raw, ownerId, mode, savedAt)) return false;
    try { provider().setItem(RECENT_TASK_KEY, raw); return true; } catch { return false; }
  }
  function forgetTask(ownerId: string, mode: string, taskId: string) {
    const item = read(ownerId, mode);
    if (item?.taskId === taskId) clear();
  }
  return { read, remember, forgetTask, clear };
}
