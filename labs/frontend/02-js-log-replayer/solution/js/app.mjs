import { filterEntries, createLatestLoader } from './data.mjs';
import { createReplayController } from './replay.mjs';

const byId = (id) => document.getElementById(id);
const controls = {
  form: byId('controls'), fixture: byId('fixture'), query: byId('query'), level: byId('level'),
  reload: byId('reload'), start: byId('start'), pause: byId('pause'), reset: byId('reset'),
};
let entries = [];
let dataStatus = 'idle';
let selectedId = null;
let replayActive = false;
let replayState = { status: 'idle', cursor: 0, visibleEntries: [] };
const statusNames = { idle: '浏览模式', playing: '回放中', paused: '已暂停', completed: '回放完成', disposed: '已清理' };

function renderDetail(current) {
  byId('detail').hidden = !current;
  byId('detail-empty').hidden = Boolean(current);
  if (!current) return;
  byId('detail-id').textContent = current.id;
  byId('detail-time').textContent = current.timestamp;
  byId('detail-time').dateTime = current.timestamp;
  byId('detail-level').textContent = current.level;
  byId('detail-message').textContent = current.message;
}

function render() {
  const focusedId = document.activeElement?.dataset?.entryId;
  const source = replayActive ? replayState.visibleEntries : entries;
  const visible = filterEntries(source, { query: controls.query.value, level: controls.level.value });
  if (!visible.some((entry) => entry.id === selectedId)) selectedId = visible[0]?.id ?? null;
  const list = byId('log-list');
  list.replaceChildren();
  for (const entry of visible) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'log-button';
    button.dataset.entryId = entry.id;
    button.setAttribute('aria-pressed', String(entry.id === selectedId));
    const meta = document.createElement('span');
    meta.className = 'log-meta';
    meta.textContent = `${entry.level} · ${entry.timestamp} · ${entry.id}`;
    const message = document.createElement('span');
    message.textContent = entry.message;
    const selection = document.createElement('span');
    selection.className = 'selection-mark';
    selection.textContent = entry.id === selectedId ? '已选中' : '选择查看详情';
    button.append(meta, message, selection);
    button.addEventListener('click', () => {
      selectedId = entry.id;
      for (const other of list.querySelectorAll('button')) {
        const selected = other.dataset.entryId === selectedId;
        other.setAttribute('aria-pressed', String(selected));
        other.querySelector('.selection-mark').textContent = selected ? '已选中' : '选择查看详情';
      }
      renderDetail(entry);
    });
    li.append(button);
    list.append(li);
    if (focusedId === entry.id) button.focus({ preventScroll: true });
  }
  const empty = byId('empty-state');
  empty.hidden = visible.length > 0;
  empty.textContent = dataStatus === 'loading' ? '正在读取数据…'
    : dataStatus === 'error' ? '读取失败，请查看错误提示或重新加载。'
      : entries.length === 0 ? '数据为空，没有日志。'
        : replayActive && source.length === 0 ? '等待下一条回放日志。'
          : '没有匹配日志，请修改搜索词或级别。';
  renderDetail(visible.find((entry) => entry.id === selectedId));
  const ready = dataStatus === 'ready';
  controls.start.disabled = !ready || replayState.status === 'playing' || replayState.status === 'completed';
  controls.pause.disabled = replayState.status !== 'playing';
  controls.reset.disabled = !ready;
  if (ready) byId('status').textContent = `${statusNames[replayState.status]} · 已回放 ${replayState.cursor}/${entries.length} · 当前显示 ${visible.length} 条`;
}

const replay = createReplayController({ onChange(next) { replayState = next; render(); } });

// 教学用慢响应：请求成功后等固定时长，AbortSignal 主动清除模拟计时器。
// 即使某个实际接口忽略取消，data.mjs 的请求序号仍能阻止过期结果。
async function delayedFetch(url, options) {
  const response = await fetch(url, options);
  const delay = Number(new URL(url, location.href).searchParams.get('delay') ?? 0);
  if (delay > 0) await new Promise((resolve, reject) => {
    const { signal } = options;
    let timer;
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      reject(new DOMException('请求已取消', 'AbortError'));
    };
    timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, delay);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
  return response;
}

const loader = createLatestLoader({
  fetchImpl: delayedFetch,
  onState(state) {
    dataStatus = state.status;
    entries = state.entries;
    selectedId = null;
    replayActive = false;
    replay.replaceEntries(entries);
    byId('error').hidden = state.status !== 'error';
    byId('error').textContent = state.status === 'error' ? state.message : '';
    byId('status').textContent = state.message;
    render();
  },
});

const loadSelected = () => { void loader.load(controls.fixture.value); };
controls.form.addEventListener('submit', (event) => { event.preventDefault(); render(); });
controls.query.addEventListener('input', render);
controls.level.addEventListener('change', render);
controls.fixture.addEventListener('change', loadSelected);
controls.reload.addEventListener('click', loadSelected);
controls.start.addEventListener('click', () => { replayActive = true; replay.start(); });
controls.pause.addEventListener('click', () => replay.pause());
controls.reset.addEventListener('click', () => { replayActive = false; replay.reset(); });
window.addEventListener('pagehide', () => { loader.cancel(); replay.dispose(); }, { once: true });
// pagehide 可能进入往返缓存；恢复后重新初始化，避免使用已 disposed 的控制器。
window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
loadSelected();
