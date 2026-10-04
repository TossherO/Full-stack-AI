const LEVELS = new Set(['info', 'warn', 'error']);

// 本练习只接受完整UTC格式，轮转核对能拒绝Date.parse会归一化的2月30日。
function isValidTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const canonical = value.includes('.') ? value : value.replace('Z', '.000Z');
  return date.toISOString() === canonical;
}

export function validateEntries(value) {
  if (!Array.isArray(value)) throw new Error('日志数据必须是数组。');
  const ids = new Set();
  return value.map((entry, index) => {
    const prefix = `第 ${index + 1} 条日志`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`${prefix}必须是对象。`);
    }
    const { id, timestamp, level, message } = entry;
    if (typeof id !== 'string' || !id.trim()) throw new Error(`${prefix}的 id 必须是非空字符串。`);
    if (ids.has(id)) throw new Error(`${prefix}的 id 重复：${id}`);
    if (!isValidTimestamp(timestamp)) {
      throw new Error(`${prefix}的 timestamp 必须是有效的完整 UTC ISO 日期时间。`);
    }
    if (!LEVELS.has(level)) throw new Error(`${prefix}的 level 必须是 info/warn/error。`);
    if (typeof message !== 'string') throw new Error(`${prefix}的 message 必须是字符串。`);
    ids.add(id);
    return { id, timestamp, level, message };
  });
}

export function filterEntries(entries, { query = '', level = 'all' } = {}) {
  if (level !== 'all' && !LEVELS.has(level)) throw new Error('未知日志级别。');
  const needle = query.trim().toLocaleLowerCase();
  return entries.filter((entry) => (level === 'all' || entry.level === level)
    && entry.message.toLocaleLowerCase().includes(needle));
}

export function createLatestLoader({ fetchImpl = globalThis.fetch, onState }) {
  let generation = 0;
  let controller = null;
  function cancel() {
    generation += 1;
    controller?.abort();
    controller = null;
  }
  async function load(url) {
    cancel();
    const current = generation;
    const ownController = new AbortController();
    controller = ownController;
    onState({ status: 'loading', entries: [], message: '正在读取日志…' });
    try {
      const response = await fetchImpl(url, { signal: ownController.signal });
      if (current !== generation) return { applied: false };
      if (!response.ok) throw new Error(`读取失败：HTTP ${response.status}`);
      const entries = validateEntries(await response.json());
      if (current !== generation) return { applied: false };
      controller = null;
      onState({ status: 'ready', entries, message: entries.length ? `读取 ${entries.length} 条日志。` : '数据为空。' });
      return { applied: true, entries };
    } catch (error) {
      if (current !== generation) return { applied: false };
      controller = null;
      const message = error instanceof Error ? error.message : '无法读取日志。';
      onState({ status: 'error', entries: [], message });
      return { applied: true, error: message };
    }
  }
  return { load, cancel };
}
