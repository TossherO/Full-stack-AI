# 前端工程

[学习入口](../README.md) · [验证范围](verification.md) · [资料许可](sources.md)

本手册将学习安排、中文讲义、练习要求与运行命令集中在一处。先做学员练习，再对照参考实现；参考测试通过不代表个人已掌握。

## 目录

- [学习路线](#学习路线)
- [环境与运行](#环境与运行)
- [本地资料导航](#本地资料导航)
- [中文机制讲义](#中文机制讲义)
- [练习与验收](#练习与验收)
- [项目实现与联调](#项目实现与联调)

## 学习路线

- [01｜前端：从浏览器基础到 AI 产品交互](#docs-learning-01-frontend)

<a id="docs-learning-01-frontend"></a>

<a id="docs-learning-01-frontend-01前端从浏览器基础到-ai-产品交互"></a>

### 01｜前端：从浏览器基础到 AI 产品交互


本模块对应 **W3–14，共 12 个有效学习周、72–96 小时**。每周 6–8 小时；这是本仓库的安排，不是资料提供方承诺的课程学时。整条路线为 64 周有效学习加 8 周弹性，本模块不另加缓冲周。资料核验日期：2026-10-03。


W3–14 可直接从 [本地练习导航](#labs-frontend-readme) 开始，配合 [中文机制说明与上游原件](#resources-frontend-readme) 和 [环境说明](#environments-frontend-tools-readme)。W7 起使用 [ResearchDesk 学员入口与分离示例](#projects-researchdesk-frontend-readme)，不重新生成项目。先做 starter，再对照参考，最后按本章各阶段清单完成自己的浏览器检查；[参考验证范围](verification.md)不能代替个人验收。

适合已经会 Python/C++、但没有系统 Web 开发经验的学习者。目标是能独立解释并实现前端交互，后续把真实后端和 AI 服务接进来。本阶段默认 **HTML/CSS → JavaScript → TypeScript → React + Vite**；不要求 Next.js，也不接真实模型。

<a id="docs-learning-01-frontend-入口与出口"></a>

#### 入口与出口

先完成 00 模块的 Git、编辑器、终端和 Node.js 环境准备。会函数、对象、集合和基本调试即可，不需要先学完计算机科学课程。不要跳过 HTML、DOM 和异步直接复制 React 聊天模板。

完成后，应能：

- 用语义 HTML 和响应式 CSS 实现列表、详情、表单；键盘用户也能完成主要操作。
- 解释作用域、闭包、对象引用、事件传播、调用栈、任务/微任务，以及异步结果为何可能乱序。
- 用 TypeScript 描述数据与 UI 状态；理解静态类型不等于运行时数据校验。
- 用 React 拆组件、组织状态与单向数据流，处理请求、取消、错误与逐步更新。
- 为关键组件写行为测试，测量一个真实交互瓶颈并记录改进依据。

阶段成果是一个独立小项目和 **ResearchDesk 研究知识工作台的前端原型**。两者都可以在本地运行，不依赖后端、付费 API 或云服务；它们不是生产级多用户系统。

<a id="docs-learning-01-frontend-只保留三项主资料"></a>

#### 只保留三项主资料

按下面周计划读指定章节，不要求通读所有页面。**中文教程与项目中文站优先**，英文官方说明仅用于缺少可靠中文译文的 API、版本和边界行为核对。MDN、React 等译文可能滞后；中文索引中仍有英文章节，不把“有中文入口”当成“每页都已翻译”。

| 主资料 | 类型、先修与费用 | 本模块如何使用 |
| --- | --- | --- |
| [MDN 中文：学习 Web 开发](https://developer.mozilla.org/zh-CN/docs/Learn_web_development) | MDN 项目站内中文译文，结构化教程与练习；已有编程经验即可。指定公开文章免费，无需购买 MDN Plus 或合作方视频课。 | HTML/CSS、JavaScript、浏览器 API、可访问性。跳过“安装编辑器”等已会内容，不读整套后端课程。 |
| [网道 TypeScript 教程](https://wangdoc.com/typescript/) | 中文原创开源教程，非官方手册；先掌握 JavaScript。公开阅读免费。 | 类型系统、函数/对象/interface、联合类型、收窄与基础泛型；严格检查配置。高级类型体操不是本阶段目标，版本细节以官方手册核对。 |
| [React 官方中文文档](https://zh-hans.react.dev/learn) | 项目官方中文站、交互式教程；先掌握 HTML、JavaScript 模块、数组操作与异步基础。公开文档免费。 | 组件、状态、交互、Effect；完成指定练习，再用自己的数据重做。 |

下面出现的 [现代 JavaScript 教程中文版](https://zh.javascript.info/)、Vite、测试工具和 Web API 页面都是**按需参考**，不是额外要完整修读的课程。现代 JavaScript 教程是原项目提供的社区中文翻译，在线文章免费，不需要购买电子书。开源仓库放在最后，明确作为源码进阶材料。

<a id="docs-learning-01-frontend-周计划"></a>

#### 周计划

每周最低配：约 1.5 小时阅读、3 小时动手、1 小时调试/验证、0.5 小时记录。能投入 8 小时时，优先补边界场景和重做薄弱练习；不自动增加新框架。所有练习、验收和文档时间都包含在周预算内。

<a id="docs-learning-01-frontend-w34htmlcss-与可访问的静态界面1216-小时"></a>

##### W3–4｜HTML、CSS 与可访问的静态界面（12–16 小时）

指定章节：

- 在 [MDN 中文学习目录](https://developer.mozilla.org/zh-CN/docs/Learn_web_development) 中选“使用 HTML 构建内容”→“构建文档”“表单和按钮”；基础语法、链接和图片按需补读。按中文目录进入章节，避免旧链接迁移或英文回退带来的误判。
- 同一目录中选“CSS 样式基础”→“盒模型”“层叠、优先级与继承”；“CSS 排版”→“弹性盒子”“网格”“响应式设计”。选择器按需补齐。
- 同一目录中选“无障碍”→“HTML：无障碍的良好基础”，重点看原生控件、标签、标题结构。

练习：先做“任务日志回放器”的静态页面，包含标题、搜索表单、状态筛选、日志列表和详情区域。样式先用原生 CSS；不同时引入 Tailwind 和组件库。另画一张 ResearchDesk 的列表/详情/笔记低保真草图。

验收：在约 360px 和 1280px 宽度下无意外横向溢出；输入有可识别标签；按钮不是可点击的 `div`；只用 Tab/Shift+Tab/Enter 能访问所有主要控件，焦点可见。能用浏览器开发工具解释一个盒模型或样式覆盖问题。

<a id="docs-learning-01-frontend-w56javascriptdom异步与独立小项目1216-小时"></a>

##### W5–6｜JavaScript、DOM、异步与独立小项目（12–16 小时）

指定章节：

- 在 [MDN 中文学习目录](https://developer.mozilla.org/zh-CN/docs/Learn_web_development) 中选“使用 JavaScript 添加脚本交互”：变量、函数、数组、对象先做小练习检测，再重点读“事件介绍”“事件冒泡”“DOM 脚本简介”。
- 同一目录中读“从服务器获取数据”“使用 JSON”；异步部分选“异步 JavaScript”→“如何使用 Promise”。缺少解释时，从 [现代 JavaScript 中文目录](https://zh.javascript.info/) 选“Promise，async/await”与“网络请求”→“Fetch”，只读当前需要的部分。
- 现代 JavaScript 中文目录中选“模块”→“模块简介”“导出和导入”；只需区分默认/具名导出、模块脚本与文件边界，动手把数据读取与界面更新拆成两个模块。
- 读 [事件循环：微任务和宏任务](https://zh.javascript.info/event-loop)；从同一教程的函数进阶部分补“变量作用域，闭包”，理解调用栈、闭包与任务队列。这里讲浏览器行为，不能直接代替 02 的 Node 运行机制；暂不读共享内存。

练习：比较 JavaScript 与 Python/C++ 的真值、`===`、对象引用、解构和模块；预测并验证一个同步日志、Promise、`setTimeout` 的输出顺序。若 DOM 操作仍生疏，可先用 MDN 中文 [“图片库”挑战](https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Core/Scripting/Image_gallery) 做 1 小时热身，只练列表点击与详情更新，再将该机制改成任务日志；不追加第二个完整项目。将静态页面改成不使用 React 的独立“任务日志回放器”：读取同源 JSON 测试数据，搜索/筛选/查看详情，按时间逐项回放，可暂停。对固定示例先写预期结果，再实现。

验收：从空目录能重做一个事件处理和 DOM 更新；搜索无匹配有空状态；损坏 JSON/读取失败有错误提示；重复点击不会创建多条失控回放。写 300–500 字说明 Promise 回调、定时器和同步代码的关系，以及长同步任务为何可能让页面卡顿。独立小项目到此封版，不继续堆功能。

<a id="docs-learning-01-frontend-w7typescript-与-vite-工具链68-小时"></a>

##### W7｜TypeScript 与 Vite 工具链（6–8 小时）

指定章节：网道 [“类型系统”](https://wangdoc.com/typescript/types)、[“any / unknown / never”](https://wangdoc.com/typescript/any)，并从 [教程目录](https://wangdoc.com/typescript/) 选函数、对象、interface；重点是接口/类型别名、可选字段、联合类型、`unknown`、类型守卫和可判别联合。[“泛型”](https://wangdoc.com/typescript/generics) 只读入门示例，再用一个通用结果容器练习；[tsconfig.json](https://wangdoc.com/typescript/tsconfig.json) 只看项目用到的严格检查配置。复杂条件类型留到进阶。官方 [中文“常见类型”](https://www.typescriptlang.org/zh/docs/handbook/2/everyday-types.html) 可交叉核对；官方中文目录仅部分完成翻译，遇到收窄行为不明确再查 [英文 Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)。

工具参考：[Vite 官方中文“开始”](https://cn.vite.dev/guide/) 的搭建第一个 Vite 项目、npm scripts；从导航“功能”中查 TypeScript/仅转译说明。Vite 的转换过程本身不做类型检查，必须确认脚手架的构建脚本或单独命令确实运行类型检查。

练习：使用已提供的 [ResearchDesk React/TypeScript/Vite骨架](01-frontend.md#projects-researchdesk-frontend-readme)，阅读配置并能从空目录重做最小启动链；日常不重新生成项目。先完成[03类型实验](01-frontend.md#labs-frontend-03-typescript-readme)，再用静态数据理解文档、笔记、加载结果和摘要状态。共享字段为`id/title/sourceUrl/tags`、笔记`id/documentId/text`；这是前端草案，02模块再对齐正式接口。启用严格类型检查，不用`any`隐藏不理解的数据。

验收：能启动、类型检查、构建并本地预览；故意传错字段时检查会失败；能解释“JSON 返回值即使被标注类型，也不代表运行时已经验证”。记录 Node.js、包管理器和依赖版本，提交锁文件。安装时按 00 模块和所选工具的当前要求核对版本，不照搬旧教程的安装命令。

<a id="docs-learning-01-frontend-w89react-组件状态与数据流1216-小时"></a>

##### W8–9｜React 组件、状态与数据流（12–16 小时）

指定章节：

- [描述 UI](https://zh-hans.react.dev/learn/describing-the-ui)：第一个组件、JSX、传递 props、条件渲染、渲染列表、保持组件纯粹。
- [添加交互](https://zh-hans.react.dev/learn/adding-interactivity)：响应事件、state、渲染和提交、状态快照、更新队列、更新 state 中的对象/数组。
- [状态管理](https://zh-hans.react.dev/learn/managing-state)：用 state 响应输入、选择状态结构、组件间共享状态、保留和重置状态。每类选一个官方练习，不需要全做。喜欢项目式讲解时，可从中文 [“井字棋游戏”](https://zh-hans.react.dev/learn/tutorial-tic-tac-toe) 节选状态提升、不可变更新或时间旅行练习，**替代**同类练习而非额外做完整游戏；继续使用已有 Vite 环境。

练习：把 ResearchDesk 实现为文档列表、搜索/标签筛选、选中文档详情、收藏按钮和笔记编辑器。先用内存数据；可用 `localStorage` 保存个人笔记/收藏，但不能把它称为数据库或账户存储。只保存源状态，例如筛选条件和文档集合；过滤结果能计算就不另存一份。

验收：文档使用稳定 ID 作为列表 key；修改对象/数组不直接变更原状态；选中文档与编辑器不会因列表排序错配；能解释 props、state、派生值、状态提升和状态快照。能修复一次闭包旧值或连续更新错误，并提供最小复现。暂不安装 Redux、Zustand 等全局状态库。

<a id="docs-learning-01-frontend-w1011mock-api竞态与流式渲染基础1216-小时"></a>

##### W10–11｜Mock API、竞态与流式渲染基础（12–16 小时）

指定章节：React 中文 [使用 Effect 同步](https://zh-hans.react.dev/learn/synchronizing-with-effects)，重点看依赖与 cleanup；[你可能不需要 Effect](https://zh-hans.react.dev/learn/you-might-not-need-an-effect)，重点区分计算、用户事件和外部同步。参考 MDN 中文 [AbortController](https://developer.mozilla.org/zh-CN/docs/Web/API/AbortController)、[使用可读流](https://developer.mozilla.org/zh-CN/docs/Web/API/Streams_API/Using_readable_streams) 中消费 fetch 流的部分；中文 [Fetch：中止](https://zh.javascript.info/fetch-abort) 可辅助理解。本阶段不要求完成整个 Streams API。

练习：为 ResearchDesk 加一个可替换的 Mock API 层，返回 Promise 或可取消的模拟文本流；可直接在浏览器中运行，不部署 Mock 服务器。支持指定延迟、空结果和失败，UI 明确展示加载/空/失败/重试。用定时产出的文本片段模拟“生成摘要”，实现开始、逐步追加、停止、完成和失败；清楚标注这是模拟，不是接入了 LLM。

验收：快速从文档 A 切到 B 时，A 的慢结果不能覆盖 B；停止或组件卸载后，旧片段不再追加；取消与失败分别展示；Effect cleanup 在开发环境重复挂载检查下仍正确。摘要用文本渲染，不把未经处理的内容作为 HTML 插入。能画出“事件→异步操作→状态更新→React 渲染”的执行顺序。

边界：本阶段学的是**逐步更新 UI 的能力**。模拟流可以用可取消定时器或异步迭代器；`AbortSignal` 不会自动取消你自写的生成器，必须实现退出与资源清理。真实 HTTP 流的消息边界与 SSE 协议到 04 模块再实现；需要手动消费字节流时另补解码，不把一次网络 chunk、一个字符和一条协议消息视为同一件事。

<a id="docs-learning-01-frontend-w12组件测试与可访问性复查68-小时"></a>

##### W12｜组件测试与可访问性复查（6–8 小时）

工具参考：[Vitest 中文：快速起步](https://cn.vitest.dev/guide/)、[测试环境](https://cn.vitest.dev/guide/environment.html)；中文翻译维护于 [项目组织仓库](https://github.com/vitest-dev/docs-cn)，按所装版本核对要求。React Testing Library 暂未核验到同等可靠且完整的中文资料，保留少量官方英文：[Introduction](https://testing-library.com/docs/react-testing-library/intro/)、[About Queries](https://testing-library.com/docs/queries/about/)、[user-event Introduction](https://testing-library.com/docs/user-event/intro/)。只学习安装/环境、断言、角色/标签查询、用户操作和异步等待，可为指定 API 写中文实验笔记；Vitest 是测试运行框架，Testing Library 是组件测试辅助工具，不要混为一谈。

练习：用 Vitest + React Testing Library 写至少 6 条行为测试，覆盖搜索结果、空状态、笔记修改、失败后重试、摘要完成、摘要停止后不再更新。用 `jsdom` 等适当环境跑组件测试，并按官方说明配置依赖；优先通过角色和可访问名称查找元素，不以大段快照代替行为断言。

验收：测试可非交互地运行，不靠真实网络和长时间等待；至少一个旧 bug 有“修复前失败、修复后通过”的回归测试。再人工检查键盘、输入标签、焦点、错误提示和颜色以外的信息表达；生成状态可适度播报，不让屏幕阅读器逐片段反复读全文。DOM 模拟环境不证明真实布局和可访问性完全正确，全浏览器/E2E 测试留到 05 模块。

<a id="docs-learning-01-frontend-w13性能测量与组件边界68-小时"></a>

##### W13｜性能测量与组件边界（6–8 小时）

指定参考：React 官方中文 [Profiler](https://zh-hans.react.dev/reference/react/Profiler) 的用法和限制；复习“状态管理”与“保持组件纯粹”。先用浏览器性能工具或 React DevTools Profiler 观察，再决定优化措施。

练习：把测试数据增加到几百条，记录输入筛选、切换详情或模拟流更新的一次基线。选择一个实际发现的问题，例如无关组件重复渲染、每个片段重复做昂贵计算或状态更新粒度过细；改进后在相同数据、浏览器与构建条件下复测。整理 UI 组件、状态逻辑、Mock API 和数据类型的边界，避免把所有代码挤进一个组件。

验收：保存测量方法、现象、前后对比和取舍；没有明显瓶颈时也可以说明证据，不为了交作业到处加 `memo/useMemo`。交互中能搜索、滚动和停止生成，控制台没有未处理异常；测试仍通过。不要求学习 React Fiber 源码、虚拟列表全套或追求不切实际的满分性能分数。

<a id="docs-learning-01-frontend-w14researchdesk-前端阶段验收68-小时"></a>

##### W14｜ResearchDesk 前端阶段验收（6–8 小时）

不再增加新课程。整合前面增量，完成可重复演示与交接说明。

验收脚本：从文档列表搜索并打开一篇文档 → 添加笔记/收藏 → 启动模拟摘要 → 中途停止 → 重试并完成 → 注入加载失败并恢复。另演示空结果、移动布局、键盘操作和旧请求不覆盖新选择。

提交阶段说明：运行/检查/测试方法、功能与已知限制、组件与数据流、Mock API 边界、测试列表、一个 bug 复盘和性能记录；录一段约 3 分钟演示。交给 02 模块的是可替换的数据访问层，不是把 Mock 实现混在组件内部的页面。

<a id="docs-learning-01-frontend-项目范围与通过条件"></a>

#### 项目范围与通过条件

**独立小项目：任务日志回放器（W3–6 内完成）。** 原生 HTML/CSS/JavaScript，使用公开或自造 JSON 日志，完成搜索/筛选/详情/回放/暂停。它检验你是否理解浏览器编程，而不只是会写 JSX。不要接真实 Agent，也不在此项目学数据库。

**长期项目增量：ResearchDesk 前端原型（W7–14）。** React/TypeScript，离线文档数据、个人笔记/收藏、Mock 加载与失败、可取消模拟摘要、组件行为测试和基本性能记录。后端、鉴权、数据库、真实 AI、部署分别在后续模块替换或扩展。

通过条件是上述验收可运行、可解释、可重现，且能不依赖 AI 重写一个核心小组件。看完视频、代码能够启动、生成了大量代码或安装了很多库，都不能单独作为通过证据。如果最低功能没做稳，先取消进阶任务，使用总览中的弹性周补齐。

<a id="docs-learning-01-frontend-必须进阶与选修"></a>

#### 必须、进阶与选修

- **必须（72–96 小时内）：** 原生 Web 基础、JavaScript 浏览器机制、TypeScript 常用类型、React 状态与 Effect、Mock API 和取消/竞态、流式 UI 基础、语义/键盘可访问性、组件测试、一次有依据的性能检查。
- **进阶（仅余力时做，每项约 2–4 小时，不是通过条件）：** 将复杂摘要状态改为 reducer；为 JSON 输入增加运行时校验；实现安全的结构化引用展示；研究一处真实 AI UI 的组件组合方式。先修是本模块必须项，不补完整源码阅读课。
- **选修（不计入本模块预算）：** Next.js、路由与深链接、Tailwind/组件库、TanStack Query、外部状态库、虚拟列表、SSR/RSC。按未来项目需要选一个；不要一次把所有工具加入 ResearchDesk。Next.js 应在理解客户端/服务器边界后再学，不把掌握 React 等同于掌握 Next.js。

<a id="docs-learning-01-frontend-一项中文-ai-ui-示例与源码进阶材料"></a>

##### 一项中文 AI UI 示例与源码进阶材料

[Ant Design X](https://github.com/ant-design/x) 是中文社区维护的开源 React/TypeScript AI UI **组件项目及源码**，有 [中文介绍](https://x.ant.design/docs/react/introduce-cn/)、[Sender 输入框示例](https://x.ant.design/components/sender-cn/) 和 [Bubble 对话气泡示例](https://x.ant.design/components/bubble-cn/)，不是从零到就业的课程。先修是 React 状态、TypeScript 和异步交互；公开文档与源码阅读免费，本阶段不需要真实模型或商业服务，也不要求安装整套组件库。

仅在 W14 必须项完成后，用 **1–2 小时**选 Sender 的受控输入、loading/onCancel，或 Bubble 的消息展示示例，固定 tag/commit，追踪其 props、状态与组合边界，写一页与你自己的实现对比。时间从本阶段实践配额中划出，没余力就不做；只读与你的问题有关的代码，不通读单仓库，也不直接接库来替代手写的最小练习。`onCancel` 只是前端事件，不证明后端任务已终止；跳过浏览器直连模型的示例，任何真实密钥都只能在服务端。

<a id="docs-learning-01-frontend-时间不足时怎么收缩"></a>

#### 时间不足时怎么收缩

保留列表/搜索/详情、一个笔记表单、一个可取消模拟摘要和关键测试；减少样式打磨、数据量与组件数量。收藏、本地持久化可先采用最简单实现。撤掉所有选修，进阶留到弹性周。若 DOM/Promise 或 React 状态理解不稳，不靠引入更高级框架绕过去。

预算复核：W3–4 12–16h + W5–6 12–16h + W7 6–8h + W8–9 12–16h + W10–11 12–16h + W12 6–8h + W13 6–8h + W14 6–8h = **72–96h**。最终检查后进入 [02｜后端](02-backend.md#docs-learning-02-backend)。


## 环境与运行

- [前端工具环境：Conda 与 Node](#environments-frontend-tools-readme)

<a id="environments-frontend-tools-readme"></a>

<a id="environments-frontend-tools-readme-前端工具环境conda-与-node"></a>

### 前端工具环境：Conda 与 Node

[本地练习入口](01-frontend.md#labs-frontend-readme) · [环境与验收记录](verification.md)

前端章节使用两套职责分明的工具：nvm管理Node，Conda管理轻量Python工具。Node不放进Conda；Python只提供原生练习的静态服务，不是业务后端。React/Vite直接运行在Node下，不要求激活Conda。

<a id="environments-frontend-tools-readme-首次准备"></a>

#### 首次准备

在仓库根目录执行：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm install
nvm use
conda env create -f environments/frontend-tools/environment.yml --no-default-packages
bash scripts/check-frontend-env.sh
```

本机 nvm 路径已确认存在；其他机器请换成自己的入口。`.nvmrc` 固定 Node `v24.21.0`，该版本随附 npm `11.19.0`。环境 `fullstack-ai-tools` 已存在时不要重复创建，更不要覆盖或删除，先运行 `conda run -n fullstack-ai-tools python --version` 核对。

Python 规格为 3.12；本仓库参考环境为 Python 3.12.14，自己的实际补丁版本用上述命令核对。`environment.yml` 允许同一主次版本下更新，不是精确锁文件。同平台精确重建可使用提供的 `explicit-linux-64.txt`，它只适用于 Linux x86_64，其他平台使用 YAML 重新解析。

```bash
conda create -n fullstack-ai-tools-repro --file environments/frontend-tools/explicit-linux-64.txt
```

只有确实要验证重建时才创建这个额外环境；不必日常安装两份 Python。未创建 `fullstack-ai-tools` 而使用另一个名称时，需明确调整自己的运行方式；标准启动脚本固定使用原名称。

<a id="environments-frontend-tools-readme-日常启动"></a>

#### 日常启动

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/check-frontend-env.sh 8000
bash scripts/serve-frontend-lab.sh smoke 8000
```

Windows 浏览器打开 `http://localhost:8000`，点击同源数据检查按钮。Ctrl+C 停止后再换其他入口。完整入口表在[练习导航](01-frontend.md#labs-frontend-readme)。

所有脚本使用 `bash scripts/…`，不要求先修改执行权限。不自动加载你的 shell 配置，不切换全局 nvm 默认值，不向 Conda base 安装依赖。

<a id="environments-frontend-tools-readme-测试"></a>

#### 测试

React/TypeScript工具链已安装在[单一前端项目](01-frontend.md#projects-researchdesk-frontend-readme)，精确版本由package与lock固定。在仓库根目录加载Node后使用`npm --prefix projects/researchdesk/frontend ci`重建依赖，`run dev`启动5173，`run check:reference`验证学习包；`run check`为学员作业验收，初始TODO应失败。构建预览固定4173，两者均只绑定回环地址且端口冲突不自动换号。不新增全局npm工具或模型SDK。

原生 JS 练习没有第三方 npm 依赖；学员和参考实现采用 Node 内置测试。提供锁文件后可以离线复现依赖元数据，具体命令见[回放器说明](01-frontend.md#labs-frontend-02-js-log-replayer-readme)。不要为了前端先安装 pytest、AI SDK 或 Playwright。

`check-frontend-env.sh` 检查准确 Node 版本、npm、工具 Python 与端口；只诊断，不安装、杀进程或更改默认环境。端口探测暂时绑定再释放，不保证随后启动没有竞争。提示权限限制时不要把它误读为端口一定被占用。

<a id="environments-frontend-tools-readme-安全与常见问题"></a>

#### 安全与常见问题

- 服务只发布预先列出的练习目录，绑定 `127.0.0.1`；不能传任意目录、仓库根目录或符号链接入口。
- `temp/` 有个人资料，禁止用 `python -m http.server` 在仓库根目录直接启动。
- `file://` 下读取 JSON 可能失败；请使用同源 HTTP，不通过关闭浏览器安全限制解决。
- Windows 无法访问：先确认 WSL 服务已启动、端口一致，再查[WSL 中文网络说明](https://learn.microsoft.com/zh-cn/windows/wsl/networking)。不默认改为 `0.0.0.0` 或关闭防火墙。
- npm 项目用 `npm ci` 复现锁文件；该命令可能重建 `node_modules`，不要把个人文件放进去。
- 当前 Ubuntu 20.04 不在本仓库固定 Playwright 版本的 Linux 支持平台中；本章先人工验证响应式、键盘与焦点，后续 [测试交付章节](05-testing-delivery-operations.md) 使用受保护的 Windows Edge 客户端完成 E2E，不通过临时升级系统解决。

来源：[nvm](https://github.com/nvm-sh/nvm)、[Conda 环境创建](https://docs.conda.io/projects/conda/en/stable/commands/env/create.html)、[Python 中文静态服务](https://docs.python.org/zh-cn/3.12/library/http.server.html)。这里是本仓库的操作说明，不是上游文档镜像。


## 本地资料导航

- [前端本地中文学习资料](#resources-frontend-readme)

<a id="resources-frontend-readme"></a>

<a id="resources-frontend-readme-前端本地中文学习资料"></a>

### 前端本地中文学习资料

[练习入口](01-frontend.md#labs-frontend-readme) · [前端章节](01-frontend.md#docs-learning-01-frontend) · [来源与许可](sources.md#resources-frontend-sources)

这是前端章节的精选学习包，不是 MDN/React 全站镜像。中文说明由本仓库独立编写，上游小示例和中文章节保留来源、固定版本与许可。

| 内容 | 对应阶段 | 建议读法 |
| --- | --- | --- |
| [语义、布局与可访问性](01-frontend.md#resources-frontend-reading-01-html-css-and-accessibility) | W3–4 | 边读边做静态界面，不从头读完整CSS参考手册 |
| [JavaScript浏览器机制](01-frontend.md#resources-frontend-reading-02-javascript-browser-mechanisms) | W5 | 先预测输出，再运行[机制实验](01-frontend.md#labs-frontend-examples-readme) |
| [数据与回放设计](01-frontend.md#resources-frontend-reading-03-data-and-replay-design) | W5–6 | 先写状态与验收，再实现；这里不提供整份代码答案 |
| [MDN事件小示例导读](../resources/frontend/upstream-examples/mdn-events/UPSTREAM.md) | W5 | 对照事件与默认动作，只改自己的实验，不改上游快照 |
| [TypeScript与React状态](01-frontend.md#resources-frontend-reading-04-typescript-and-react-state) | W7–9 | 配合[类型实验](01-frontend.md#labs-frontend-03-typescript-readme)与学员组件 |
| [异步、Effect与取消](01-frontend.md#resources-frontend-reading-05-effects-races-and-cancellation) | W10–11 | 对照固定时序；区分清理资源与忽略旧结果 |
| [组件行为测试](01-frontend.md#resources-frontend-reading-06-testing-tools-and-behavior) | W12 | 从用户操作写断言；参考绿不等于学员完成 |
| [性能与交接方法](01-frontend.md#resources-frontend-reading-07-performance-and-handoff) | W13–14 | 同条件测量，不制造性能结论 |
| [网道TypeScript原件](../resources/frontend/upstream-examples/wangdoc-typescript/UPSTREAM.md) | W7 | 本地3章：unknown、收窄、泛型；CC BY-SA 3.0 |
| [React官方中文原件](../resources/frontend/upstream-examples/react-zh/UPSTREAM.md) | W8–11 | 状态与Effect两份源码正文；CC BY 4.0，非完整网站 |

MDN示例可通过 `bash scripts/serve-frontend-lab.sh mdn-events` 打开。网道Markdown和React原始MDX在编辑器阅读，不启动上游网站生成器；文内未下载的页面/图片与自定义组件明确不属于离线镜像。可运行的React机制示例在 [ResearchDesk参考入口](#projects-researchdesk-frontend-readme)。Ant Design X仅为可选在线源码对照，不属于需要复制或安装的必修组件库。

重要边界：示例能运行不代表它是生产代码；前端校验不等于服务端校验；原生JS纯函数测试不等于真实浏览器测试；本地代码不等于首次安装不需要网络。


## 中文机制讲义

- [01｜先把静态网页做成清楚、可操作的界面](#resources-frontend-reading-01-html-css-and-accessibility)
- [02｜从已有编程经验过渡到浏览器JavaScript](#resources-frontend-reading-02-javascript-browser-mechanisms)
- [03｜回放器：先定义状态，再安排计时器](#resources-frontend-reading-03-data-and-replay-design)
- [类型与 React 状态：约束数据，保留真正的来源](#resources-frontend-reading-04-typescript-and-react-state)
- [Effect、竞态与取消：区分时序、资源和界面](#resources-frontend-reading-05-effects-races-and-cancellation)
- [测试工具分别做什么：检查行为，不把参考全绿当作业完成](#resources-frontend-reading-06-testing-tools-and-behavior)
- [性能与交接：把猜测变成可核验的记录](#resources-frontend-reading-07-performance-and-handoff)

<a id="resources-frontend-reading-01-html-css-and-accessibility"></a>

<a id="resources-frontend-reading-01-html-css-and-accessibility-01先把静态网页做成清楚可操作的界面"></a>

### 01｜先把静态网页做成清楚、可操作的界面

[资料导航](01-frontend.md#resources-frontend-readme) · [对应任务](01-frontend.md#labs-frontend-01-html-css-task)

本页为原创学习说明，配合任务中的实际页面阅读；不是MDN正文译文。

<a id="resources-frontend-reading-01-html-css-and-accessibility-语义先于样式"></a>

#### 语义先于样式

`main` 表示主要内容，`h1/h2` 建立标题层次，`form` 组织输入，`label` 为输入命名，`button` 表示操作。它们不只是“不同名字的div”：浏览器会提供默认交互和无障碍语义。

```html
<label for="query">检索关键字</label>
<input id="query" name="query" type="search">
<button type="submit">检索</button>
```

这里的 `for` 必须与唯一 `id` 对应。表单内按钮若不是提交动作，应明确 `type="button"`。不要用可点击的div重造按钮：你还需要补键盘、焦点和语义，初学阶段没有必要。

检查方法：只用Tab/Shift+Tab移动，观察焦点；输入标签点击后是否定位到输入；浏览器Accessibility面板里控件叫什么。占位文字不能代替标签。

<a id="resources-frontend-reading-01-html-css-and-accessibility-布局先写关系再调数字"></a>

#### 布局先写关系，再调数字

为日志列表与详情画出两个区域。宽屏可以两列，窄屏改一列；不要把桌面尺寸缩小后硬塞进手机宽度。

- 盒模型：设置宽度时边框和padding是否计入？用 `box-sizing: border-box` 明确预期。
- Flex适合沿一个方向排列工具栏；Grid适合列表/详情这类二维区域。
- 长日志、长URL和输入控件可能撑开布局，关注 `min-width: 0`、换行和最大宽度，而不只调整字体。
- 不先引入Tailwind或组件库。先在开发工具Computed面板解释一次样式被覆盖的原因。

<a id="resources-frontend-reading-01-html-css-and-accessibility-可访问性是行为不是一组属性"></a>

#### 可访问性是行为，不是一组属性

重点检查：可见标签、原生按钮、清晰焦点、合理标题、足够可读性、非颜色的状态文字。不要给所有元素随意加 `tabindex` 或 `role`；优先利用原生HTML。

静态练习没有JavaScript：页面必须明确提示搜索/回放控件只是结构示意，不能把它当作已实现产品。在后续动态页面中，状态提示可以使用适当的live region，但不让每条片段反复播报整份内容。

<a id="resources-frontend-reading-01-html-css-and-accessibility-完成后回答"></a>

#### 完成后回答

1. 360px宽度出现横向滚动，是哪个元素造成的？能展示Computed证据吗？
2. 列表、详情和表单为何使用这些HTML元素？
3. 不看参考页面，能重做一个有标签、焦点和响应式布局的小表单吗？

参考：[MDN中文Web学习目录](https://developer.mozilla.org/zh-CN/docs/Learn_web_development)。按前端章节指定小节查阅，不要求通读整个站点。


<a id="resources-frontend-reading-02-javascript-browser-mechanisms"></a>

<a id="resources-frontend-reading-02-javascript-browser-mechanisms-02从已有编程经验过渡到浏览器javascript"></a>

### 02｜从已有编程经验过渡到浏览器JavaScript

[资料导航](01-frontend.md#resources-frontend-readme) · [机制实验](01-frontend.md#labs-frontend-examples-readme) · [回放器任务](01-frontend.md#labs-frontend-02-js-log-replayer-task)

本页为原创学习说明。你已有Python/C++经验，重点补浏览器边界，不重新学习“什么是函数”。

<a id="resources-frontend-reading-02-javascript-browser-mechanisms-值引用和比较"></a>

#### 值、引用和比较

默认使用 `===` 做严格比较，先避免隐式转换带来的意外。对象赋值复制的是引用，不是深拷贝。展开语法只做浅拷贝，嵌套对象仍可能共享。

```js
const original = { title: '实验资料', tags: ['demo'] };
const alias = original;
const shallow = { ...original };
alias.title = '已修改';
shallow.tags.push('shared');
```

运行前写下三个对象的title/tags预期，再用机制实验核对。后续React中的不可变更新建立在这类语义上，不只是记住一个语法模板。

<a id="resources-frontend-reading-02-javascript-browser-mechanisms-dom事件与模块"></a>

#### DOM、事件与模块

DOM是浏览器中的树。读取数据、筛选数据和更新DOM是不同职责：把纯数据函数从 `document` 操作里分离，才能在没有浏览器的Node测试中验证它们。

事件的 `target` 是事件起点，`currentTarget` 是当前监听器所在元素。冒泡能让容器处理子元素事件，但监听器必须区分点击了什么。`preventDefault()` 阻止默认动作；`stopPropagation()` 影响传播，它们不是一回事。

本地MDN表单示例展示了空字段时阻止提交。非空字段时未阻止默认提交，因此仍可能导航/刷新；这个演示没有业务服务器，也不是可靠的完整表单校验方案。

ES模块用 `export/import` 明确文件接口。模块必须通过HTTP入口运行；模块模式还采用严格语义。不要在数据模块的顶层读取DOM，否则Node导入它也会报错。

<a id="resources-frontend-reading-02-javascript-browser-mechanisms-异步不是自动并行执行你的同步代码"></a>

#### 异步不是自动并行执行你的同步代码

```js
console.log('A');
setTimeout(() => console.log('B'), 0);
Promise.resolve().then(() => console.log('C'));
console.log('D');
```

本例预期为A、D、C、B：当前同步执行结束后处理Promise微任务，再处理到期的定时器任务。`setTimeout(..., 0)` 不是“立即执行”，长同步任务仍会阻塞页面。这个例子不能直接替代Node事件循环的完整解释。

`await fetch()` 后的结果可能比另一个请求更晚回来。取消旧请求和拒绝旧结果是两个不同防线：有的任务不能及时取消，因此仍需要“这是否还是当前请求”的检查。

<a id="resources-frontend-reading-02-javascript-browser-mechanisms-本周练习"></a>

#### 本周练习

- 在事件实验里分别点击子元素和容器，解释两种target。
- 用引用实验解释浅拷贝；不要只背“对象是引用类型”。
- 改事件循环实验中的一个Promise或定时器，先预测再运行。
- 独立实现一个点击后用 `textContent` 更新区域的模块，不导入参考答案。

参考：[MDN中文目录](https://developer.mozilla.org/zh-CN/docs/Learn_web_development)、[现代JavaScript中文事件循环](https://zh.javascript.info/event-loop)。


<a id="resources-frontend-reading-03-data-and-replay-design"></a>

<a id="resources-frontend-reading-03-data-and-replay-design-03回放器先定义状态再安排计时器"></a>

### 03｜回放器：先定义状态，再安排计时器

[资料导航](01-frontend.md#resources-frontend-readme) · [完整任务与契约](01-frontend.md#labs-frontend-02-js-log-replayer-task)

本页为原创设计提示，不是参考实现。精确按钮和测试语义以任务书为准。

<a id="resources-frontend-reading-03-data-and-replay-design-拆开四件事"></a>

#### 拆开四件事

1. 读取同源JSON并处理HTTP/解析失败。
2. 根据查询和level计算可见数据。
3. 记录回放状态与当前位置，安排下一次更新。
4. 把当前状态渲染成DOM。

纯函数不会读取DOM、修改输入或启动定时器。这样的函数更容易测试，也更容易在React阶段复用思想。TypeScript还没学到时，可以先用普通对象和明确字段契约。

<a id="resources-frontend-reading-03-data-and-replay-design-一个计时器不是状态机"></a>

#### 一个计时器不是状态机

启动、暂停、恢复、重置和自然完成会改变状态。先列出按钮在各状态下的预期，再设计代码。至少回答：

- 连续点击开始是否创建了多个计时器？
- 暂停后已经排队的回调到达，是否还会追加？
- 恢复从哪里继续，是否跳过或重复记录？
- 换数据时，旧计时器如何清理？
- 空数据是否需要进入“运行中”？

不要把“清除了一个timer”当作所有问题都解决了。状态检查与资源清理一起工作；后续取消AI模拟流也有相似边界。

<a id="resources-frontend-reading-03-data-and-replay-design-可控实验比长时间等待好"></a>

#### 可控实验比长时间等待好

测试中注入调度器，用确定的tick推进时间。先检查当前可见记录数，再模拟一次触发，检查索引和状态；暂停后模拟迟到回调，结果也不应改变。

对于请求竞态，用两个可手动完成的Promise：先发A，再发B，先完成B最后完成A。界面仍应保持B，而不是碰巧在某次联网环境下通过。

<a id="resources-frontend-reading-03-data-and-replay-design-数据和输出的边界"></a>

#### 数据和输出的边界

前端从同源fixtures读取自造数据；`fetch` 返回HTTP错误时通常仍会得到Response，需检查 `response.ok`。JSON解析成功只说明语法合法，不说明字段正确；当前练习使用轻量契约检查，不添加大型校验框架。

日志始终按文本展示：即便消息里写着 `<script>` 或 `<img onerror=…>`，也只能成为可见字符串，不能执行。不要为了“方便渲染”把输入直接放入 `innerHTML`。

<a id="resources-frontend-reading-03-data-and-replay-design-记录一条复盘"></a>

#### 记录一条复盘

选择重复启动、暂停后追加或旧请求覆盖其中一个问题。写下最小复现、预期、实际、原因、修复和会防止复发的测试。参考实现通过仅证明参考实现，不代表自己的starter已经完成。


<a id="resources-frontend-reading-04-typescript-and-react-state"></a>

<a id="resources-frontend-reading-04-typescript-and-react-state-类型与-react-状态约束数据保留真正的来源"></a>

### 类型与 React 状态：约束数据，保留真正的来源

本页是为本仓库原创的中文解释，不是上游全文翻译。配套 [类型实验](01-frontend.md#labs-frontend-03-typescript-readme) 与 [状态任务](01-frontend.md#labs-frontend-04-react-state-readme)。阅读和练习时间计入 W7–9，不追加课程。

<a id="resources-frontend-reading-04-typescript-and-react-state-类型检查不会替你检查网络数据"></a>

#### 类型检查不会替你检查网络数据

TypeScript 描述的是代码中的静态约束。`JSON.parse` 得到的对象不会因为写上 `as ResearchDocument` 就自动拥有合法字段；断言不执行验证。外部输入先当作 `unknown`，检查后才能做字符串/数组操作。

```ts
function cleanLabel(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('需要字符串');
  return value.trim();
}
```

这里的 `typeof` 既是运行时检查，也是类型收窄依据；`any` 则会让许多错误访问直接逃过静态检查。一个函数要同时回答“编译器允许哪些输入”和“运行时不合法输入怎么处理”。[网道 any/unknown/never](https://wangdoc.com/typescript/any) 解释这些区别；正式 API 的运行时校验到后端模块继续学习。

联合类型描述可能出现的不同形状。成功和失败不必都有所有字段；先依据共同的判别字段判断分支，再取该分支的数据。泛型不是让类型变成任意，而是把输入中的具体信息带到输出；`findById<T extends { id: string }>` 只要求元素有 ID，找到的仍是带原始额外字段的 `T`。空数组/查找失败应该保留 `undefined`，而不是靠断言假装一定存在。参考 [网道类型系统](https://wangdoc.com/typescript/types) 与 [基础泛型](https://wangdoc.com/typescript/generics)。

`tsc` 做静态检查，Node 的类型擦除和 Vite 的 TS 转换只让代码可执行/构建，不承担同样的检查。TODO 中 `throw` 可以满足返回类型，却没有实现正常行为：必须再跑运行契约。三种检查不能混为一谈。

<a id="resources-frontend-reading-04-typescript-and-react-state-react-不是自动刷新变量的模板"></a>

#### React 不是自动刷新变量的模板

一次 render 看到的是一次状态快照。事件处理函数闭包引用当次 render 的值；调用 setter 是安排更新，不是立刻改写当前闭包中的变量。

```tsx
// 假设当前 count 为 0；同一事件中连续两次这样更新仍可能得到 1。
setCount(count + 1);
setCount(count + 1);
// 若意图是在先前结果上累计，应使用两次函数式更新。
setCount(previous => previous + 1);
setCount(previous => previous + 1);
```

这是两种独立实验写法，不要把四行连着执行后猜结论。实际验证前先写预测；再读 React 中文 [状态快照](https://zh-hans.react.dev/learn/state-as-a-snapshot) 和 [更新队列](https://zh-hans.react.dev/learn/queueing-a-series-of-state-updates)。

<a id="resources-frontend-reading-04-typescript-and-react-state-少存一份状态少一处失步"></a>

#### 少存一份状态，少一处失步

ResearchDesk 的源状态可能是查询词、标签、选中 ID、笔记和收藏。匹配列表、选中文档、是否已收藏通常可以计算，不必同时作为另一份 state。

| 数据 | 推荐归属/来源 | 容易出错的做法 |
| --- | --- | --- |
| 查询词、标签 | 输入对应 state | 从 DOM 再读另一份状态 |
| 可见资料 | 文档集合与筛选条件派生 | Effect 同步第二份 filtered state |
| 选中文档 | selectedId 查找 | 记列表下标，排序后错配 |
| 笔记草稿 | 明确按资料 ID 归属 | A 的草稿在切换后写给 B |
| 共享笔记/收藏 | 最近共同父组件持有，事件更新 | 多个子组件互相复制相同状态 |

不可变更新不是“所有对象每次深拷贝”，而是对要改变的层级创建新值。替换数组中的一个笔记时，返回新数组和修改后的项，没改的项可保持引用。直接改旧对象可能破坏快照，也使后续比较和调试难以理解。

稳定 key 告诉 React 列表项的身份，不只是消除警告。资料 ID 对应实际内容；数组下标对应位置，列表变化时不是可靠身份。草稿在切换时保留或清空都可设计，但需要有明确规则。[React 中文：选择状态结构](https://zh-hans.react.dev/learn/choosing-the-state-structure)、[数组更新](https://zh-hans.react.dev/learn/updating-arrays-in-state)、[保留和重置状态](https://zh-hans.react.dev/learn/preserving-and-resetting-state) 用于核对具体机制。

机制页 `StateLab` 能说明上述关系，不是可直接替代自己的工作台。学完后，不看参考重新连接列表、笔记与收藏，才知道是否掌握。


<a id="resources-frontend-reading-05-effects-races-and-cancellation"></a>

<a id="resources-frontend-reading-05-effects-races-and-cancellation-effect竞态与取消区分时序资源和界面"></a>

### Effect、竞态与取消：区分时序、资源和界面

原创中文机制说明，配套 [异步交互任务](01-frontend.md#labs-frontend-05-async-interaction-readme)。本阶段仅使用本地 Mock；不把定时片段称为 SSE。

<a id="resources-frontend-reading-05-effects-races-and-cancellation-哪些动作需要-effect"></a>

#### 哪些动作需要 Effect

筛选列表属于计算，点击生成属于用户事件，都不必为了“用了 React”就放进 Effect。Effect 适合把已提交的界面状态与外部系统同步，例如选中资料 ID 后读取对应详情。其依赖是同步所用的响应式值；不能删依赖来阻止 bug 暴露。

先读 React 中文 [使用 Effect 同步](https://zh-hans.react.dev/learn/synchronizing-with-effects) 和 [你可能不需要 Effect](https://zh-hans.react.dev/learn/you-might-not-need-an-effect)。重试可以是明确的事件/请求动作；如果用重试计数触发同步，也要解释其作用。

<a id="resources-frontend-reading-05-effects-races-and-cancellation-完成顺序不等于发起顺序"></a>

#### 完成顺序不等于发起顺序

请求 A 后选 B，B 可能先完成。异步结果拥有的是它发起时的文档 ID，不是“现在界面想展示的资料”。因此晚到结果需要判定仍然有效，而不是任何 Promise resolve 都能写 state。

下面只说明一个 Effect 作用域的机制。`api/selectedId/setDetail/setError` 假设由组件提供，不是完整作业实现：

```tsx
useEffect(() => {
  if (selectedId === null) return;
  let active = true;
  const controller = new AbortController();
  api.getDocument(selectedId, { signal: controller.signal })
    .then(detail => {
      if (active && !controller.signal.aborted) setDetail(detail);
    })
    .catch((error: unknown) => {
      if (active && !controller.signal.aborted) setError(error);
    });
  return () => {
    active = false;
    controller.abort();
  };
}, [api, selectedId]);
```

`active` 属于这一轮同步的闭包，cleanup 让这一轮失去更新权限；controller 用于减少旧资源消耗。若接口忽略 signal，`active` 仍能拒绝旧结果，但旧工作可能继续消耗资源。`api` 应具有可解释的稳定身份，不能每次 render 都重新构造而无意反复触发请求。

事件启动的多个并发操作可以用请求序号或类似身份机制。无论具体实现如何，清理 A 不能误取消 B；捕获本轮 controller 比在旧 cleanup 中随便读取可变的“当前 controller”更容易说明所有权。

<a id="resources-frontend-reading-05-effects-races-and-cancellation-三件不同的事"></a>

#### 三件不同的事

| 行为 | 解决什么 | 不能单独证明什么 |
| --- | --- | --- |
| `abort()` 并主动处理 signal | 取消支持它的等待/流、清理资源 | 自写代码自动退出；未来服务器任务终止 |
| 拒绝过期请求/片段 | 旧结果不覆盖当前界面 | 旧任务停止消耗资源 |
| 显示 cancelled | 用户知道这次操作停止 | 底层资源确实清理完成 |

MDN 中文 [AbortController](https://developer.mozilla.org/zh-CN/docs/Web/API/AbortController) 与中文 [Fetch：中止](https://zh.javascript.info/fetch-abort) 说明 signal 的传递。本地 `setTimeout` 和异步生成器需要自己监听 signal、清理定时器、从循环退出；调用 abort 不会自动替你写这些逻辑。

<a id="resources-frontend-reading-05-effects-races-and-cancellation-模拟摘要也需要生命周期"></a>

#### 模拟摘要也需要生命周期

开始时进入 loading；首片段后 streaming；正常耗尽 completed；用户停止 cancelled；真正异常 error。停止可以发生在首片段前、片段间、最后片段后。界面策略必须明确：本任务停止保留已显示文本，重试从头开始，旧片段不能混入新文本。

开发 StrictMode 额外执行 setup/cleanup 是帮助发现不对称清理，不是应关闭的“重复请求 bug”。卸载、切换 ID、替换 API 都要清理本轮操作。忽略取消错误并不等于可以吞掉业务错误。

所有输出按文本渲染。片段是教学单位，不是网络字节 chunk、字符或 SSE 事件：真实协议还有编码和消息边界问题，留到 AI 工程模块。前端点击停止也不能证明未来后端的有副作用任务已终止。


<a id="resources-frontend-reading-06-testing-tools-and-behavior"></a>

<a id="resources-frontend-reading-06-testing-tools-and-behavior-测试工具分别做什么检查行为不把参考全绿当作业完成"></a>

### 测试工具分别做什么：检查行为，不把参考全绿当作业完成

原创中文说明，配套 [W12 测试任务](01-frontend.md#labs-frontend-06-testing-readme)。这里用一条与 ResearchDesk 六类验收无关的可执行教学示例解释机制；自己的组件测试必须自己写。

<a id="resources-frontend-reading-06-testing-tools-and-behavior-四个不同层次"></a>

#### 四个不同层次

| 工具 | 本仓库的作用 | 边界 |
| --- | --- | --- |
| TypeScript | 静态类型约束 | 不检验点击效果，不自动验证外部 JSON |
| Vitest | 运行/组织测试、断言、Mock、时钟控制 | 不自动提供浏览器布局或用户行为质量 |
| React Testing Library / user-event | render、语义查询、模拟用户操作 | 需要运行器和 DOM 环境，不是端到端浏览器 |
| jsdom | 在 Node 中提供模拟 DOM | 不执行真实布局/绘制，不能证明滚动、响应式和性能 |

版本以项目锁文件为准。中文入口：[Vitest 快速起步](https://cn.vitest.dev/guide/)、[测试环境](https://cn.vitest.dev/guide/environment.html)；RTL 具体行为仍核对 [官方 Introduction](https://testing-library.com/docs/react-testing-library/intro/) 和 [查询说明](https://testing-library.com/docs/queries/about/)。jsdom 的 [未实现范围](https://github.com/jsdom/jsdom#unimplemented-parts-of-the-web-platform) 是人工浏览器检查不能省略的原因。

<a id="resources-frontend-reading-06-testing-tools-and-behavior-以用户看见的结果描述测试"></a>

#### 以用户看见的结果描述测试

本地 [CounterDemo 组件](../projects/researchdesk/frontend/src/examples/CounterDemo.tsx) 有“记录点击”按钮和可见计数；[完整教学测试](../projects/researchdesk/frontend/tests/reference/counter-demo.test.tsx) 包含导入和初始状态检查，其核心是：

```tsx
test('一次点击更新可见计数', async () => {
  const user = userEvent.setup();
  render(<CounterDemo />);
  await user.click(screen.getByRole('button', { name: '记录点击' }));
  expect(screen.getByRole('status')).toHaveTextContent('已点击 1 次');
});
```

在 `projects/researchdesk/frontend` 项目目录执行 `npm run test:reference -- tests/reference/counter-demo.test.tsx` 即可只运行这一条。它只教“准备 → 用户操作 → 可观察结果”，不参与 ResearchDesk 功能，也不代写学员六类 UI 测试。断言 setter 被调用、检查组件私有变量或保存一大段 DOM 快照，往往没有说明用户是否真正完成操作。

`getBy...` 要求现在已存在；`findBy...` 等待稍后出现；`queryBy...` 适合检查不存在。优先 role 与可访问名称/label，是让测试同时约束界面语义，不是只为减少选择器长度。`waitFor` 会重试，所以不要在里面反复点击；用它等待断言成立。

<a id="resources-frontend-reading-06-testing-tools-and-behavior-异步测试不是多等几秒"></a>

#### 异步测试不是多等几秒

固定 Promise 或可控计时比随机延迟更容易复现。A/B 竞态要安排 A 后完成，不只是测试“A 请求已经发送”。取消要驱动停止之后的时序，证明文本仍未增加，不只检查停止按钮可点击。

使用 fake timers 时还要推进用户事件内部等待；`userEvent.setup` 的 `advanceTimers` 选项与所装 Vitest 时钟 API 按 [user-event 官方说明](https://testing-library.com/docs/user-event/options/#advancetimers) 核对。时钟推进引起 React 更新时按测试工具要求使用 `act`。每个测试结束清理 render、恢复时钟与 Mock；不要靠屏蔽控制台隐藏更新警告。

先有 bug 的失败记录，再修复为绿，才形成有意义的回归证据。修改测试让它不再检查失败现象，或只运行参考示例，不能证明自己的 UI 已修复。

<a id="resources-frontend-reading-06-testing-tools-and-behavior-已提供与需要自己完成"></a>

#### 已提供与需要自己完成

基础设施测试证明 Mock 在规定条件下如何工作；参考组件测试证明独立机制页。学员纯函数契约验证三项核心函数。还需要自己针对学员 UI 写搜索、空状态、笔记、重试、摘要完成、停止六类行为，并做真实浏览器键盘/焦点/布局检查。这些不是同一个验收对象。

测试通过是已覆盖断言成立，不是“产品不存在任何 bug”。写明覆盖范围和未测项，比只报告测试总数更有用。


<a id="resources-frontend-reading-07-performance-and-handoff"></a>

<a id="resources-frontend-reading-07-performance-and-handoff-性能与交接把猜测变成可核验的记录"></a>

### 性能与交接：把猜测变成可核验的记录

原创中文说明，配套 [性能与交接任务](01-frontend.md#labs-frontend-07-performance-and-handoff-readme)。本页不提供编造的性能数字、截图或演示视频。

<a id="resources-frontend-reading-07-performance-and-handoff-先确定自己在测什么"></a>

#### 先确定自己在测什么

列表筛选慢，可能是过滤计算、React 渲染、大量 DOM 布局，甚至浏览器扩展干扰。React Profiler 主要观察包裹子树的渲染/提交，不等于完整输入延迟，也不等于网络与绘制耗时。字段和限制核对 [React 中文 Profiler](https://zh-hans.react.dev/reference/react/Profiler)。

开发 StrictMode 额外检查会影响观察，开发 Profiler 样本不能直接写成生产效果。普通生产构建可能关闭 profiling 回调；构建预览适合用真实浏览器 Performance 观察。不要将开发模式基线与生产预览优化后数字比较。

测量本身也可能干扰结果：每次 Profiler 回调都 `setState` 更新“耗时面板”，会额外触发 render。参考实验用 ref 暂存，用户主动取样；它仍是机制观察，不是零开销测量或学员作品的基线。

<a id="resources-frontend-reading-07-performance-and-handoff-最小可信实验"></a>

#### 最小可信实验

固定 500 条自造数据、同一浏览器与模式、同样的输入序列；先采集基线，建立一个具体假设，改一项，再同条件复测至少三次。记录原始样本与波动，不从偶然一次更快推导显著提升。

例子：假设输入笔记使与它无关的整个列表重复渲染。先用 Profiler/浏览器记录确认，再考虑状态归属或组件边界。即使提交次数减少，也要观察真实交互是否有收益；不能只追求计数好看。

`memo/useMemo` 不是默认正确答案。比较引用是否稳定、计算是否昂贵、缓存维护是否有成本；一个 500 条的简单过滤可能不值得增加复杂度。无明显瓶颈时，提交“保留简单实现”和证据就是有效结论。不要求虚拟列表、完整 Fiber 原理或跑分满分。

性能改动必须重跑正确性测试。过滤快了却让笔记错配、停止后文本继续追加，不能作为改进交付。

<a id="resources-frontend-reading-07-performance-and-handoff-复现离线和发布分开"></a>

#### 复现、离线和发布分开

锁文件与实际版本说明可复现的依赖基础；首次安装需要网络。依赖已在本机之后，页面没有远程 CDN/API 才可能离线运行，但仍应实际断网复查，而不是根据“看起来都是本地”推断通过。

Vite dev 与 build preview 都是本地开发工具，不等于生产部署。[Vite 中文：静态部署](https://cn.vite.dev/guide/static-deploy.html) 可按需核对 preview 边界；本阶段不发布网站、不上传仓库，也不需要云账号。不要把仓库根目录用静态服务暴露出来，它可能含私人简历等与练习无关文件。

<a id="resources-frontend-reading-07-performance-and-handoff-可交接比堆功能更重要"></a>

#### 可交接比堆功能更重要

交接 README 至少回答：入口怎么启动和检查；哪些功能自己完成；数据与状态谁负责；Mock 怎样替换为真实 HTTP；有什么已知限制；哪个 bug 有回归；性能观察在哪；哪些浏览器/离线/新环境检查未执行。

演示的“停止”只说明浏览器 Mock 资源与界面行为。真实权限、任务持久化、HTTP/SSE、后端取消和模型质量后续学习，不能在简历或 README 中提前声称完成。

约三分钟演示可以按完整任务流录制，不用追求宣传片；未录视频就写未录，人工检查记录也要是真实执行。参考页、默认可运行壳子和自己的完成作品分别标记，才能让未来自己或面试官准确判断已掌握的能力。


## 练习与验收

- [静态界面验收清单](#labs-frontend-01-html-css-acceptance)
- [01｜语义 HTML、响应式 CSS 与键盘访问](#labs-frontend-01-html-css-readme)
- [任务｜先做可读、可访问的静态日志界面](#labs-frontend-01-html-css-task)
- [02｜原生 JavaScript 任务日志回放器](#labs-frontend-02-js-log-replayer-readme)
- [任务：把静态页面改成可靠的日志回放器](#labs-frontend-02-js-log-replayer-task)
- [类型实验验收](#labs-frontend-03-typescript-acceptance)
- [03｜TypeScript：让数据契约真正受检查](#labs-frontend-03-typescript-readme)
- [类型任务：先定义边界，再写实现](#labs-frontend-03-typescript-task)
- [状态阶段验收](#labs-frontend-04-react-state-acceptance)
- [04｜React 状态：实现自己的 ResearchDesk](#labs-frontend-04-react-state-readme)
- [状态任务：数据是谁的，身份是什么](#labs-frontend-04-react-state-task)
- [异步阶段验收](#labs-frontend-05-async-interaction-acceptance)
- [05｜异步交互：取消、迟到结果与模拟摘要](#labs-frontend-05-async-interaction-readme)
- [异步任务：旧操作没有更新新页面的权利](#labs-frontend-05-async-interaction-task)
- [测试阶段验收](#labs-frontend-06-testing-acceptance)
- [06｜测试：让行为可以重复检查](#labs-frontend-06-testing-readme)
- [测试任务：先写用户能观察到的结果](#labs-frontend-06-testing-task)
- [性能与前端交接验收](#labs-frontend-07-performance-and-handoff-acceptance)
- [07｜性能与交接：留下可复现的证据](#labs-frontend-07-performance-and-handoff-readme)
- [最后两周任务：先测量，再交接](#labs-frontend-07-performance-and-handoff-task)
- [原生 JavaScript 机制小实验](#labs-frontend-examples-readme)
- [前端本地练习入口](#labs-frontend-readme)

<a id="labs-frontend-01-html-css-acceptance"></a>

<a id="labs-frontend-01-html-css-acceptance-静态界面验收清单"></a>

### 静态界面验收清单

状态说明：下列项目是**待学员执行**的真实浏览器检查，不是仓库已自动通过的测试报告。

记录浏览器与版本、检查日期、使用 `starter` 还是 `solution`，每项保留结果和必要的截图。

<a id="labs-frontend-01-html-css-acceptance-结构与静态边界"></a>

#### 结构与静态边界

- [ ] 页面只有一个主标题，区域标题层级合理，日志列表与详情区域可识别。
- [ ] 搜索和等级选择有可见、可关联的标签；点击标签能定位控件。
- [ ] 页面明确写出“静态示意”，不声称搜索、详情切换或回放已实现。
- [ ] 点击搜索只发生原生表单提交；页面日志仍是相同的固定样例。
- [ ] 等级选择只改变自身值，详情仍是固定样例；控件旁有说明。
- [ ] Network 中没有字体、图片、CDN、模型 API 或其他外部请求。

<a id="labs-frontend-01-html-css-acceptance-响应式与内容"></a>

#### 响应式与内容

- [ ] 在约 360px 宽度下没有意外的页面横向滚动，搜索表单、列表和详情均可阅读。
- [ ] 在约 1280px 宽度下，布局利用可用空间，而不是把正文拉成难读的超长行。
- [ ] 浏览器缩放到 200% 后，内容仍可访问，文字不被裁掉。
- [ ] 人工换成较长的日志 ID 和消息后仍能换行，不依赖固定内容长度。
- [ ] info/warn/error 除颜色外还有文本说明。

<a id="labs-frontend-01-html-css-acceptance-键盘"></a>

#### 键盘

- [ ] 从页面顶部用 Tab 和 Shift+Tab 依次访问跳转链接、输入、选择框、按钮，焦点可见。
- [ ] 用 Enter 激活跳转链接和搜索按钮，行为与页面说明一致。
- [ ] 用系统或浏览器支持的键盘操作改变原生选择框，焦点不丢失。
- [ ] 没有点击才可操作的 `div`、正数 `tabindex` 或不必要的键盘拦截。
- [ ] 日志按钮可聚焦，但清楚标注未接详情逻辑；不把静态按钮无动作记录成实现了功能。

<a id="labs-frontend-01-html-css-acceptance-理解与交付"></a>

#### 理解与交付

- [ ] 用开发者工具解释一处 margin/padding/border 的差别，以及一处样式层叠结果。
- [ ] 不看 `solution`，从空 CSS 重建一个宽屏两列／窄屏单列布局。
- [ ] 保存两种视口截图、一处问题复盘，以及 ResearchDesk 低保真草图。

不用测试通过率替代这些检查。`solution` 的存在也不表示学员版已完成。


<a id="labs-frontend-01-html-css-readme"></a>

<a id="labs-frontend-01-html-css-readme-01语义-html响应式-css-与键盘访问"></a>

### 01｜语义 HTML、响应式 CSS 与键盘访问

对应前端章节 **W3–4，12–16 小时**。这是任务日志回放器的静态界面练习，不接模型、不读取 JSON，也不包含 JavaScript 搜索或回放逻辑。

- [任务说明](01-frontend.md#labs-frontend-01-html-css-task)：按小步骤完成自己的界面。
- [验收清单](01-frontend.md#labs-frontend-01-html-css-acceptance)：用真实浏览器检查，不把“页面能打开”当作完成。
- `starter/`：学员起点；CSS 中保留布局、视觉层级和焦点样式 TODO。
- `solution/`：静态参考实现；完成练习后再对照，不是 W5–6 交互项目的答案。
- [机制小实验](01-frontend.md#labs-frontend-examples-readme)：进入 W5–6 后使用。

<a id="labs-frontend-01-html-css-readme-启动"></a>

#### 启动

在仓库根目录，分别选择其中一个目录启动。下面的服务绑定本机，服务目录不包含私人简历或其他项目。

```bash
conda run --no-capture-output -n fullstack-ai-tools \
  python -m http.server 8000 --bind 127.0.0.1 \
  --directory labs/frontend/01-html-css/starter
```

打开 `http://127.0.0.1:8000/`。停止当前服务后，查看参考实现：

```bash
conda run --no-capture-output -n fullstack-ai-tools \
  python -m http.server 8000 --bind 127.0.0.1 \
  --directory labs/frontend/01-html-css/solution
```

Conda 工具环境的创建方法见 [环境说明](01-frontend.md#environments-frontend-tools-readme)。如果该环境尚未创建，先按环境说明完成准备，不修改 base 环境。

<a id="labs-frontend-01-html-css-readme-静态页面的明确边界"></a>

#### 静态页面的明确边界

搜索按钮只演示浏览器原生表单提交：提交会重新打开本页并在 URL 中附上字段，**不会筛选日志**。等级选项只改变控件自身的值；列表按钮不会切换详情。页面已在控件旁说明这些限制。日志和详情为人工编写的固定样例，无任务正在后台运行。

页面不加载脚本、外部字体、图片或 CDN。参考 CSS 使用原生 Grid、媒体查询和焦点样式；真实浏览器中的布局、缩放和键盘验收由你执行，不能通过静态源码检查证明。

<a id="labs-frontend-01-html-css-readme-学习记录"></a>

#### 学习记录

在自己的笔记中保存：360px/1280px 截图、一处盒模型或层叠问题、键盘检查结果，以及一个自己不看参考代码重新实现的布局。不要把真实公司日志或私人研究资料加入样例。


<a id="labs-frontend-01-html-css-task"></a>

<a id="labs-frontend-01-html-css-task-任务先做可读可访问的静态日志界面"></a>

### 任务｜先做可读、可访问的静态日志界面

<a id="labs-frontend-01-html-css-task-输入与范围"></a>

#### 输入与范围

从 `starter/index.html` 和 `starter/styles.css` 开始。样例含三条固定日志，字段与下一练习约定一致：`id`、ISO 时间字符串 `timestamp`、`info/warn/error` 等级和纯文本 `message`。本周不引入 React、TypeScript、Tailwind、组件库或 JavaScript。

目标是能解释每个元素和 CSS 规则的作用，不是尽快复制参考页面。

<a id="labs-frontend-01-html-css-task-步骤-1检查语义约-23-小时"></a>

#### 步骤 1：检查语义（约 2–3 小时）

1. 读页面骨架，确认 `header/main/section/aside/footer` 的角色和标题层级。
2. 确认每个输入都通过 `label` 的 `for` 与控件 `id` 关联。
3. 对照按钮、链接和纯文本的用途：提交使用原生按钮，页内跳转使用链接，不给 `div` 添加点击行为。
4. 用自己的话说明为什么静态阶段没有搜索、详情切换或回放功能；保留页面上的边界说明。

<a id="labs-frontend-01-html-css-task-步骤-2补齐-css约-57-小时"></a>

#### 步骤 2：补齐 CSS（约 5–7 小时）

按 `styles.css` 中的 TODO 逐项实现：

- 统一间距、边框和视觉层级；不要仅靠颜色区分日志等级。
- 宽屏列表和详情采用两列，窄屏依次堆叠；可选 Grid 或 Flex，但应解释自己的选择。
- 搜索表单在窄屏不溢出，长 ID 和长消息能够换行。
- 定义可见的 `:focus-visible`；不要直接删除浏览器默认 outline。
- 为鼠标和键盘用户提供一致的控件识别方式。

先画结构草图，独立完成之后再看 `solution/`。参考实现不是唯一正确答案，不要求像素级复刻。

<a id="labs-frontend-01-html-css-task-步骤-3浏览器验证和复盘约-34-小时"></a>

#### 步骤 3：浏览器验证和复盘（约 3–4 小时）

用 [验收清单](01-frontend.md#labs-frontend-01-html-css-acceptance) 在真实浏览器检查。至少制造并解决一次问题，例如父容器固定宽度导致窄屏溢出、选择器覆盖导致焦点不可见，记录复现步骤和修复依据。

最后画 ResearchDesk 的“资料列表／详情／笔记”低保真草图，不增加另一个完整页面项目。

<a id="labs-frontend-01-html-css-task-不做的事情"></a>

#### 不做的事情

- 不用 `innerHTML` 或内联事件提前实现交互。
- 不把搜索表单提交后的 URL 变化误认为筛选成功。
- 不添加 API、账号、真实模型或数据库。
- 不将自动化 DOM 检查等同于响应式或无障碍验收。

W5–6 的原生 JS 练习会重新使用这些界面概念并实现真正的交互；本练习只验收静态结构与样式。


<a id="labs-frontend-02-js-log-replayer-readme"></a>

<a id="labs-frontend-02-js-log-replayer-readme-02原生-javascript-任务日志回放器"></a>

### 02｜原生 JavaScript 任务日志回放器

这是 W3–6 的独立练习：只使用 HTML、CSS、浏览器 ES 模块和自造数据，不接模型、后端、数据库或外部 CDN。代码与夹具为本学习仓库原创；不含真实研究、公司日志或个人资料。

- [任务、契约和验收](01-frontend.md#labs-frontend-02-js-log-replayer-task)：先读它，再实现。
- [学员入口](../labs/frontend/02-js-log-replayer/starter/index.html)：有明确 TODO，初始不是成品。
- [参考入口](../labs/frontend/02-js-log-replayer/solution/index.html)：完成后对照，**通过参考测试不表示你已完成练习**。
- `fixtures-source/`：夹具源；两个入口的 `fixtures/` 是逐字一致的副本。
- `tests/`：独立、无第三方依赖的 Node 内置契约测试。

<a id="labs-frontend-02-js-log-replayer-readme-运行"></a>

#### 运行

在仓库根目录先按环境说明完成 Node 24 与 Conda 工具环境，再执行：

```bash
bash scripts/serve-frontend-lab.sh js-starter
```

参考页面另选 `js-reference`，浏览器访问 `http://localhost:8000`。服务只绑定回环地址并限制在当前入口，不要从仓库根目录启动静态服务器，也不要双击 `file://`。

自动化测试不需要 Python 或启动浏览器，在本目录执行：

```bash
npm --prefix tests ci
npm --prefix tests run test:reference
npm --prefix tests run test:run
```

初始 `test:reference` 应通过；`test:run` 应报告学员 TODO，不能靠 skip、删除断言或导入 solution 变绿。测试运行器建议 Node `>=24 <25`；真实布局、焦点、网络请求仍需人工浏览器检查。

<a id="labs-frontend-02-js-log-replayer-readme-学习边界"></a>

#### 学习边界

UI 不把日志当 HTML 渲染。搜索、筛选和回放是两个不同维度：先按原始夹具顺序产生已回放的日志，再筛选其可见结果，不能因过滤改变回放游标。这里使用每项固定 600ms 的教学时钟，不按日志 timestamp 的真实时间间隔同步。

参考实现分为 `data.mjs`（数据与请求竞态）、`replay.mjs`（可注入时钟）、`app.mjs`（DOM 和事件）。学员应自己实现同样的接口，再写自己的 DOM 更新。不要让 starter 导入 solution。


<a id="labs-frontend-02-js-log-replayer-task"></a>

<a id="labs-frontend-02-js-log-replayer-task-任务把静态页面改成可靠的日志回放器"></a>

### 任务：把静态页面改成可靠的日志回放器

建议 W3–4 完成页面、响应式和键盘检查；W5–6 完成数据与交互。已有 Node/Python 环境以仓库环境说明为准。

<a id="labs-frontend-02-js-log-replayer-task-数据与纯函数契约"></a>

#### 数据与纯函数契约

数据顶层为数组。每项为 `{id,timestamp,level,message}`：id 为唯一非空字符串；timestamp 为合法日历日期的完整 UTC 格式 `YYYY-MM-DDTHH:mm:ssZ`（可选三位毫秒，如 `.123Z`），本练习不接受省略秒、时区偏移或被归一化的2月30日；level 为 `info/warn/error`；message 为字符串。源顺序就是回放顺序，不按时间重排。夹具全为人工编造。

`validateEntries(value)` 校验并返回只含上述字段的新对象数组。非法顶层、缺失/错误字段、重复 id 必须抛出可理解的错误，不能静默忽略；不修改输入。

`filterEntries(entries,{query='',level='all'}={})` 返回新数组；query 去首尾空格后按大小写无关的 message 子串匹配，level 精确匹配；二者是 AND 关系；不修改输入。未知 level 应抛错。

`createLatestLoader({fetchImpl=fetch,onState})` 返回 `load(url)` 与 `cancel()`：每次新加载中止之前的请求，并以请求序号防止**不合作的旧请求**覆盖新结果。onState 接收 `{status,entries,message}`；status 为 loading/ready/error。load 返回 `{applied,...}`，错误转为 error 状态，不产生未处理 rejection；过期请求返回 applied=false，不播报错误。HTTP 非 2xx、解析失败、契约失败都要显示；cancel 后不再更新。

<a id="labs-frontend-02-js-log-replayer-task-回放控制接口与按钮语义"></a>

#### 回放控制接口与按钮语义

`createReplayController({entries,intervalMs=600,scheduler,onChange})` 的 scheduler 提供 `setTimeout(fn,ms)`、`clearTimeout(id)`，默认使用浏览器计时器。返回 `start/pause/reset/replaceEntries/dispose/getState`。状态快照为 `{status,cursor,visibleEntries}`；状态是 idle/playing/paused/completed/disposed。

| 操作 | 固定语义 |
| --- | --- |
| 加载成功 | 浏览模式显示全部日志；旧回放停止，选中首项 |
| 开始/继续 | 初次进入回放模式，从第 1 项开始；暂停后从 cursor 继续；每 600ms 追加 1 项 |
| 重复开始/继续 | playing 时不创建第二个计时器；completed 时不自动从头播放 |
| 暂停 | 清理等待中的计时器，等待再久也不追加 |
| 重置 | 清理计时器、cursor=0、idle；UI 回到浏览全部日志；再次开始才重新播放 |
| 切换数据 | 停止旧回放与旧请求，只接受最新一次加载结果 |
| dispose | 清理资源并保持 disposed，后续开始等操作不生效 |

空数组开始后立即 completed，没有计时器。即使清除后的旧回调已经进入任务队列，也不能恢复回放。`getState()` 返回快照，调用者修改它不能破坏内部数组。

<a id="labs-frontend-02-js-log-replayer-task-夹具与演示"></a>

#### 夹具与演示

- normal.json：5 条正常日志，含看起来像 HTML 的纯文本；页面不能执行它。
- empty.json：合法空数组。
- unmatched.json：2 条英文日志；搜索 `资料` 应出现无匹配。
- malformed.json：故意损坏的 JSON，不能“修复”它来消除错误。
- 浏览器选择“读取失败（404）”：访问当前入口的 `fixtures/missing.json`。
- A/B 竞态：选择“正常数据 A（慢 1200ms）”后立刻选择“无匹配数据 B（快）”，最终只能出现 B。参考实现延迟是模拟的，不代表真的慢网络；单元测试另验证忽略 AbortSignal 的旧请求。

<a id="labs-frontend-02-js-log-replayer-task-实现顺序"></a>

#### 实现顺序

1. 在 starter 中完成语义 HTML、响应式布局和可见焦点，不先偷看参考答案。
2. 实现 validateEntries/filterEntries，通过相关契约测试。
3. 实现加载函数，区分 loading/empty/error/no-match。
4. 自己用 createElement/textContent 更新列表与详情，连接搜索、级别、选中操作。
5. 实现可注入计时器的回放控制，再连接四种按钮操作。
6. 检查重复开始、暂停/继续、切换数据、unload cleanup；对照参考实现解释差异。

<a id="labs-frontend-02-js-log-replayer-task-人工验收不能由-node-纯函数测试代替"></a>

#### 人工验收（不能由 Node 纯函数测试代替）

- [ ] 360px 与 1280px 无意外横向滚动；详情中的长日志可以换行。
- [ ] Tab/Shift+Tab/Enter 完成选择数据、搜索、过滤、选择日志和操作回放，焦点可见。
- [ ] 所有输入有标签，控件用原生按钮；当前选中日志不仅靠颜色表示。
- [ ] 正常、空、无匹配、404、损坏 JSON 分别有正确状态；错误后可以重新加载成功。
- [ ] 正常日志中的 `<img …>` 以文字显示，不创建 img 或触发事件。
- [ ] 连续开始 3 次仍只每 600ms 前进一步；暂停后等待至少 2 秒不变化；继续不跳项。
- [ ] 回放中改变筛选只改变显示，不改变游标；重置回到全部日志；切换数据不混入旧日志。
- [ ] A 慢/B 快结果不被旧 A 覆盖；Console 无未处理异常；刷新/离开页面清理资源。

记录一次失败→定位→修复，写 300–500 字解释同步代码、Promise 回调、定时器与 UI 更新关系。W6 封版，不加入 Agent、模型或完整测试框架。


<a id="labs-frontend-03-typescript-acceptance"></a>

<a id="labs-frontend-03-typescript-acceptance-类型实验验收"></a>

### 类型实验验收

[任务](01-frontend.md#labs-frontend-03-typescript-task) · [返回实验](01-frontend.md#labs-frontend-03-typescript-readme)

- [ ] `lab:types` 在自己的六个函数完成后通过；没有修改测试、跳过测试或导入 solution。
- [ ] 保持 `strict`、`noUncheckedIndexedAccess` 和 `unknown` 边界；未用 `any`、双重类型断言、`@ts-ignore` 消除诊断。
- [ ] 三个类型破坏实验记录了错误代码、检查命令和实际诊断，随后恢复可编译文件。静态检查成功不能单独证明函数完成。
- [ ] 非字符串、空字符串、空数组、查找失败及两个 `Result` 分支均按合同处理；不会修改原始对象和数组。
- [ ] 可以解释 `T | undefined`、判别联合与泛型保留额外字段；不会把类型声明称为运行时 JSON 校验。
- [ ] ResearchDesk 学员入口能启动；`typecheck`、`build` 和已有构建的 `preview` 各有真实结果记录。
- [ ] 记录 Node 与已安装 TypeScript 的实际版本，不以教程中的版本号替代。

将实际结果记录在自己的学习笔记或 [阶段模板](templates.md#labs-frontend-07-performance-and-handoff-handoff-template)中，不修改公共参考验证摘要。本清单由你逐项执行，只填写真正覆盖的范围。


<a id="labs-frontend-03-typescript-readme"></a>

<a id="labs-frontend-03-typescript-readme-03typescript让数据契约真正受检查"></a>

### 03｜TypeScript：让数据契约真正受检查

对应 W7，6–8 小时；与 ResearchDesk 工具链初识共用本周预算。先读 [任务](01-frontend.md#labs-frontend-03-typescript-task)，再做 [starter](../labs/frontend/03-typescript/starter/exercises.ts)，最后按 [验收](01-frontend.md#labs-frontend-03-typescript-acceptance) 检查。卡住时才对照 [独立参考](../labs/frontend/03-typescript/solution/exercises.ts)。

本实验没有第二份 package.json 或 node_modules，复用 [ResearchDesk 前端](../projects/researchdesk/frontend) 的 TypeScript 编译器。共享数据类型来自该项目的 `src/types.ts`，不复制另一套字段。

首次使用或干净复现时，先按 [项目 README](01-frontend.md#projects-researchdesk-frontend-readme) 选定 Node 并在项目目录执行 `npm ci`。依赖尚未安装就没有项目的 `tsc`；此时“命令不存在”不算类型约束检查失败。日常不必重复安装。

在仓库根目录加载已有 Node 环境，再执行：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
npm --prefix projects/researchdesk/frontend run lab:types
npm --prefix projects/researchdesk/frontend run lab:types:reference
```

`lab:types` 检查学员文件并运行学员契约；starter 的 TODO 可以通过静态检查，但运行时测试应失败。`lab:types:reference` 检查和测试参考文件，其通过不能代替自己的验收。测试使用 Node 24 的内置测试运行器和 TypeScript 类型擦除；真正的静态检查仍由 `tsc` 完成。

本地说明：[类型与 React 状态](01-frontend.md#resources-frontend-reading-04-typescript-and-react-state)。上游阅读按 [W7 原计划](01-frontend.md#docs-learning-01-frontend) 指定章节，不额外通读高级类型。

`tsconfig.negative.json` 是独立的负向证明配置，仅包含故意错例；它必须编译失败，不能放进正常 `typecheck`。可在仓库根目录用主项目编译器运行：

```bash
projects/researchdesk/frontend/node_modules/.bin/tsc -p labs/frontend/03-typescript/tsconfig.negative.json
```

先确认正常配置通过，再检查此命令确实报字段类型、联合分支和未处理 `undefined` 的诊断。只有非零退出码却是缺文件/缺依赖，不能算约束证明。负向夹具拒绝成功也不代表学员实现已经完成。


<a id="labs-frontend-03-typescript-task"></a>

<a id="labs-frontend-03-typescript-task-类型任务先定义边界再写实现"></a>

### 类型任务：先定义边界，再写实现

[返回实验](01-frontend.md#labs-frontend-03-typescript-readme) · [验收](01-frontend.md#labs-frontend-03-typescript-acceptance)

本周建议：阅读约 1.5h、六个函数约 2h、类型破坏实验与运行测试约 1h、ResearchDesk 启动/构建约 1–2h、记录约 0.5h。已有 Python/C++ 经验不等于理解 JavaScript 的运行时边界，重点是 `unknown`、联合收窄和泛型保留信息。

<a id="labs-frontend-03-typescript-task-输入与合同"></a>

#### 输入与合同

只修改 `starter/exercises.ts` 中 TODO；给定类型是练习合同，不要通过改成 `any`、删除参数或强制断言绕开。共享字段如下：

- `ResearchDocument`：`id/title/sourceUrl` 为字符串，`tags` 为字符串数组。
- `DocumentDetail`：在文档字段上增加字符串 `content`。
- `Note`：字符串 `id/documentId/text`。
- 本实验自行定义 `Result<T>`：`{ ok: true; value: T } | { ok: false; error: string }`。

| 函数 | 必须实现的行为 |
| --- | --- |
| `normalizeTitle(value: unknown): string` | 仅接受字符串；非字符串抛 `TypeError`。去掉首尾空白，空字符串返回 `未命名文档`。 |
| `describeResult(result: Result<ResearchDocument>): string` | 成功分支返回 `标题（ID）`；失败分支返回 `错误：错误信息`。先依据 `ok` 收窄，再读该分支字段。 |
| `firstOrUndefined<T>(items: readonly T[]): T \| undefined` | 返回首项或 `undefined`，不改变输入。不要把空数组情况藏成 `T`。 |
| `findById<T extends { id: string }>(items: readonly T[], id: string): T \| undefined` | 返回首个 ID 匹配项；未找到为 `undefined`。返回值保留调用方元素的额外字段。 |
| `toDetail(document, content: unknown): DocumentDetail` | 非字符串内容抛 `TypeError`；返回新对象，保留文档字段和原始文本内容。复制标签数组，不让返回值与输入共用可变标签数组。 |
| `createNote(id, documentId, text: unknown): Note` | 非字符串或去掉首尾空白后为空时抛 `TypeError`；否则返回给定 ID、文档 ID 和清理后的文本。不额外生成随机 ID。 |

不要调用网络、DOM 或 React，不安装库。运行契约覆盖正常/空/错误边界，但不能代替解释为什么类型安全。

<a id="labs-frontend-03-typescript-task-三个独立类型实验"></a>

#### 三个独立类型实验

先预测检查结果，再在 `starter/type-contracts.ts` 中临时加入一条错误调用，运行类型检查，记录具体诊断后撤销这条实验代码。一次只破坏一种约束，不提交错误版本。

1. 给文档的 `tags` 传字符串而不是数组；观察字段类型为何拒绝它。
2. 给失败 `Result` 放 `value`，或直接在未收窄的联合上读 `value`；说明不是所有分支都有该字段。
3. 用含 `score` 的元素调用 `findById`；验证返回项仍能访问 `score`，同时查找失败必须处理 `undefined`。

练习不使用 `@ts-expect-error` 充当“已经完成”的证据；也不用 `as ResearchDocument` 把未经验证的 JSON 伪装成可信数据。类型错误实验是自己的观察记录，运行契约才检查函数实际行为。

<a id="labs-frontend-03-typescript-task-衔接主项目"></a>

#### 衔接主项目

进入 `projects/researchdesk/frontend`，分别运行 `npm run dev`、`npm run typecheck`、`npm run build`，构建后运行 `npm run preview`。主入口为学员壳子，`reference.html` 为独立机制页。能启动壳子不表示列表、笔记等功能已经完成。

写 150–250 字回答：`unknown` 比 `any` 多要求什么？泛型为何不同于把返回值固定成 `{ id: string }`？Vite 转译成功为何不能代替 `tsc`？


<a id="labs-frontend-04-react-state-acceptance"></a>

<a id="labs-frontend-04-react-state-acceptance-状态阶段验收"></a>

### 状态阶段验收

[任务](01-frontend.md#labs-frontend-04-react-state-task) · [返回实验](01-frontend.md#labs-frontend-04-react-state-readme)

- [ ] 自己完成三项 `src/learner/exercises.ts` TODO，并在学员入口实际调用；不是复制参考组件覆盖入口。
- [ ] 标题搜索、标签交集、空结果可见；输入值与派生列表一致，未维护冗余的 filtered state。
- [ ] 详情、收藏与笔记按稳定 ID 关联；筛选/排序/切换不把 A 的笔记送到 B。
- [ ] 对象/数组不可变更新；原始夹具、旧数组、未修改项保持正确，更新函数不会原地 `push`/`splice`。
- [ ] 草稿、已保存笔记、选中 ID 的归属与切换规则有说明；内存刷新丢失行为如实标注。
- [ ] 能解释 props/state/派生值/状态提升/状态快照，记录一处连续更新或旧闭包值错误及修复。
- [ ] 表单有标签、按钮有明确名称、稳定 key 无警告；实际浏览器键盘可完成搜索与保存。
- [ ] 自己入口的类型检查与构建通过；参考页通过不充当学员功能通过。

检查时至少依次执行：打开 A → 输入并保存 A 笔记 → 打开 B 保存不同笔记 → 筛选改变列表 → 返回 A → 确认笔记与收藏归属。记录预期和实际，不预填成功。


<a id="labs-frontend-04-react-state-readme"></a>

<a id="labs-frontend-04-react-state-readme-04react-状态实现自己的-researchdesk"></a>

### 04｜React 状态：实现自己的 ResearchDesk

对应 W8–9，12–16 小时。这里不新建脚手架；所有代码都在 [同一前端项目](../projects/researchdesk/frontend) 完成。

入口：[任务](01-frontend.md#labs-frontend-04-react-state-task) · [验收](01-frontend.md#labs-frontend-04-react-state-acceptance) · [中文机制说明](01-frontend.md#resources-frontend-reading-04-typescript-and-react-state)

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
npm --prefix projects/researchdesk/frontend run dev
```

浏览器打开 `http://localhost:5173/` 做学员作业；`http://localhost:5173/reference.html` 的“状态机制”是独立示例。示例可以观察和拆解，但不要将 `StateLab` 整体导入学员入口来代替实现。

核心数据练习位于 `src/learner/exercises.ts`：筛选、不可变笔记更新和收藏切换；组件从 `src/learner/App.tsx` 扩展。`src/examples/StateLab.tsx` 是参考机制，不是完整 ResearchDesk 成品。


<a id="labs-frontend-04-react-state-task"></a>

<a id="labs-frontend-04-react-state-task-状态任务数据是谁的身份是什么"></a>

### 状态任务：数据是谁的，身份是什么

[返回实验](01-frontend.md#labs-frontend-04-react-state-readme) · [验收](01-frontend.md#labs-frontend-04-react-state-acceptance)

预算包含阅读与练习：W8 阅读 1.5h、拆组件/筛选 3–4h、验证记录 1.5–2.5h；W9 阅读 1.5h、详情/笔记/收藏 3–4h、验证记录 1.5–2.5h。不要同时引入路由、全局状态库或 UI 组件库。

<a id="labs-frontend-04-react-state-task-指定阅读与机制观察"></a>

#### 指定阅读与机制观察

React 官方中文 [描述 UI](https://zh-hans.react.dev/learn/describing-the-ui) 选 JSX、props、条件渲染、列表 key、组件纯粹；[添加交互](https://zh-hans.react.dev/learn/adding-interactivity) 选 state、状态快照、更新队列、对象/数组更新；[状态管理](https://zh-hans.react.dev/learn/managing-state) 选状态结构、状态共享、保留与重置。每类挑一个官方练习，不通刷全部章节。

打开参考页“状态机制”：选资料、收藏、编辑笔记，再筛选隐藏当前资料。预测详情应该按 ID 保持，还是按列表位置跳到另一篇？记录示例选择的策略。回到自己的项目，可以采用清空选择策略，但必须明确、可测试，不能无意错配笔记。

<a id="labs-frontend-04-react-state-task-w8列表与派生值"></a>

#### W8：列表与派生值

1. 画组件树及状态归属：列表、筛选控件、详情、笔记编辑器。共享的源状态放在最近的共同父组件，不把每个字段都塞进全局对象。
2. 先用 `src/mocks/fixtures.ts` 的自造数据。实现 `filterDocuments`：标题匹配去空白且忽略大小写的查询；`tag` 未设置、为空字符串 `''` 或为 `all` 都表示全部，不限制标签，其他标签精确匹配。两条件取交集，不修改原数组。
3. 连接带标签的输入、标签选择、列表和无匹配提示。筛选结果从源数据与条件计算，不额外存一份会失步的 state。
4. 使用 `document.id` 作为 key 与选择身份；详情通过 `selectedId` 查找，不保存列表下标。

<a id="labs-frontend-04-react-state-task-w9编辑与不可变更新"></a>

#### W9：编辑与不可变更新

1. 实现 `updateNote`：按 `note.id` 替换已有项，否则追加；返回新数组，不改原项、不丢其他笔记。
2. 实现 `toggleBookmark`：已有 ID 时移除，否则追加，保持无重复；返回新数组。
3. 自己连接笔记表单和收藏按钮。定义草稿切换策略：按文档 ID 保留草稿，或切换前提示/重置。不要把 A 的输入默默保存到 B。
4. 只用内存即可。可选 `localStorage` 要说明刷新和损坏数据行为；它不是账户隔离或数据库，本阶段不追加登录。
5. 做一次状态快照实验：同一次事件连续执行两次依赖旧值的更新，比较函数式更新。记录预测、实际结果与修复，代码可以只放个人实验笔记。

完成后运行 `npm --prefix projects/researchdesk/frontend run typecheck` 与 `build`。学员纯函数测试可以帮助检查核心逻辑，但完整行为与浏览器人工检查仍要执行。


<a id="labs-frontend-05-async-interaction-acceptance"></a>

<a id="labs-frontend-05-async-interaction-acceptance-异步阶段验收"></a>

### 异步阶段验收

[任务](01-frontend.md#labs-frontend-05-async-interaction-task) · [返回实验](01-frontend.md#labs-frontend-05-async-interaction-readme)

| 操作 | 预期可见行为 | 还需检查 |
| --- | --- | --- |
| 加载正常/空/固定失败 | 互相可区分；失败可提示并重试 | 正常条件恢复后能成功，不吞异常 |
| A 慢、B 快，先 A 后 B | 最终详情始终是 B | 等 A 完成后仍为 B；忽略 signal 的替身也成立 |
| 首片段前停止 | cancelled，不再出现旧片段 | 不误报业务错误；等待资源被清理 |
| 两片段间停止 | 保留已显示文本，不再追加 | 再开始可以完成，不接上旧流 |
| 摘要途中失败 | error，与 cancelled 不同 | 已显示文本处理策略明确，恢复可验证 |
| 生成中切换/卸载 | 旧流不更新新界面 | 无残留计时器、重复输出或未处理 Promise |
| 显示 HTML 式资料文本 | 内容作为文本出现 | 不执行脚本、不构造可信 HTML |

- [ ] 学员入口独立实现上述行为，不导入 `AsyncLab` 代做。
- [ ] 组件使用 `ResearchApi` 契约；Mock 延迟/故障可重复，未加入真实网络或付费 API。
- [ ] state 转移、controller 归属和迟到结果拒绝规则可解释。
- [ ] 保留开发模式重复挂载检查；自己的 cleanup 能对应自己的 setup。
- [ ] `typecheck`/`build` 通过，Console 无未处理异常；后续 W12 将关键故障写成自己的测试。
- [ ] 明确写“前端 Mock 取消已验证”，不写“后端任务停止已验证”或“已实现 SSE”。


<a id="labs-frontend-05-async-interaction-readme"></a>

<a id="labs-frontend-05-async-interaction-readme-05异步交互取消迟到结果与模拟摘要"></a>

### 05｜异步交互：取消、迟到结果与模拟摘要

对应 W10–11，12–16 小时。在 [ResearchDesk](../projects/researchdesk/frontend) 中继续实现；没有新的应用或 Mock 服务端。

入口：[任务](01-frontend.md#labs-frontend-05-async-interaction-task) · [验收](01-frontend.md#labs-frontend-05-async-interaction-acceptance) · [中文机制说明](01-frontend.md#resources-frontend-reading-05-effects-races-and-cancellation)

启动主项目后，学员入口为 `/`；独立 `/reference.html` 中的“异步与取消”演示正常、空、失败、A 慢 B 快和摘要失败。`src/examples/AsyncLab.tsx` 用来拆机制，不是学员页面的完成答案。

本阶段 Mock 不发 HTTP，不调用模型。真实 SSE、服务端任务取消和权限到后续模块实现；本阶段通过不证明后端已经停止。


<a id="labs-frontend-05-async-interaction-task"></a>

<a id="labs-frontend-05-async-interaction-task-异步任务旧操作没有更新新页面的权利"></a>

### 异步任务：旧操作没有更新新页面的权利

[返回实验](01-frontend.md#labs-frontend-05-async-interaction-readme) · [验收](01-frontend.md#labs-frontend-05-async-interaction-acceptance)

每周阅读约 1.5h、实现 3–4h、故障验证 1–2h、记录约 0.5h。先保证错误/取消正确，再增加摘要样式；不安装流式聊天框架。

<a id="labs-frontend-05-async-interaction-task-阅读与接口"></a>

#### 阅读与接口

读 React 中文 [使用 Effect 同步](https://zh-hans.react.dev/learn/synchronizing-with-effects) 的依赖、cleanup 和开发模式重挂载检查；[你可能不需要 Effect](https://zh-hans.react.dev/learn/you-might-not-need-an-effect) 的派生计算与事件处理。补读 MDN 中文 [AbortController](https://developer.mozilla.org/zh-CN/docs/Web/API/AbortController) 和现代 JavaScript 中文 [Fetch：中止](https://zh.javascript.info/fetch-abort)。本阶段不用完整 Streams API。

使用已有 `src/api/contract.ts`：

```ts
listDocuments(options?: { signal?: AbortSignal }): Promise<ResearchDocument[]>
getDocument(id: string, options?: { signal?: AbortSignal }): Promise<DocumentDetail>
streamSummary(id: string, options?: { signal?: AbortSignal }): AsyncIterable<string>
```

这是前端草案，不是后端已部署的接口。组件接受或使用这个契约，不直接散落调用夹具；后续换 HTTP 实现时无需重写全部组件。

<a id="labs-frontend-05-async-interaction-task-w10加载错误与竞态"></a>

#### W10：加载、错误与竞态

1. 将静态数据接入 `createMockApi`；显式区分加载、成功、空列表、错误与重试。列表空不等于网络失败。
2. 用固定选项复现故障：`listMode: 'empty'/'error'`、`listDelayMs`；详情延迟用 `detailDelayMs: { 'doc-a': 1200, 'doc-b': 50 }`。不要随机失败。
3. 为每次详情操作绑定自己的 `AbortController`。切换/卸载时清理对应操作，而不是拿全局旧引用误取消新操作。
4. 再用请求序号或同等“过期结果拒绝”机制防御不遵守取消的接口：测试替身故意忽略 signal，A 晚到也不能盖住 B。此替身只放自己的测试，不改共享 Mock。
5. 清楚写出重试策略。错误条件会持续失败，必须换回正常条件或注入一次失败后成功的可控替身；按钮不能神奇地让固定错误变成功。

<a id="labs-frontend-05-async-interaction-task-w11模拟摘要生命周期"></a>

#### W11：模拟摘要生命周期

1. `SummaryState` 已区分 `idle/loading/streaming/completed/cancelled/error`。画一张最小状态转移表，明确开始、片段、停止、正常结束、失败、切换文档如何处理。
2. 消费 `streamSummary`，展示逐段追加的文本；状态标注“模拟”，不把自造摘要当真实 AI。
3. 开始新摘要先清理旧操作；停止时保留已显示文本并进入 cancelled。首片段之前和片段之间停止都必须有效。
4. 选中文档改变、API 替换或组件卸载，旧流不能继续写入新界面。恢复/重试按明确规则重新开始，不悄悄接上旧流。
5. 使用 `{text}` 等文本渲染，不把资料/摘要放进 `dangerouslySetInnerHTML`。自造资料中的 HTML 式字符串只能显示成文字。

读取 `src/mocks/mockApi.ts` 的等待函数只为理解 signal 监听、计时器和清理。`abort()` 不会自动清理自己写的计时器/生成器；忽略旧结果也不等于停止资源消耗。开发 StrictMode 保留开启，以检查重复 setup/cleanup；不要靠关闭它隐藏问题。

记录一条执行序列：用户选 A → 启动 A → 用户选 B → 清理 A → B 完成 → A 迟到 → 拒绝旧结果。真实 HTTP 字节流/SSE 的消息边界本阶段不实现。


<a id="labs-frontend-06-testing-acceptance"></a>

<a id="labs-frontend-06-testing-acceptance-测试阶段验收"></a>

### 测试阶段验收

[任务](01-frontend.md#labs-frontend-06-testing-task) · [返回实验](01-frontend.md#labs-frontend-06-testing-readme)

- [ ] 自己编写的六类组件行为测试都针对学员组件，有真实交互和可观察结果断言，不是只有参考测试/纯函数测试。
- [ ] 搜索、空状态、笔记、失败重试、摘要完成、摘要停止均覆盖；另有一条迟到结果或实际旧 bug 回归。
- [ ] 测试按角色/标签操作；未用大段快照或内部 state 断言代替关键行为。
- [ ] 记录一处修复前失败、修复后通过；未跳过或弱化断言。
- [ ] `test:run` 重复运行至少两次稳定，无残留计时器、未处理 Promise 和测试更新警告。
- [ ] `check` 对自己的类型检查、学员测试、构建全部成功；`check:reference` 成功不能代替此项。
- [ ] 真实浏览器的键盘/焦点/标签/错误提示单独记结果；尚未执行则标待验收。
- [ ] 能说明 Vitest、Testing Library、jsdom 与真实浏览器分别能证明什么，未宣称已做完整 E2E。

建议证据保留：运行日期/版本、自己的测试文件清单、命令与退出码、一个 bug 的最小复现及红绿结果、人工复查范围。测试数量只是最低覆盖提示，不能独自证明质量。


<a id="labs-frontend-06-testing-readme"></a>

<a id="labs-frontend-06-testing-readme-06测试让行为可以重复检查"></a>

### 06｜测试：让行为可以重复检查

对应 W12，6–8 小时。测试仍在 [ResearchDesk 前端](../projects/researchdesk/frontend) 的 `tests/learner/` 编写，不创建第二套测试项目。

入口：[任务](01-frontend.md#labs-frontend-06-testing-task) · [验收](01-frontend.md#labs-frontend-06-testing-acceptance) · [工具区别与测试写法](01-frontend.md#resources-frontend-reading-06-testing-tools-and-behavior)

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
npm --prefix projects/researchdesk/frontend run test:run
npm --prefix projects/researchdesk/frontend run check
```

已有纯函数契约会检验未完成的核心 TODO，起始失败是预期。学员需要自己写六类组件行为测试；`test:reference` 只验证基础设施/机制示例，不能代替学员验收。不要改测试入口，让默认脚本悄悄只跑参考测试。

先读一条独立、可执行的教学示例：[CounterDemo 组件](../projects/researchdesk/frontend/src/examples/CounterDemo.tsx) 与 [它的行为测试](../projects/researchdesk/frontend/tests/reference/counter-demo.test.tsx)。在 `projects/researchdesk/frontend` 项目目录运行：

```bash
npm run test:reference -- tests/reference/counter-demo.test.tsx
```

该例子只教 render、角色查询、用户点击和断言，不参与 ResearchDesk 功能，也不代写学员六类 UI 测试。看懂后回到自己的 `tests/learner/` 完成场景。


<a id="labs-frontend-06-testing-task"></a>

<a id="labs-frontend-06-testing-task-测试任务先写用户能观察到的结果"></a>

### 测试任务：先写用户能观察到的结果

[返回实验](01-frontend.md#labs-frontend-06-testing-readme) · [验收](01-frontend.md#labs-frontend-06-testing-acceptance)

预算：工具阅读 1–1.5h，六类测试与一个回归 3–4h，稳定性/人工复查 1–1.5h，记录约 0.5h。复用已有版本、配置和 setup；不在学习时升级所有测试库。

<a id="labs-frontend-06-testing-task-阅读范围"></a>

#### 阅读范围

Vitest 中文 [快速起步](https://cn.vitest.dev/guide/) 和 [测试环境](https://cn.vitest.dev/guide/environment.html)；React Testing Library 官方 [Introduction](https://testing-library.com/docs/react-testing-library/intro/)、[About Queries](https://testing-library.com/docs/queries/about/)、[user-event Introduction](https://testing-library.com/docs/user-event/intro/)。英文只读查询、用户操作、等待等当前需要的部分；本地中文说明提供机制解释，不是声称上游已经全译。

先对照 [CounterDemo](../projects/researchdesk/frontend/src/examples/CounterDemo.tsx) 与 [单条测试](../projects/researchdesk/frontend/tests/reference/counter-demo.test.tsx)，在前端项目目录执行 `npm run test:reference -- tests/reference/counter-demo.test.tsx`，解释准备、操作、断言三步。这个计数器只教工具机制，不是下面六类作业的答案，其通过不计入学员六类组件验收。

<a id="labs-frontend-06-testing-task-自己写六类组件行为测试"></a>

#### 自己写六类组件行为测试

在 `tests/learner/` 增加自己的 `.test.tsx`，import 自己的组件/学员 App，而不是 reference 页。下面给场景，不预填最终断言答案；根据自己的可访问名称与边界选择正确查询。

| 场景 | 自己安排的操作 | 应检查的用户结果 |
| --- | --- | --- |
| 搜索命中 | 输入固定标题片段 | 应出现哪些资料、不应出现哪些资料；不仅检查输入框值 |
| 空状态 | 输入不存在的搜索词或注入空列表 | 明确无结果提示，不误报加载失败 |
| 笔记修改 | 打开资料、输入并保存、切换再返回 | 保存后的文本和文档归属正确，不仅检查 setter 被调用 |
| 失败后重试 | 注入可控失败，再恢复成功条件并重试 | 错误可见，之后成功且错误不继续残留 |
| 摘要完成 | 触发固定片段，驱动其结束 | 文本按顺序拼接，状态 completed，停止按钮状态正确 |
| 摘要停止 | 生成中点击停止，再驱动后续时序 | 保留既有文本，状态 cancelled，后续旧片段不追加 |

再补一个 A 慢 B 快的回归：用可手动 resolve 的 Promise 或可控时钟让 B 先完成、A 后完成；替身可故意忽略 signal，验证拒绝过期结果。若时间紧，沿用 W10 真实遇到的 bug，不另造多个大型组件。

<a id="labs-frontend-06-testing-task-计时与隔离"></a>

#### 计时与隔离

优先使用 `getByRole`/`getByLabelText` 查询；尚未出现的内容用 `findBy...`，不应存在用 `queryBy...`。`waitFor` 内以断言为主，不反复点击。

可选择短且可控的真实计时，或 fake timers/可手动 resolve 替身；不要靠几秒 `sleep` 赌稳定。fake timers 要与 `user-event` 的时钟推进选项及 React `act` 配合，按安装版本文档核对。测试结束清理渲染、恢复真实计时器与 Mock；不要屏蔽 act/未处理 Promise 警告。

至少留下一个真实旧 bug 的红/绿证据：先在 bug 仍存在时运行针对性测试，记录失败，再修复自己的实现并记录通过。不故意删除断言或 `skip` 失败项。

<a id="labs-frontend-06-testing-task-人工复查"></a>

#### 人工复查

真实浏览器中用键盘完成搜索、选中文档、输入笔记、停止摘要；检查焦点可见、输入标签、按钮名称和错误提示。状态播报要稀疏，不要每个摘要片段都让读屏重新朗读全文。jsdom 通过不表示响应式布局和全部无障碍通过；Playwright 不在本周安装范围。


<a id="labs-frontend-07-performance-and-handoff-acceptance"></a>

<a id="labs-frontend-07-performance-and-handoff-acceptance-性能与前端交接验收"></a>

### 性能与前端交接验收

[任务](01-frontend.md#labs-frontend-07-performance-and-handoff-task) · [返回实验](01-frontend.md#labs-frontend-07-performance-and-handoff-readme)

- [ ] 500 条固定自造数据、输入序列、浏览器/运行模式/环境条件有记录，非随机每次重生成不同内容。
- [ ] 存在自己实际执行的浏览器测量；Profiler 数据和浏览器整体性能没有混为一谈，没有填写不存在的基线。
- [ ] 有一项证据支持的优化与同条件复测，或明确“不值得优化”及证据；至少三次结果如实保留波动。
- [ ] 学员 `check` 全过；优化未破坏筛选、笔记归属、取消与竞态。
- [ ] 完整演示涵盖搜索→详情→笔记/收藏→模拟摘要→停止→重试完成→注入失败并恢复，另查空状态、移动布局、键盘及 A/B 竞态。
- [ ] 项目 README 说明准确启动/检查/构建/预览命令、组件与数据流、已知限制、一次 bug 复盘和证据位置。
- [ ] 新环境复现和断网运行分别按实际记录；未执行项保留待验收，不写成全绿。
- [ ] 视频/截图由自己实际制作，文件或链接真实；若未录制则明确未录制，不伪造交付。
- [ ] 明确本阶段没有真实模型、业务后端、数据库、登录/权限、SSE 或服务端取消，不把原型写成生产产品。

结尾写下一模块接口交接：保留 `ResearchApi` 的 Promise/AsyncIterable 边界，列出真实 HTTP 的认证、错误码、状态与任务接口待对齐项。不在前端周提前实现它们。


<a id="labs-frontend-07-performance-and-handoff-readme"></a>

<a id="labs-frontend-07-performance-and-handoff-readme-07性能与交接留下可复现的证据"></a>

### 07｜性能与交接：留下可复现的证据

对应 W13–14，12–16 小时，不新建应用。W13 做同条件测量，W14 完成自己的 ResearchDesk 前端演示和交接。

入口：[任务](01-frontend.md#labs-frontend-07-performance-and-handoff-task) · [验收](01-frontend.md#labs-frontend-07-performance-and-handoff-acceptance) · [性能记录模板](templates.md#labs-frontend-07-performance-and-handoff-performance-template) · [交接 README 模板](templates.md#labs-frontend-07-performance-and-handoff-handoff-template) · [演示清单](templates.md#labs-frontend-07-performance-and-handoff-demo-checklist)

本地阅读：[测量方法与交接边界](01-frontend.md#resources-frontend-reading-07-performance-and-handoff)。`/reference.html` 的“开发模式测量”使用固定 500 条自造资料，只演示 Profiler 采样，不代表学员页面已经优化。必须在真实浏览器记录自己的结果。

模板供你填写自己的浏览器基线、演示和限制，不预填成绩；参考示例的数据不能替代个人测量。


<a id="labs-frontend-07-performance-and-handoff-task"></a>

<a id="labs-frontend-07-performance-and-handoff-task-最后两周任务先测量再交接"></a>

### 最后两周任务：先测量，再交接

[返回实验](01-frontend.md#labs-frontend-07-performance-and-handoff-readme) · [验收](01-frontend.md#labs-frontend-07-performance-and-handoff-acceptance)

<a id="labs-frontend-07-performance-and-handoff-task-w13固定条件判断是否值得优化68h"></a>

#### W13：固定条件，判断是否值得优化（6–8h）

读 React 中文 [Profiler](https://zh-hans.react.dev/reference/react/Profiler) 的用法、回调字段与限制，配合 [本地解释](01-frontend.md#resources-frontend-reading-07-performance-and-handoff)。阅读约 1h、测量/定位 2–3h、单项修改与复测 2h、记录/复查 1–2h。

1. 在自己的列表组件注入 `src/mocks/fixtures.ts` 的 `generateDocuments(500)`，只做列表/筛选性能专项。输入序列固定为：清空搜索 → 输入 `异步` → 清空 → 输入 `自造样本 50` → 清空。记录每一步的匹配数和交互。
2. `generated-*` 不是现有三篇详情 Mock 的 ID，不要直接拿它们调用 `getDocument`。完整详情/笔记/摘要演示使用原来的三篇夹具；若自行扩展测试替身，需要补齐 ID 对应关系，不把“找不到详情”当性能瓶颈。
3. 开发模式可用 Profiler 观察相关子树的提交次数与渲染耗时；回调中写入 ref 或日志，不每次 `setState` 制造新的测量渲染。不要把 StrictMode 的开发检查当生产提交次数。
4. 用真实浏览器 Performance 录制自己的输入/滚动/选择；保留浏览器、模式、viewport、CPU 节流条件与数据规模。开发 Profiler 与生产预览分别记，不能横向混成“优化前后”。普通生产构建的 Profiler 回调可能不启用，不为本周追加自定义 profiling build。
5. 从证据中选一个问题，例如无关状态导致大列表反复渲染、昂贵的重复派生计算，或更新粒度过细。只做一个有因果依据的改动，再用同一数据、序列和模式重复至少三次，记录波动。
6. 找不到明显瓶颈可以提交“暂不优化”和证据，不强行加 `memo/useMemo`，不要求虚拟列表或 Lighthouse 满分。性能改动不能破坏状态正确性、取消与测试。

填写 [性能模板](templates.md#labs-frontend-07-performance-and-handoff-performance-template)，或把同样字段写入自己的 evidence 笔记。参考机制页的数字只能说明该机制页，不填写成自己的优化成果。

<a id="labs-frontend-07-performance-and-handoff-task-w14交接与演示68h"></a>

#### W14：交接与演示（6–8h）

不再新增课程。约 2h 复现命令/回归，2h 完整演示与浏览器检查，1–2h README 与 bug 复盘，1–2h 简短录像/补证据。

1. 依次执行 `typecheck`、`test:run`、`build`；确认学员 `check` 全过。`check:reference` 是不同对象，不能替代。
2. 启动构建 `preview`，按 [演示清单](templates.md#labs-frontend-07-performance-and-handoff-demo-checklist) 检查；构建预览不是生产部署，也不是有后端的 AI 产品。
3. 将 [交接模板](templates.md#labs-frontend-07-performance-and-handoff-handoff-template) 改写成自己项目的 README：实际命令、数据流、状态归属、Mock/未来 HTTP 边界、已知限制、一个 bug 复盘、测试和测量证据。
4. 检查页面不依赖远程字体、图片、CDN、真实模型 API。首次安装需要网络，与依赖就绪后的页面运行分开描述。只有真正断网复查后才写“页面离线运行已验证”。
5. 自己录约 3 分钟演示或保存人工检查步骤与截图；记录未录视频时不要填视频链接。作品发布、部署和上传仓库不在本任务授权内，不带简历、密钥或公司数据。

必须项完成后可用本周剩余 1–2h 读 Ant Design X 的一个 Sender/Bubble 机制，对比停止按钮、loading 和 props；不安装整套组件库，不接真实 API。若超预算，先删此选修。


<a id="labs-frontend-examples-readme"></a>

<a id="labs-frontend-examples-readme-原生-javascript-机制小实验"></a>

### 原生 JavaScript 机制小实验

这是 W5–6 的少量中文机制演示，不是“任务日志回放器”的成品代码。每个实验只回答一个问题；先预测结果，再运行，再不看源码重写一个变体。全部代码为本仓库独立编写，没有外部依赖、真实网络数据或模型调用。

<a id="labs-frontend-examples-readme-启动"></a>

#### 启动

在仓库根目录执行：

```bash
conda run --no-capture-output -n fullstack-ai-tools \
  python -m http.server 8000 --bind 127.0.0.1 \
  --directory labs/frontend/examples
```

打开 `http://127.0.0.1:8000/`。必须通过 HTTP 访问；页面使用原生 ES modules，不把双击 `file://` 作为运行方式。停止服务用 Ctrl+C。

<a id="labs-frontend-examples-readme-三个实验"></a>

#### 三个实验

| 实验 | 先预测什么 | 源码 |
| --- | --- | --- |
| DOM 事件传播 | 点击内层按钮时，捕获、目标处理器、冒泡的顺序；停止冒泡后哪些记录消失 | `dom-events.js` |
| 对象引用与浅拷贝 | 别名修改、浅拷贝顶层修改、嵌套对象修改分别影响谁 | `references.js` |
| Promise 与定时器 | 同步代码、Promise 回调、零延迟定时器的输出顺序 | `event-loop.js` |

入口 `main.js` 只负责装配实验，`output.js` 只负责以 `textContent` 输出观察结果；这些模块不应被直接导入作业来代替自己的实现。每个实验可单独清空或重置，事件循环实验重置时会清理定时器并忽略已经排队的旧 Promise 回调。

`setTimeout(..., 0)` 不代表立即执行，也不保证精确零毫秒。这里观察的是浏览器中一个最小案例，不是 Node 的全部事件循环机制。浏览器忙碌、后台页面等会影响实际等待时间。

事件记录中的 `eventPhase` 为 `1`（捕获）、`2`（目标）或 `3`（冒泡）。如果直接点击外层容器本身，两种注册方式的监听器都在目标阶段执行；“外层捕获／冒泡”标签描述的是监听器的注册方式，不意味着此时一定处于阶段 1／3。

<a id="labs-frontend-examples-readme-手工验收"></a>

#### 手工验收

这些项目尚需真实浏览器执行；语法检查不能代替它们。

- [ ] Network 与 Console 没有模块加载错误，没有外部请求。
- [ ] 正常点击内层按钮，依次看到外层捕获、按钮处理器、外层冒泡三条记录。
- [ ] 勾选“停止冒泡”后点击，只有前两条记录；捕获不会被已经发生之后的停止操作撤销。
- [ ] 用 Enter 或 Space 激活内层原生按钮，也能观察到 click 传播；不需要自写键盘监听器。
- [ ] 引用实验中，别名等于原对象；浅拷贝顶层不同，但嵌套对象仍相同；独立复制的嵌套对象不受修改影响。
- [ ] 事件循环实验输出 A、B、C、D；连续运行或立刻重置不会混入旧一轮输出。
- [ ] 在 360px 和宽屏都能阅读输出，按钮有可见键盘焦点。

<a id="labs-frontend-examples-readme-重做任务"></a>

#### 重做任务

1. 用新的元素和文本，从空文件写一个事件监听器与 DOM 更新，不复制 `dom-events.js`。
2. 将引用实验的嵌套对象换成数组，预测展开运算符复制的层级。
3. 在 Promise 回调里再安排一个 Promise，先写出输出顺序再验证；说明长同步循环为什么会阻塞后面的界面更新。

不要直接把机制实验扩成另一个完整项目。理解之后返回日志回放器，自己完成数据读取、筛选和回放。


<a id="labs-frontend-readme"></a>

<a id="labs-frontend-readme-前端本地练习入口p0p5"></a>

### 前端本地练习入口

[前端学习路线](#docs-learning-01-frontend) · [环境说明](#environments-frontend-tools-readme) · [本地中文资料](#resources-frontend-readme)

W3–14 使用原生页面/日志回放器、TypeScript 实验，以及 [ResearchDesk React 学员项目](#projects-researchdesk-frontend-readme)和独立机制示例。核心作业保留 TODO，先实现再验收；不需要阅读制作进度才能开始学习。

<a id="labs-frontend-readme-先运行再开始学习"></a>

#### 先运行，再开始学习

在仓库根目录执行：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/check-frontend-env.sh
bash scripts/serve-frontend-lab.sh smoke
```

浏览器打开 `http://localhost:8000`。点击烟测页的按钮验证 JSON；Ctrl+C 后换入口。同一端口一次运行一个服务，可在命令最后加 `8001` 等非特权端口。

| 入口别名 | 内容 | 怎样使用 |
| --- | --- | --- |
| `smoke` | 环境烟测 | 只验证HTTP、模块和同源JSON，不代表课程已完成 |
| `html-starter` | [静态界面学员骨架](01-frontend.md#labs-frontend-01-html-css-task) | W3–4补布局与可访问性；控件不含JS功能 |
| `html-reference` | 静态参考页面 | 完成练习后对照；这是静态页面，不执行搜索/回放 |
| `examples` | [机制实验](01-frontend.md#labs-frontend-examples-readme) | 先预测，再运行事件、引用与事件循环实验 |
| `js-starter` | [回放器学员骨架](01-frontend.md#labs-frontend-02-js-log-replayer-task) | W5–6实现核心函数；初始测试故意暴露TODO |
| `js-reference` | 回放器参考实现 | 展示正确搜索/筛选/详情/回放/暂停行为，不能代替完成作业 |
| `mdn-events` | [MDN小示例](../resources/frontend/upstream-examples/mdn-events/UPSTREAM.md) | 两个固定版本原例子，配中文导读，不下载整站 |

例如参考回放器：

```bash
bash scripts/serve-frontend-lab.sh js-reference
```

<a id="labs-frontend-readme-推荐学习顺序"></a>

#### 推荐学习顺序

1. 阅读[HTML/CSS与可访问性说明](01-frontend.md#resources-frontend-reading-01-html-css-and-accessibility)，完成静态任务与人工检查。
2. 用机制实验补 DOM/事件、引用与任务队列，再读[JavaScript机制说明](01-frontend.md#resources-frontend-reading-02-javascript-browser-mechanisms)。MDN两个小示例只需选择当前卡住的机制，不额外做完整课程。
3. 阅读[数据与回放设计提示](01-frontend.md#resources-frontend-reading-03-data-and-replay-design)，按回放器任务完成学员版本。
4. 分别运行学员与参考测试，记录一个失败案例；不要用参考测试全绿声称学员已通过。
5. 在真实浏览器人工检查360px/1280px、标签、Tab顺序、焦点、错误/空状态和暂停恢复。自动化测试不能证明真实布局。

<a id="labs-frontend-readme-w714typescript与react"></a>

#### W7–14：TypeScript与React

保持原学习顺序，不同时开第二套React项目：

| 本地练习 | 周次 | 主要交付 |
| --- | --- | --- |
| [03 TypeScript](01-frontend.md#labs-frontend-03-typescript-readme) | W7 | 6个函数TODO、独立参考、11项行为契约、真实负向类型夹具 |
| [04 React状态](01-frontend.md#labs-frontend-04-react-state-readme) | W8–9 | 筛选/详情/笔记/收藏任务，默认学员入口自己连接 |
| [05 异步交互](01-frontend.md#labs-frontend-05-async-interaction-readme) | W10–11 | 可替换Mock、取消/竞态/空/错误/重试/模拟摘要 |
| [06 组件测试](01-frontend.md#labs-frontend-06-testing-readme) | W12 | 学员至少六类UI验收；参考测试只验学习包 |
| [07 性能与交接](01-frontend.md#labs-frontend-07-performance-and-handoff-readme) | W13–14 | 固定500数据、实测模板、演示清单与阶段交接模板 |

先加载Node24，在仓库根目录运行：

```bash
npm --prefix projects/researchdesk/frontend ci
npm --prefix projects/researchdesk/frontend run dev
```

`http://localhost:5173` 是学员壳子；`http://localhost:5173/reference.html` 是独立机制工作台（状态／异步／性能）。学员 `check` 初始因 TODO 失败；`check:reference` 单独验证参考，不替学员通关。详细命令、构建预览与边界见 [项目运行说明](#projects-researchdesk-frontend-readme)。

源码、中文资料和夹具在本地；首次环境安装需要网络。页面不需要模型API/数据库/远程CDN，但“完整离线已验证”必须有实际断网证据，不能只根据代码推断。


## 项目实现与联调

- [ResearchDesk 前端学习项目（W7–14）](#projects-researchdesk-frontend-readme)

<a id="projects-researchdesk-frontend-readme"></a>

<a id="projects-researchdesk-frontend-readme-researchdesk-前端学习项目w714"></a>

### ResearchDesk 前端学习项目（W7–14）

[本地学习入口](#labs-frontend-readme) · [前端路线](#docs-learning-01-frontend) · [参考验证范围](verification.md)

前端共用一套 React + TypeScript + Vite 工具链。下面两个是 01 的离线入口；02/03 的四个 HTTP 入口见文末；04 的 AI 入口见 [AI 章节](04-ai-engineering.md)。各学习模式明确分离，不按页面文件名自动切换后端：

| 入口 | 内容 | 验收边界 |
| --- | --- | --- |
| `/` | `src/learner/` 学员骨架 | 核心函数与组件待完成；能启动不代表通过课程 |
| `/reference.html` | `src/examples/` 机制工作台 | 状态、异步、性能三个独立示例，不是完整产品答案 |

01 离线入口没有后端、数据库、身份认证、真实 AI、SSE 或公开部署。资料是人工编造的中文文本，来源 URL 使用 `example.invalid`，不发出资料/模型网络请求；笔记、收藏与状态只保存在内存，刷新丢失。02/03 的 HTTP 入口有真实 PG，会话与数据可以持久化，不混淆这两种模式。

<a id="projects-researchdesk-frontend-readme-运行"></a>

#### 运行

在仓库根目录选 Node 后进入项目，首次/干净复现执行 `npm ci`，日常不重复安装：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
cd projects/researchdesk/frontend
npm ci
npm run dev
```

访问 `http://localhost:5173` 或 `http://localhost:5173/reference.html`。Ctrl+C 停止。Vite 只绑定回环地址、固定端口；端口被占用就退出，不自动换端口或杀其他进程。从 Windows 浏览器访问 WSL 服务时先确认 localhost 转发可用；转发失败应排查 WSL，不擅自改成公网监听。

不需要激活 Conda：Conda Python 只服务前面的静态练习。包版本与运行器记录见 [环境记录](verification.md)，直接依赖固定版本、间接依赖由 `package-lock.json` 锁定。不运行 `npx ...@latest`，也不要盲目 `npm audit fix --force`。

<a id="projects-researchdesk-frontend-readme-检查不要混淆学员和参考"></a>

#### 检查：不要混淆学员和参考

```bash
npm run typecheck
npm run lab:types:reference
npm run check:reference
npm run lab:types
npm run check
```

- `typecheck`：严格检查应用、配置与测试。函数只有合法签名但内部抛 TODO，也能通过；它不证明功能完成。
- `lab:types[:reference]`：独立 TS 实验的编译＋11 条运行契约，分别针对 starter/solution。
- `test:run` / `test`：只执行/观察学员测试，初始 4 条核心函数测试因 TODO 失败；W12 自己再增加至少六类 UI 测试，不导入参考组件充当作业。
- `test:reference`：只执行基础层和示例测试，不包含学员目录。
- `check`：学员类型＋测试＋构建；初始应失败，完成作业后再要求通过。
- `check:reference`：类型＋参考测试＋构建；通过只证明学习包的参考行为，不包含学员作业完成。

构建与预览：

```bash
npm run build
npm run preview
```

预览访问 `http://localhost:4173` 与 `/reference.html`。`preview` 是已有 `dist/` 的本地检查，不是生产部署。源码和产物无需 CDN/远程字体/远程图片；首次 npm 安装需要网络。“完整离线可用”仍须自己实际断网、打开页面并验证交互，不靠构建成功推断。

<a id="projects-researchdesk-frontend-readme-按阶段动手"></a>

#### 按阶段动手

1. [03 TypeScript](01-frontend.md#labs-frontend-03-typescript-readme)：`unknown`、联合类型、泛型与运行时校验。共享 `src/types.ts`，不复制第二套模型。
2. [04 React 状态](01-frontend.md#labs-frontend-04-react-state-readme)：完成 `learner/exercises.ts` 后自己组织列表、详情、笔记与收藏。
3. [05 异步交互](01-frontend.md#labs-frontend-05-async-interaction-readme)：通过 `ResearchApi` 接本地 Mock，处理清理、迟到结果、取消与重试。
4. [06 测试](01-frontend.md#labs-frontend-06-testing-readme)：使用角色/名称/标签查询、可控 Promise 或 fake timers；不要断言内部实现取代用户行为。
5. [07 性能与交接](01-frontend.md#labs-frontend-07-performance-and-handoff-readme)：固定 500 条数据、真实浏览器基线与演示；无实测数字时明确待填写。

<a id="projects-researchdesk-frontend-readme-文件职责与安全边界"></a>

#### 文件职责与安全边界

```text
src/main.tsx                    学员入口，StrictMode
src/learner/                    待完成作业；不导入 examples
src/reference-main.tsx          独立示例入口，StrictMode
src/examples/                   StateLab / AsyncLab / PerformanceLab
src/types.ts                    纯类型：资料、详情、笔记、摘要状态
src/api/contract.ts             可替换数据层草案
src/mocks/                      固定延迟、自造资料、主动取消资源
tests/learner/                  学员测试（初始红）
tests/infrastructure/           Mock 契约与资源清理
tests/reference/                示例行为（交付绿）
```

Vite 开发服务 `fs.allow` 只允许本项目，避免自动把整个学习仓库当 workspace 服务；不把 `temp/`、密钥或公司资料放在应用内，不添加指向仓库外的符号链接。构建预览只服务 `dist/`。前端文本按文本渲染，不使用 `dangerouslySetInnerHTML`。

Mock 默认延迟 150ms，正常/空/失败和 A 慢 B 快场景固定可复现。摘要是三片人工文本；停止前后由 Mock 主动清理计时器，同时 UI 用 signal＋请求序号拒绝旧结果。不要把这套协议称为已验证的 HTTP/SSE，或声称未来后端计算已经取消。

按本章各阶段清单验证真实浏览器、响应式、键盘、断网边界和性能，并据实际情况制作演示；jsdom 不做真实布局。完成后的交接使用 [阶段模板](templates.md#labs-frontend-07-performance-and-handoff-handoff-template)，后端模块再替换数据层，本章练习不接真实服务。

<a id="projects-researchdesk-frontend-readme-02--03-的独立-http-学习入口"></a>

#### 02 / 03 的独立 HTTP 学习入口

| 入口 | 作用 | 后台要求 |
| --- | --- | --- |
| `/integration.html` / `/integration-reference.html` | 02 的学员 / 参考 CRUD 联调 | PG API，运行见 [后端手册](02-backend.md#projects-researchdesk-backend-readme) |
| `/data.html` / `/data-reference.html` | 03 的学员 TODO / 参考版本、缓存和任务工作台 | 显式 `dev:data[:reference]`，运行见 [数据手册](03-data-and-concurrency.md#projects-researchdesk-backend-src-data-readme) |

HTTP 页面固定使用 `http://127.0.0.1:5173`，前端 `VITE_BACKEND_MODE=reference npm run dev` 才代理到3001；默认代理3000，页面名字不会替你切换。4173须另配后台 APP_ORIGIN。Cookie只供成熟会话，前端不存SID/模型密钥；任务页面使用独立严格DTO，不修改旧 client。

数据章检查：`npm run test:data` 默认执行学员合同（初始两项 TODO 红）；`npm run test:data:learner` 同义；显式 `npm run test:data:reference` 执行31项适配/参考UI测试。类型检查和 build 覆盖当前前端入口；`test:integration` 32项、`test:reference` 44项继续独立运行。jsdom不证明页面的真实布局、键盘、Cookie与恢复行为，按 [后端人工清单](02-backend.md#labs-backend-05-integration-handoff-task-必须实际执行的人工检查)与 [数据验收清单](03-data-and-concurrency.md#projects-researchdesk-backend-src-data-readme-5-停止与用户验收)另行检查。
