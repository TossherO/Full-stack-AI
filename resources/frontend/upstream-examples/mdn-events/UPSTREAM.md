# MDN事件示例：来源与中文导读

[资料导航](../../../../docs/01-frontend.md#resources-frontend-readme) · [来源清单](../../../../docs/sources.md#resources-frontend-sources)

- 项目：[mdn/learning-area](https://github.com/mdn/learning-area)。
- 固定提交：[dbed6bcb8284634c7549c4da596ec30b0cfc6e7e](https://github.com/mdn/learning-area/commit/dbed6bcb8284634c7549c4da596ec30b0cfc6e7e)。
- 取回日期：2026-10-03。
- 许可：[本地完整CC0 1.0 Universal](LICENSE)，从同一固定提交的根目录LICENSE取回。
- 本目录仅包含两个小型原例子，不含上游媒体、完整仓库、构建系统或MDN文档正文。

| 上游路径 | 本地原件 | SHA-256 |
| --- | --- | --- |
| `javascript/building-blocks/events/random-color-addeventlistener.html` | [点击事件](random-color-addeventlistener.html) | `9f360eba4fc06394f24ff8e6f12682646222dafcc5e1302bdc95df8f41c6cc05` |
| `javascript/building-blocks/events/preventdefault-validation.html` | [表单默认动作](preventdefault-validation.html) | `c75ea3e74830d761e1dc9730930a0c15e025a0b16e277c5f670dff7482657b3b` |
| `LICENSE` | [许可](LICENSE) | `36ffd9dc085d529a7e60e1276d73ae5a030b020313e6c5408593a6ae2af39673` |

两个HTML原件的Git blob SHA与GitHub固定提交目录元数据一致，未改写内容。`index.html` 是新增中文导航，不是上游原件；本页也是新增说明。不要将原例子的标题、校验或随机配色当作生产最佳实践。

运行：在仓库根目录执行 `bash scripts/serve-frontend-lab.sh mdn-events`，浏览器打开localhost:8000。本地无需npm/图像/API，但实际交互仍需浏览器确认。

用时建议：10–20分钟。先观察点击事件，再尝试空/非空字段提交；思考 `preventDefault` 的条件。不把这两个例子扩展成第二个完整项目。
