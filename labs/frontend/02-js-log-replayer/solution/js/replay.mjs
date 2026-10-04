export function createReplayController({ entries = [], intervalMs = 600, scheduler = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
}, onChange = () => {} } = {}) {
  if (!Array.isArray(entries)) throw new Error('回放 entries 必须是数组。');
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) throw new Error('回放间隔必须为正数。');
  let items = entries.slice();
  let cursor = 0;
  let status = 'idle';
  let timer = null;
  let generation = 0;
  const getState = () => ({ status, cursor, visibleEntries: items.slice(0, cursor) });
  const emit = () => onChange(getState());
  function clearTimer() {
    generation += 1;
    if (timer !== null) scheduler.clearTimeout(timer);
    timer = null;
  }
  function schedule() {
    const current = generation;
    timer = scheduler.setTimeout(() => {
      if (current !== generation || status !== 'playing') return;
      timer = null;
      cursor += 1;
      if (cursor >= items.length) status = 'completed';
      else schedule();
      emit();
    }, intervalMs);
  }
  function start() {
    if (status === 'disposed' || status === 'playing' || status === 'completed') return;
    if (items.length === 0) status = 'completed';
    else {
      status = 'playing';
      schedule();
    }
    emit();
  }
  function pause() {
    if (status !== 'playing') return;
    clearTimer();
    status = 'paused';
    emit();
  }
  function reset() {
    if (status === 'disposed') return;
    clearTimer();
    cursor = 0;
    status = 'idle';
    emit();
  }
  function replaceEntries(next) {
    if (status === 'disposed') return;
    if (!Array.isArray(next)) throw new Error('回放 entries 必须是数组。');
    clearTimer();
    items = next.slice();
    cursor = 0;
    status = 'idle';
    emit();
  }
  function dispose() {
    if (status === 'disposed') return;
    clearTimer();
    status = 'disposed';
  }
  return { start, pause, reset, replaceEntries, dispose, getState };
}
