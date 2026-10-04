import { validateEntries, filterEntries, createLatestLoader } from './data.mjs';
import { createReplayController } from './replay.mjs';

// W5–6 TODO：在本文件连接纯函数、回放控制器与 DOM。不要导入 solution。
// 提供最小错误反馈以免初始页面看似“已经完成”。下面的提示不是通过验收。
const status = document.getElementById('status');
const error = document.getElementById('error');
status.textContent = '学员练习未完成：先读 task.md，然后实现数据函数、DOM 更新与回放。';
function showTodo() {
  try {
    createReplayController({ entries: [], onChange: () => {} });
    // TODO：创建 latest loader，并把 createElement/textContent 渲染接到 onState。
    throw new Error('学员 TODO：控制器已存在，但 app.mjs 的加载、筛选、列表/详情与事件连接仍需实现。');
  } catch (cause) {
    error.hidden = false;
    error.textContent = cause.message;
  }
}
document.getElementById('controls').addEventListener('submit', (event) => { event.preventDefault(); showTodo(); });
document.getElementById('reload').addEventListener('click', showTodo);
// 实现完成后还需连接 fixture change、query input、level change 和回放三个按钮。
// 离开页面时 cancel loader + dispose replay；恢复往返缓存时重建或重新加载。
void validateEntries; void filterEntries; void createLatestLoader;
