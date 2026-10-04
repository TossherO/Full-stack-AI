export const RECENT_TASK_KEY = 'researchdesk.ai-reference.recent-task.v1';
export const RECENT_TASK_TTL_MS = 24 * 60 * 60 * 1000;
export const RECENT_TASK_MAX_BYTES = 512;

export function parseRecentTask(_raw, _ownerId, _mode, _now) {
  throw new Error('TODO C2：严格校验句柄，坏输入返回null');
}

export function createRecentTaskStore(_provider, _clock = Date.now) {
  throw new Error('TODO C2：实现read/remember/forgetTask/clear，容错且只清命名key');
}
