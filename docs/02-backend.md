# 后端工程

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

- [02｜后端：运行机制、API、权限与持久化](#docs-learning-02-backend)

<a id="docs-learning-02-backend"></a>

<a id="docs-learning-02-backend-02后端运行机制api权限与持久化"></a>

### 02｜后端：运行机制、API、权限与持久化


有效学习周：**W15–24，共 10 周、60–80 小时**。资料核验日期：2026-10-03。默认 Node.js + TypeScript + Express，数据访问使用 node-postgres；这不是要求放弃 Python，而是补足新的服务端运行机制与完整业务接口能力。

本章入口：[任务导航](#labs-backend-readme) · [中文资料](#resources-backend-readme) · [原生 PG 环境](#environments-backend-readme) · [后端运行](#projects-researchdesk-backend-readme)。B0–B5 不依赖 Docker，学员 TODO 与独立参考分离；按下方周安排推进，完成 [真实浏览器清单](#labs-backend-05-integration-handoff-task-必须实际执行的人工检查)。[参考验证范围](verification.md)不是自己的作业成绩。

<a id="docs-learning-02-backend-1-前置与完成目标"></a>

#### 1. 前置与完成目标

进入前会 JS/TS 基础、Promise/async、React 请求与 UI 状态，能运行 01 的测试。数据库允许只有最低限度 SQL；W19–20 先学 CRUD、键与约束，03 再深入查询、索引、事务与并发。因此没有“先学完整数据库才能开始后端”的循环依赖。

完成后能独立实现和解释：

- HTTP 请求、路由、中间件、业务逻辑、数据库与错误响应的完整过程。
- Node 事件循环与异步 I/O 的边界；CPU 重任务不能因为用了 async 就自动不阻塞。
- 输入运行时校验、API 契约、状态码、分页、可追踪错误和基本超时。
- 登录会话与对象级授权；前端隐藏按钮不等于服务端授权。
- PostgreSQL 的最小持久化与参数化查询；接口自动测试和前后端联调。

暂不做复杂微服务、秒杀系统、分布式事务、NestJS/DDD 全套架构或真实 AI。现有 Python/Agent 能力不在此阶段重教。

<a id="docs-learning-02-backend-2-主资料与使用方式"></a>

#### 2. 主资料与使用方式

| 资料 | 类型、先修与费用 | 指定范围 |
| --- | --- | --- |
| [MDN 中文：Express/Node 教程](https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs) | 项目站内中文教程，含“本地图书馆”实践；先会 JS、HTTP、Git，公开免费 | 只选入门、路由与控制器、输入/表单处理的思路；原项目使用 MongoDB/Mongoose/Pug，不照搬数据库、模板与部署栈，不额外做完整图书馆 |
| [Node.js 中文网：Learn](https://nodejs.cn/learn/) | 社区中文翻译，不是 nodejs.org 官方中文站，指定页面可免费阅读 | 浏览器与 Node 的区别、HTTP、调试、事件循环、非阻塞与流。保留 [Node 官方 Learn（英文）](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs) 校对版本与行为；C++ 扩展、WASM、全部运行时内核不在必修范围 |
| [Express 项目中文文档](https://expressjs.com/zh-cn/starter/installing/) | 项目官网中文/部分中文入门与参考，免费 | 安装、路由、中间件、错误、安全。少量新增段落仍为英文，按使用版本核对；旧课程的路由与异步错误写法不能不经验证直接照搬 |

工具参考按周查：node-postgres、Passport、OpenAPI、OWASP；不是再加四门完整课程。中文入口承担主要学习顺序，英文只用于尚无同等可靠中文版本的库行为与安全细节。[The Odin Project：NodeJS（英文）](https://www.theodinproject.com/paths/full-stack-javascript/courses/nodejs) 降为选读对照，不要求再修一遍原课程。

中文实践参考：从 MDN 的“本地图书馆”例子看资源、路由、控制器怎样拆分，再用自己的 `Document/Note` 数据实现双用户笔记 API；CRUD 用 PostgreSQL，界面继续 React，输出 JSON 而非重做 Pug 页面。Node 中文入门的最小 HTTP 示例用于 W15–16 热身。它们替代原阅读/示例时间，不新增第三个完整项目；鉴权与参数化查询仍需按下面指定库文档核对。

默认 API 使用 Express 受支持版本、TS 静态检查和运行时参数校验。校验库任选一项并锁版本；不要只用 TS 类型断言信任 JSON。项目统一一种模块模式和构建方案，避免同时混用 ESM/CommonJS 示例。

<a id="docs-learning-02-backend-3-w1516node-运行模型与最小-http-服务1216h"></a>

#### 3. W15–16｜Node 运行模型与最小 HTTP 服务（12–16h）

指定阅读：Node 中文 [入门](https://nodejs.cn/learn/getting-started/introduction-to-nodejs)、[浏览器差异](https://nodejs.cn/learn/getting-started/differences-between-nodejs-and-the-browser)、[HTTP 事务结构](https://nodejs.cn/learn/http/anatomy-of-an-http-transaction)、[事件循环](https://nodejs.cn/learn/asynchronous-work/event-loop-timers-and-nexttick)；MDN 中文的 Express/Node 入门只看运行环境与框架职责，不重复 JS 基础。需要核查特定 Node 版本时回到官方 Learn。

独立练习：先不用 Express 写一个极小 HTTP JSON 服务，仅包含健康检查、一个合法输入和一个非法输入路径。观察请求方法、URL、header、body 和响应；实现一个有时间上限的模拟下游调用。然后用两次并发请求对比 I/O 等待与 CPU 密集计算的影响。

ResearchDesk 增量：建立业务 API 的入口与配置，暂时使用内存文档数据；前端可以调用健康检查，但不要立即改掉全部 mock。

验收：解释为何一个慢 I/O 不必阻塞另一个请求，以及为何长 CPU 循环会影响它；异常不能使所有请求无声悬挂；日志可以关联到本次请求。精确的事件循环阶段细节遇到问题再读，重点在观察和定位。

<a id="docs-learning-02-backend-4-w1718express-与接口契约1216h"></a>

#### 4. W17–18｜Express 与接口契约（12–16h）

指定阅读：[MDN 中文：路由与控制器](https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs/routes)，Express 中文 [路由](https://expressjs.com/zh-cn/guide/routing/)、[中间件](https://expressjs.com/zh-cn/guide/using-middleware/)、[错误处理](https://expressjs.com/zh-cn/guide/error-handling/)。契约先借 [OpenAPI 中文规范翻译](https://openapi.apifox.cn/) 理解 Paths、Operation、Request Body、Response、Schema；该站是 Apifox 托管的社区译本，正文为 3.0.0，非 OAI 官方中文版。准确结构对照 [Swagger OpenAPI 3.0 基本结构（英文）](https://swagger.io/docs/specification/v3_0/basic-structure/)，记录实际采用版本，不用旧译文判断 3.1/3.2 的 schema 行为。这里只写自己的接口契约，不需要 Apifox 账号或客户端。

独立小项目开始：双用户笔记 API，先用内存存储做文档/笔记增删改查。设置清晰的路由、业务函数、存储访问边界；为字段长度、分页范围、未知字段、非法 ID 定义规则。统一错误响应与 request ID，不把内部堆栈暴露给客户端。

ResearchDesk 增量：为 `Document`、`Note` 定义 API；读取用 GET，修改使用对应的有副作用方法。写 OpenAPI 文档并据此对齐前端类型与 mock。此时身份仅可用明确的本地测试夹具；开发身份 stub 不能公开部署。

验收：正常、空列表、非法参数、缺失对象和服务内部错误至少各有一条测试；说明 400/401/403/404/409/500 在自己的接口中如何使用。具体是否对越权对象返回 403 或 404，由统一的信息泄漏策略决定，不随路由变化。

<a id="docs-learning-02-backend-5-w1920最小-sql-与持久化接入1216h"></a>

#### 5. W19–20｜最小 SQL 与持久化接入（12–16h）

指定阅读：03 主资料中的 PostgreSQL 中文手册“SQL 语言”入门、INSERT/UPDATE/DELETE、主外键与唯一约束；只补最小 CRUD，总阅读约 2–3 小时。接入代码查 [node-postgres 参数化查询（英文官方）](https://node-postgres.com/features/queries) 的参数与结果示例；未找到同等可靠的完整中文版本，保留这一小段，复杂查询与索引留到下一模块。[Odin PostgreSQL 接入（英文）](https://www.theodinproject.com/lessons/nodejs-using-postgresql) 仅在需要第二个代码例子时选读。

独立项目增量：将双用户笔记 API 存储替换为 PostgreSQL。最小表为测试用户、文档、笔记；Document 增加 `ownerId` 与创建/更新时间，Note 关联文档并继承其访问范围。数据库结构通过版本化 SQL 迁移建立，不依赖手动点界面改表。

ResearchDesk 增量：文档/笔记的基本 CRUD 使用连接池与参数化 SQL，前端刷新、API 重启后数据仍在。保留一份测试种子数据和最小重建说明。此时不需要企业组织或共享工作区；“个人资料范围”由 ownerId 明确界定。

验收：SQL 注入式测试输入只能被当数据处理；关键关联受外键约束；排序字段白名单化，不能把 SQL 结构当普通值参数化。测试连接与真实开发数据隔离；连接在异常路径也正确归还；密钥只在服务端配置中，不进仓库。03 会继续完善迁移、权限角色和备份恢复。

<a id="docs-learning-02-backend-6-w2122成熟会话方案与对象级权限1216h"></a>

#### 6. W21–22｜成熟会话方案与对象级权限（12–16h）

指定阅读：[MDN 中文：HTTP Cookie](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/Cookies)、[Set-Cookie](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Reference/Headers/Set-Cookie)，先看会话、过期与安全属性；Express 中文 [安全最佳实践](https://expressjs.com/zh-cn/advanced/best-practice-security/)。库用法保留 [Passport 会话（英文官方）](https://www.passportjs.org/concepts/authentication/sessions/)，只读建立、恢复、序列化用户的相关段落，不能拿浏览器 Cookie 概念代替服务端实现。按需核对 [OWASP 会话管理（英文）](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) 与 [密码存储（英文）](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) 的相关小节；未找到已核验、完整且适用于当前库的中文资料，不用过时博客代替安全规则。[Odin 认证基础（英文）](https://www.theodinproject.com/lessons/node-path-nodejs-authentication-basics) 降为按需示例。

独立项目增量：使用 Passport/express-session 等成熟机制及持久 session store，优先复用本阶段已有 PostgreSQL 的兼容 store，不要求提前学习 Redis；两个预建测试账号即可，不做注册、找回密码、邮箱验证或多提供商 OAuth。若保留开发身份 stub，必须把“未完成真实认证”标为待办，不能通过本模块最终鉴权验收。

ResearchDesk 增量：登录/退出、读取当前用户、对每次读写实施对象授权。服务端从已认证身份取得用户 ID，不接受客户端自报 ownerId 决定权限。先采用同源开发代理，理解 CORS、Cookie 与 CSRF，避免为省事使用任意来源携带凭证。

验收：未登录、A 访问 B 的文档/笔记、伪造 ownerId、退出后访问、过期会话均有测试。密码不明文存储，不自创密码算法；使用成熟密码哈希库并核对当前建议。登录时更新 session 标识，退出使服务器会话失效；公开部署前使用 HTTPS、正确配置 HttpOnly/Secure/SameSite Cookie、写操作 CSRF 防护和有界请求/登录频率。生产环境不能使用默认内存会话存储。

目标是理解并实现边界，不是自研认证平台。JWT 作为机制对照即可，不要求同时做第二套登录系统。

<a id="docs-learning-02-backend-7-w2324联调测试与边界收敛1216h"></a>

#### 7. W23–24｜联调、测试与边界收敛（12–16h）

指定阅读：[Vitest 中文指南](https://cn.vitest.dev/guide/) 的测试基础与 mock 入口、[Node 中文调试](https://nodejs.cn/learn/getting-started/debugging)；处理大输入时选读 [流与背压（社区中文）](https://nodejs.cn/learn/modules/backpressuring-in-streams)。需要路由测试代码对照时查 [Odin 路由与控制器测试（英文）](https://www.theodinproject.com/lessons/nodejs-testing-routes-and-controllers)，只借测试场景；参考若使用不同测试工具，项目继续统一已有 Vitest/接口测试方案。

独立项目收尾：双用户笔记 API 保留安装、迁移、种子、运行、测试说明，以及接口文档。至少一个依赖失败夹具，例如数据库连接超时；请求应在有限时间内给出可解释失败，而非永久等待。

ResearchDesk 增量：前端真实接入登录、文档列表、笔记编辑和错误处理。建立 HTTP 错误到 UI 状态的映射；保留 mock 模式用于前端测试。用浏览器 Network 面板和 request ID 定位一次错误，而不是只看聊天工具的建议。

验收：至少 12 条可自动运行的接口行为测试，覆盖 CRUD、运行时参数校验、会话、跨用户访问和依赖失败；一次前端操作可从浏览器追到数据库查询和错误响应。测试要使用独立数据库；任何清理仅针对已确认的测试对象。API 重启不丢持久数据。

此时完成的是普通业务后端，不要求真实 AI、长任务或可靠消息。03 会把数据与任务深化，04 再接 AI。

<a id="docs-learning-02-backend-8-按需补基础与进阶"></a>

#### 8. 按需补基础与进阶

| 触发问题 | 必要基础 | 实验而非背诵 |
| --- | --- | --- |
| 请求与响应对不上 | HTTP 方法/状态、header/body、连接与超时 | 对比浏览器和 curl 的同一个请求 |
| async 仍导致卡顿 | 事件循环、I/O/CPU、排队与背压 | 同时发起两类请求观察阻塞 |
| 类型正确但 JSON 出错 | 编译期类型与运行时校验 | 构造外部非法输入 |
| 登录成功仍越权 | 认证与授权、对象归属、会话生命周期 | 两账号测试读/写/退出/过期 |
| 数据重启后丢失 | 持久化、连接池、约束、迁移 | 重启服务并从新测试库重建 |

基础、阶段目标、选修分开：最低练习可以先以内存 API 和开发身份完成；**离开本模块的目标**则包含持久化、成熟会话与授权测试。选修只挑一项：Node 性能诊断、OpenAPI 自动生成前端类型、NestJS 与现有分层设计的对照。不要为引入 NestJS 重写整个项目。

源码阅读非必修；若有余力，从 Express 路由到错误中间件追一次实际异常，固定版本并写实验。任务队列、数据库内核、LLM SDK 源码留到对应模块。

<a id="docs-learning-02-backend-9-离开本模块前"></a>

#### 9. 离开本模块前

- [ ] 最小 Node HTTP 实验能说明异步与阻塞边界。
- [ ] 双用户笔记 API 具备输入校验、错误策略、OpenAPI 契约与持久化。
- [ ] 使用成熟认证/会话方案并有对象级授权测试；不拿 stub 冒充鉴权完成。
- [ ] ResearchDesk 前后端联调，刷新与重启不丢笔记；密钥不在浏览器。
- [ ] 至少 12 条接口行为测试，覆盖越权和依赖失败。
- [ ] 能解释路由→业务→数据的数据流；复杂事务/缓存/任务问题交给 03 深化。

忙碌时削减模板视图、注册系统、ORM、自动生成客户端和额外源码阅读，保留 API 契约、权限、参数化 SQL、测试与真实联调。超过预算时使用总览弹性周，不靠漏掉鉴权进入公开部署。


## 环境与运行

- [后端环境：本仓库原生 PostgreSQL，不需要 Docker](#environments-backend-readme)

<a id="environments-backend-readme"></a>

<a id="environments-backend-readme-后端环境本仓库原生-postgresql不需要-docker"></a>

### 后端环境：本仓库原生 PostgreSQL，不需要 Docker

Node 使用仓库固定的 24.21.0/npm11.19.0。PostgreSQL 18.6、缺少的 GNU M4/Bison/Flex 都从固定发布归档编译到 `.local/backend/`，不使用 sudo、apt、Docker、系统服务或新的 Conda 环境。来源与校验限制见 [SOURCES](sources.md#environments-backend-sources)。

<a id="environments-backend-readme-安装与初始化"></a>

#### 安装与初始化

在仓库根目录：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/install-backend-postgres.sh
bash scripts/backend-db.sh init dev
bash scripts/backend-db.sh init test
bash scripts/check-backend-env.sh
```

安装脚本需要现有 gcc/make/perl/tar/curl 和解压工具。缺失时拒绝，不自动更改系统；下载需网络，已有四份匹配摘要的归档时可复用。首次编译默认为4个任务，可设置 `BACKEND_BUILD_JOBS=1` 降低负载。编译日志位于 `.local/backend/logs/`。解压与执行只发生在摘要匹配后。

`init` 初始化并启动本项目集群；已经初始化时只核对身份与环境，不删除数据或重写凭据。缺标记、错误版本或已有数据库却丢失配置时拒绝操作。初始化中断留下非空目录时应检查日志和准确目标，不递归删除整个 `.local` 重试。

| 目标 | 地址/数据库 | 角色 | 私有数据目录 |
| --- | --- | --- | --- |
| dev | 127.0.0.1:15432 / researchdesk_dev | researchdesk_dev_app、researchdesk_dev_migrator | .local/backend/clusters/dev/data |
| test | 127.0.0.1:15433 / researchdesk_test | researchdesk_test_app、researchdesk_test_migrator | .local/backend/clusters/test/data |

pgdata、socket 与集群目录权限700，生成的 `.env.dev/.env.test` 权限600并被忽略。初始化管理员是当前 OS 用户，通过私有 Unix socket 的 peer 认证管理本项目，不供业务 API 使用。TCP 仅监听127.0.0.1，应用与迁移角色使用独立随机密码和 SCRAM；两个集群的数据、角色与凭据完全分离。

<a id="environments-backend-readme-迁移种子与状态"></a>

#### 迁移、种子与状态

```bash
npm --prefix projects/researchdesk/backend run db:migrate -- --target dev
npm --prefix projects/researchdesk/backend run db:seed -- --target dev
npm --prefix projects/researchdesk/backend run db:status -- --target dev
npm --prefix projects/researchdesk/backend run db:migrate -- --target test
npm --prefix projects/researchdesk/backend run db:seed -- --target test
```

工具显式读取指定环境文件，没有通用 DATABASE_URL 回退。业务角色不能建表或修改 `backend_meta`，对 users 只有 SELECT；读写白名单为documents/notes/session，03追加后再加入processing_tasks/processing_results/data_requests，不授权任意未来表。初始化账号与测试清理由迁移角色负责。环境标记包含 `fullstack-ai/researchdesk`、dev/test和版本1；迁移文件与SHA-256同时提交，重跑不重复执行，历史摘要改变时报错。迁移重跑重验并收窄权限，不修改旧迁移文件。

迁移版本号必须唯一，已应用记录必须是当前文件序列的完整前缀；不能把新的迁移塞在已经应用版本之前，也不能给同一版本号添加另一个文件。需要调整结构时创建更高版本的新迁移。

连接地址不接受 query 参数或片段，避免 pg 的 `?host=...` 等覆盖表面上的地址/角色以及固定超时预算。03 扩展 TLS/远程连接时须另行设计契约，不靠向本地地址附加参数绕过检查。

种子是公开合成账号 **alice/bob**，教学密码 **LearningOnly-2026!**，仅本地练习，不用于任何真实账号或公开部署。密码保存为 Node scrypt 记录；种子不更新已有密码、资料或学习结果。需要另设教学密码时在私有配置中设置 BACKEND_SEED_PASSWORD；不把真实密码贴进终端或提交仓库。

<a id="environments-backend-readme-测试与清理边界"></a>

#### 测试与清理边界

测试只使用 `.env.test`；脚本同时检查连接地址、15433、researchdesk_test、实际current_user与环境标记。只读诊断允许test_app，清理必须为test_migrator。03追加后固定清理顺序为session→data_requests→processing_results→processing_tasks→notes→documents→users，保留marker与迁移历史，不重新seed：

```bash
npm --prefix projects/researchdesk/backend run db:test-reset -- --target test
```

这是破坏性的**测试数据**清理命令，运行前确认没有需要保留的测试记录；传dev或未给目标必须失败。不会 TRUNCATE CASCADE、DROP DATABASE、删除卷/目录或结束其他会话。正常接口测试应各自建立清楚的自造夹具，不能用另一条连接的外层事务假装跨 HTTP 请求回滚。

<a id="environments-backend-readme-启动与停止"></a>

#### 启动与停止

```bash
bash scripts/backend-db.sh start dev
bash scripts/backend-db.sh start test
bash scripts/backend-db.sh status dev
bash scripts/backend-db.sh stop test
bash scripts/backend-db.sh stop dev
```

停止只作用于经 cluster 标记、PID、命令行、目录和端口确认的本项目进程。`fast` 停止会结束该集群的连接并回滚未完成事务，但保留所有数据/凭据。先关闭使用它的 API，再停止数据库；不使用 killall/pkill 或系统数据库服务命令。后台服务器不是系统开机服务，WSL 重启后需再次显式 start。

受限执行沙箱可能不允许探测已启动的进程或访问 loopback；脚本会报告权限限制，不把它当作数据库已经停止。此时应在正常 WSL 终端检查，或给仅限本项目地址/进程的命令授权，而不是重复初始化或更换数据库。

<a id="environments-backend-readme-当前构建限制"></a>

#### 当前构建限制

为了不安装系统开发库，本地构建关闭 Readline、zlib、ICU，未启用 SSL：psql 没有 Readline 历史编辑，pg_dump/restore 的 zlib 压缩能力不可用，locale=C（UTF-8 编码）不提供 ICU 排序；03 如需要可单独扩展并重验。当前仅允许 loopback 教学，**不能把未启用TLS的数据库暴露公网，也不代表生产环境安装方案**。

原始 tar、构建目录、数据与.env永远不作为HTTP静态根目录；继续使用已有前端服务白名单。不要从仓库根目录启动 `http.server`，其中还有私人简历。


## 本地资料导航

- [后端本地中文资料](#resources-backend-readme)

<a id="resources-backend-readme"></a>

<a id="resources-backend-readme-后端本地中文资料"></a>

### 后端本地中文资料

[路线总览](verification.md) · [后端学习章节](02-backend.md#docs-learning-02-backend) · [实验入口](02-backend.md#labs-backend-readme) · [来源与版权](sources.md#resources-backend-sources)

这五篇是为本仓库原创的中文机制说明，不是上游课程全文翻译。每篇只补对应实践所需知识，阅读时间包含在 W15–24 的 60–80h 中，已有 Python/C++/Agent 基础不重学。

| 阅读顺序 | 对应练习 | 阅读重点 |
| --- | --- | --- |
| [01 Node 与 HTTP](02-backend.md#resources-backend-reading-01-node-and-http) | B1 / W15–16 | 输入字节边界、事件循环、协作取消与资源生命周期 |
| [02 Express 与契约](02-backend.md#resources-backend-reading-02-express-and-contracts) | B2 / W17–18 | 路由链、运行时 schema、Express 5 异步错误 |
| [03 PostgreSQL 与 repository](02-backend.md#resources-backend-reading-03-postgres-and-repositories) | B3 / W19–20 | 真实存储、约束、参数化 SQL 与连接释放 |
| [04 会话与授权](02-backend.md#resources-backend-reading-04-session-and-authorization) | B4 / W21–22 | Cookie、成熟认证、对象权限与 CSRF |
| [05 HTTP 联调与故障](02-backend.md#resources-backend-reading-05-http-integration-and-failure) | B5 / W23–24 | Mock/真实 HTTP 边界、状态恢复、超时与验收证据 |

上游链接用于核对关键 API；中文优先，必要英文只读指定小节，不另加完整课程。精选上游原件位于 `upstream-examples/`，固定提交、原许可、修改范围见 SOURCES；不在整个目录或第三方文档上套一个统一 MIT 声明。实验默认学员 TODO；参考实现通过不表示学员已通过。

建议每次阅读后回答三个问题：输入从哪来、约束由谁检查、失败后谁收尾。能在自己的请求/测试中解释这些问题，比记住某个框架函数名更有迁移价值。


## 中文机制讲义

- [01｜一条 HTTP 请求怎样开始，又怎样结束](#resources-backend-reading-01-node-and-http)
- [02｜API 契约是一组承诺，不是一个路由表](#resources-backend-reading-02-express-and-contracts)
- [03｜持久化不仅是把数组换成 SQL](#resources-backend-reading-03-postgres-and-repositories)
- [04｜登录成功，不等于所有资源都能访问](#resources-backend-reading-04-session-and-authorization)
- [05｜让真实请求穿过浏览器，而不只是演示 Mock](#resources-backend-reading-05-http-integration-and-failure)

<a id="resources-backend-reading-01-node-and-http"></a>

<a id="resources-backend-reading-01-node-and-http-01一条-http-请求怎样开始又怎样结束"></a>

### 01｜一条 HTTP 请求怎样开始，又怎样结束

[资料入口](02-backend.md#resources-backend-readme) · [适用练习：B1](02-backend.md#labs-backend-01-node-http-task)

建议阅读 60–90 分钟，再用实验验证，不重学 JavaScript 全套语法。

<a id="resources-backend-reading-01-node-and-http-机制异步的是等待不一定是计算"></a>

#### 机制：异步的是等待，不一定是计算

Node 执行 JavaScript 的事件循环通常只有一条线程；I/O 等待可以先挂起，让别的请求继续，但同步循环仍占住当前线程。把函数写成 `async` 只是让返回值成为 Promise，不会把里面的 CPU 计算搬到别的核。

```js
async function notParallel() {
  // 即便外层 async，这段同步计算完成前也不会让出 JavaScript 线程。
  return Array.from({ length: 1000 }, (_, i) => i * i);
}
```

不用拿上面的小数组跑压测；B1 提供有界忙循环和可取消计时器，用事件先后说明机制。`setTimeout(0)` 与 `setImmediate` 的全局先后受调用位置、I/O 和运行时影响，不把一次观察当普遍排序定理。

<a id="resources-backend-reading-01-node-and-http-机制http-层不会自动检查你的业务-json"></a>

#### 机制：HTTP 层不会自动检查你的业务 JSON

`node:http` 处理传输和 headers，正文仍是一串 Buffer。正文可能分块送达，也可能只有一半就断开。收集时每块累计 UTF-8 字节，超过上限立即停止保留数据；类型检查、JSON 语法检查、对象字段规则是不同层。

本实验约束顺序是：请求方法/路由 → 内容类型 → 有限字节 → JSON 解析 → 对象形状。`JSON.parse` 成功可能得到 `null`、数组或数字，不能由此假定收到业务对象。表达错误时用固定 code + 安全 message + 服务端 requestId，不原样发送 Error。

<a id="resources-backend-reading-01-node-and-http-机制超时和取消都需要收尾"></a>

#### 机制：超时和取消都需要收尾

请求流结束、响应正常完成、用户提前断开是三种不同事实。现代 Node 的 `IncomingMessage.close` 可以表示请求正文已经完成，不必然表示浏览器取消。响应 `close` 也可能发生在正常结束后；处理提前断开时要看 `res.writableEnded`，并撤销 deadline/监听器。

AbortSignal 是把停止请求传给**愿意合作的工作**。B1 的 `timers/promises` 等待会清理未完成计时器，因此可以证明模拟下游停了。浏览器 abort、`Promise.race` 赢了、HTTP 返回 504 均不能证明另一项工作已经停止。已提交写入也不会自动回滚；后续数据库和 AI 模块将明确各自的取消语义。

<a id="resources-backend-reading-01-node-and-http-易错点与实验"></a>

#### 易错点与实验

- 用字符串 `.length` 限制中文正文：测 6000 个汉字，字符未超限但 UTF-8 字节已超限。
- 只相信 Content-Length：测无该头的 chunked 正文，累计超过 16KiB 仍应 413。
- 在所有 `req.close` 上取消：正常 GET 也触发“取消”，使成功下游永远不能完成。
- 为返回 413 立即 `req.destroy()`：连接断掉后客户端可能拿不到约定的 JSON 错误；本实验停止保留正文并排空流，配合服务器请求期限。
- 任由 CPU 工作量来自任意 query：一次请求即可长时间堵塞；练习最大 120ms，不是生产处理策略。

先预测，再运行 B1 的 I/O/CPU 并发 health 测试。记录事件序列，不生成未经真实测量的 QPS、CPU 利用率或浏览器耗时。

<a id="resources-backend-reading-01-node-and-http-验收问题"></a>

#### 验收问题

你能说明为什么合法请求会结束、错误请求会结束、断开后不会留下无用计时器吗？能说明哪些取消仅是“请求发出”，哪些由任务完成停止确认吗？学员真实 HTTP 测试应通过；显式 solution 通过只说明练习可解。

<a id="resources-backend-reading-01-node-and-http-核对来源"></a>

#### 核对来源

- 中文社区 [HTTP 事务剖析](https://nodejs.cn/learn/http/anatomy-of-an-http-transaction)：读请求流、headers、body、响应；该站非官方，中文全文未在本地复制。
- 中文社区 [事件循环、定时器和 nextTick](https://nodejs.cn/learn/asynchronous-work/event-loop-timers-and-nexttick)：只读事件循环与 timers/poll 机制。
- [Node v24 HTTP 官方 API](https://nodejs.org/docs/latest-v24.x/api/http.html)：按仓库固定版本核对 `IncomingMessage`/`ServerResponse` 的 close、`writableEnded` 和 `requestTimeout`；网页会随 v24 补丁更新，锁文件与 `.nvmrc` 为实际版本依据。
- [Node AbortController](https://nodejs.org/docs/latest-v24.x/api/globals.html#class-abortcontroller)：核对信号语义，不把它理解成线程强杀。


<a id="resources-backend-reading-02-express-and-contracts"></a>

<a id="resources-backend-reading-02-express-and-contracts-02api-契约是一组承诺不是一个路由表"></a>

### 02｜API 契约是一组承诺，不是一个路由表

[资料入口](02-backend.md#resources-backend-readme) · [适用练习：B2](02-backend.md#labs-backend-02-api-contract-task)

建议 90–120 分钟。已会 TS/Python 的你重点看外部输入、失败与 HTTP 边界。

<a id="resources-backend-reading-02-express-and-contracts-机制类型schema-和业务约束各管一层"></a>

#### 机制：类型、schema 和业务约束各管一层

TS 类型在编译后消失，来自 HTTP 的 body/params/query 不能因为写了接口声明就被信任。运行时 schema 负责验证形状、长度、UUID、未知字段等；业务层决定“带笔记资料可不可以删”“当前用户能不能看这个对象”；数据库约束保住最后一层一致性。

输入 DTO 与输出 DTO 应分开。客户端创建资料不能传 ownerId/id/时间戳，服务端据会话生成它们。输出也不能直接返回数据库行：用户 password hash、session 内容、内部错误详情即使字段有 TS 类型也不能发送。

```ts
// 原创机制示意，不是项目答案。
type PublicUser = { id: string; username: string };
// 让映射明确而不是“把整行先发送，前端不用的字段就算不存在”。
const toPublicUser = (row: { id: string; username: string; passwordHash: string }): PublicUser =>
  ({ id: row.id, username: row.username });
```

<a id="resources-backend-reading-02-express-and-contracts-机制express-是一条按顺序运行的处理链"></a>

#### 机制：Express 是一条按顺序运行的处理链

同一个请求会经过 body 解析、身份/CSRF、参数校验、业务路由，再进入错误处理。`next()` 交给后续处理；写响应则结束本次 HTTP；既继续 next 又重复写响应容易产生二次完成。中间件顺序本身就是行为，不是文件排列风格。

Express 5 会把**返回的 Promise** 拒绝交给错误链，同步 throw 也能捕获。回调/定时器里发生的错误需要显式传给 `next`，脱离路由的任务不能靠外层 `async` 自动安全。区别：`return await load()` 与在函数中启动 `load()` 却不返回、不 await。

错误处理中间件四个参数、最后注册。响应头已经发出时不能再构造另一份 JSON，要委托后续/默认处理，不能反复 `next(err)`。本项目不做流式业务响应，先把单次错误链正确结束；SSE 后续再学。

<a id="resources-backend-reading-02-express-and-contracts-机制状态码与-envelope-是可验证的契约"></a>

#### 机制：状态码与 envelope 是可验证的契约

本项目非法输入 400，匿名 401，CSRF/Origin 不允许 403，对象不存在或无权 404，关系冲突 409，body 超限 413，内容类型不支持 415；依赖故障 503，未预期异常 500。错误统一 `{error:{code,message,requestId}}`，内部细节只能在脱敏服务器诊断中定位。

OpenAPI 描述接口形状，但文件合法不代表所有真实响应都一致。测试还要发送真实 HTTP，并用输出 schema 检查成功/错误 body。一个超时、一个挂起、一个 200 HTML 错误页，都可能通过“文件存在”检查却破坏客户端。

<a id="resources-backend-reading-02-express-and-contracts-易错点与练习"></a>

#### 易错点与练习

- 把 `req.body as Input` 当验证：向真实路由发送额外 ownerId、坏 UUID、超长笔记。
- 只测 happy path：补非法 JSON/未知字段/缺身份/409/内部错误，不只 assert status 200。
- 以任意列名拼接排序：白名单映射固定 SQL；`$1` 不代表列标识符。
- 带 notes 的 document DELETE 自动级联：本模块契约选择 RESTRICT/409，不能悄悄删笔记。
- 将开发身份 stub 叫“鉴权”：它只能是显式本地夹具，B4 必须切换真实会话。

在项目受控错误夹具验证同步 throw、返回 Promise reject、定时器错误转交。不要真的创建未捕获异常让自己的开发服务崩掉当验收。

<a id="resources-backend-reading-02-express-and-contracts-验收问题"></a>

#### 验收问题

陌生前端能只凭契约处理输入错/权限错/冲突吗？测试能证明错误请求结束、requestId 可关联且无堆栈吗？学员 `test:contract` 通过和参考 `test:contract:reference` 通过分开记录。

<a id="resources-backend-reading-02-express-and-contracts-核对来源"></a>

#### 核对来源

- [Express 中文中间件](https://expressjs.com/zh-cn/guide/using-middleware/)：应用级、路由级、错误处理中间件。
- [Express 中文错误处理](https://expressjs.com/zh-cn/guide/error-handling/)：返回 Promise、异步回调、默认处理与 headersSent；[本地固定版本节选](../resources/backend/upstream-examples/express/error-handling-excerpt.md) 只读，不是项目业务答案。
- [MDN 中文 Express 路由与控制器](https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs/routes)：只读路径/参数/控制器组织，不引入其完整 MongoDB/Pug 项目。
- [OpenAPI 中文 3.0.0](https://openapi.apifox.cn/3.0.0) 辅助读结构；实际项目明确 [OpenAPI 3.0.3](https://spec.openapis.org/oas/v3.0.3.html)，不要把译本版本当成当前规范。


<a id="resources-backend-reading-03-postgres-and-repositories"></a>

<a id="resources-backend-reading-03-postgres-and-repositories-03持久化不仅是把数组换成-sql"></a>

### 03｜持久化不仅是把数组换成 SQL

[资料入口](02-backend.md#resources-backend-readme) · [适用练习：B3](02-backend.md#labs-backend-03-persistence-task)

SQL/本篇合计建议 2–3 小时。只补 SELECT/INSERT/UPDATE/DELETE、键与约束、连接和事务；索引调优、任务幂等、备份放到下一模块。

<a id="resources-backend-reading-03-postgres-and-repositories-机制业务接口不应知道存储怎样实现"></a>

#### 机制：业务接口不应知道存储怎样实现

repository 负责用已有输入取得/保存业务数据。内存与 PostgreSQL 应遵循相同契约，但内存“可用”不能证明重启持久化、SQL 并发、真实外键与连接池释放。B3 不是另做一套 CRUD，而是让同一个业务服务接真实存储。

本项目只有两个个人用户：users、documents（ownerId）、notes（documentId）。不增加组织/共享 workspace；笔记授权来自资料 owner。唯一约束、外键、NOT NULL 等规则不是 UI 验证的替代品，而是并发和其他写入口下仍生效的最后屏障。

<a id="resources-backend-reading-03-postgres-and-repositories-机制参数化值与受限-sql"></a>

#### 机制：参数化值与受限 SQL

```ts
// 原创示意：权限条件和数据条件一起交给 SQL。
const result = await pool.query(
  'SELECT id, title FROM documents WHERE id = $1 AND owner_id = $2',
  [documentId, currentUserId],
);
```

把值放进参数数组，不拼接用户文本。参数绑定不能替代列名/表名，动态排序必须把允许字段映射成固定 SQL。筛选列表、单对象更新、删除也要带 owner 约束，不能“读时检查，写时忘记”。

笔记创建宜使用受限 INSERT SELECT 或同一事务内明确锁/检查，不是先做一个 SELECT 后无条件 INSERT。现在先掌握能说明权限与一致性的一条链，不追求抽象十层或大 ORM。

<a id="resources-backend-reading-03-postgres-and-repositories-机制一个事务要占用同一个连接"></a>

#### 机制：一个事务要占用同一个连接

池分发多个连接；分别 `pool.query('BEGIN')` 和 `pool.query('UPDATE ...')` 不保证落到同一个连接。事务需 `pool.connect()`、try 内提交、catch 回滚、finally 释放。任何失败路径都要释放；若连接因协议/超期处于不确定状态，不能不加区分地复用。

客户端收到超时，并不证明服务端 SQL 停止。教学配置用数据库端 statement/lock deadline 与驱动/HTTP 期限分层限制；`Promise.race` 只结束等待，不能当写入回滚证据。只读故障示例可以安全重复，写入结果不确定时应查询最终状态，而不是盲重试。

<a id="resources-backend-reading-03-postgres-and-repositories-机制迁移与测试环境是数据安全的一部分"></a>

#### 机制：迁移与测试环境是数据安全的一部分

版本化迁移按顺序运行并记录校验和。不能悄悄改已应用脚本，也不能让库首次连接自动创建生产表。开发15432与测试15433是不同原生集群；测试库标记、库名、角色、host/port 一起守卫，再清理自造夹具。端口相邻不等于环境已经隔离。

本地 [session 表上游原件](../resources/backend/upstream-examples/connect-pg-simple/table.sql) 保留历史 `OIDS` 语法用于理解来源，不能原样用于现代 PG；真正业务迁移使用项目适配后的 SQL，并保留修改/许可记录。

<a id="resources-backend-reading-03-postgres-and-repositories-易错点与练习"></a>

#### 易错点与练习

- Mock pool 成功便标“PG通过”：跑真实 test 集群上的 API，再重启验证。
- 清理测试只检查一个环境变量：故意给开发地址，守卫须在任何 DELETE/TRUNCATE 前拒绝。
- 把客户端 ownerId 当存储参数：伪造另一个用户 ID，资料范围不能变。
- 捕获数据库错误却返回 200空数组：依赖不可用应安全503，业务空结果仍是200。
- 用 destroy/abort 表示事务已回滚：区分停止等待、连接销毁、数据库真实结果。

<a id="resources-backend-reading-03-postgres-and-repositories-验收问题"></a>

#### 验收问题

开发重启资料还在吗？测试结束没有池/定时器阻止进程退出吗？约束和授权能在真实 SQL 下证明吗？学员真实 `test:integration` 和显式参考 `test:reference:db` 分开记录，fast/内存测试不补填数据库成功。

<a id="resources-backend-reading-03-postgres-and-repositories-核对来源"></a>

#### 核对来源

- [PostgreSQL 中文社区 18 手册](https://github.com/postgres-cn/pgdoc-cn/releases)：教程“SQL语言”与数据定义“约束”；社区翻译包含辅助翻译与审校，关键行为核对实际 PG 版本。
- [官方 SQL 教程](https://www.postgresql.org/docs/18/tutorial-sql.html)、[约束](https://www.postgresql.org/docs/18/ddl-constraints.html)：只查本实验用到的键/关系规则。
- [node-postgres queries](https://node-postgres.com/features/queries)：参数化值与 identifiers 区别；[transactions](https://node-postgres.com/features/transactions)：同一个 client。必要英文只看这两小节。
- [PostgreSQL statement_timeout](https://www.postgresql.org/docs/18/runtime-config-client.html)：核对数据库端期限，不把 HTTP deadline 等同 SQL 取消。


<a id="resources-backend-reading-04-session-and-authorization"></a>

<a id="resources-backend-reading-04-session-and-authorization-04登录成功不等于所有资源都能访问"></a>

### 04｜登录成功，不等于所有资源都能访问

[资料入口](02-backend.md#resources-backend-readme) · [适用练习：B4](02-backend.md#labs-backend-04-session-permissions-task)

建议阅读 90–120 分钟，再沿真实代码追踪一次请求。本阶段不手写密码算法、不做完整认证产品。

<a id="resources-backend-reading-04-session-and-authorization-机制cookie-中是凭证不是你的用户数据库"></a>

#### 机制：Cookie 中是凭证，不是你的用户数据库

浏览器保存 session Cookie 并自动发送；express-session 用 SID 找到服务器 store 中的数据；Passport 从会话标识反序列化当前用户。数据库持久 store 让进程重启后仍有会话，不代表所有 Cookie 都永久有效，仍要检查过期和用户状态。

```text
浏览器 Cookie → session store（SID/sess/expire）
             → Passport 用户身份 → 受 owner 约束的业务 SQL
```

`HttpOnly` 减少页面脚本直接读 Cookie，但 XSS 仍可能以当前用户身份发请求。`SameSite=Lax` 是发送场景限制，不是完整 CSRF 防御；`Secure` 要求 HTTPS，当前本地 HTTP 才暂时 false。不能把未来线上 Cookie 配置照搬回本地后以为用户密码错。

Cookie 不按端口隔离。127.0.0.1:3000 与 :3001 可能收到同名 Cookie，参考与学员服务要不同 Cookie 名/密钥，前端代理目标明确。`localhost` 与 `127.0.0.1` 也不是同一 host；不混着开页面再猜浏览器行为。

<a id="resources-backend-reading-04-session-and-authorization-机制认证和对象授权必须分别执行"></a>

#### 机制：认证和对象授权必须分别执行

认证回答“是谁”；授权回答“能看/改哪个对象”。登录中间件通过后，A 仍不能访问 B 的 document/note。权限不是藏按钮、不是客户端 ownerId、也不是在 URL 随便传 userId。

资料范围靠 server identity 和受限 SQL；笔记 JOIN 所属资料确认 owner。列表、详情、创建、修改、删除均要覆盖。未知和无权对象统一 404；这里没有组织、团队共享和企业工作区，两个个人范围足够检验跨用户数据隔离。

<a id="resources-backend-reading-04-session-and-authorization-机制会话轮换csrf-与失效是一个协议"></a>

#### 机制：会话轮换、CSRF 与失效是一个协议

登录前取得匿名会话/CSRF token；登录成功轮换 SID，保存身份与新的 CSRF token；之后所有写请求携带允许 Origin 与有效 token。本项目用成熟中间件，不自创签名与 CSRF 算法。Passport 的当前 login 自带会话再生成行为，应按已安装版本与回调实际验证，不能随手二次 regenerate 把刚设置的身份清空。

登出要销毁服务端会话，Cookie 清除只是客户端部分。会话写入/销毁失败不能响应虚假的成功。空闲期限和绝对期限也要服务端检查，不能只信浏览器 expires。测试过期在专用数据库修改时间，不以假 JS 时钟证明数据库过期。

<a id="resources-backend-reading-04-session-and-authorization-机制安全基础设施提供但资源成本仍需理解"></a>

#### 机制：安全基础设施提供，但资源成本仍需理解

共同辅助使用有盐、版本化参数的成熟异步密码 KDF，比较使用固定长度 timing-safe 机制；学员不实现密码算法。服务端对密码长度、算法参数和同时 KDF 工作量设边界，错误用户名也用安全 dummy 记录减少时序差异。算法参数由当前安全依据和实际机器成本确定，不为了让演示快就悄悄降级。

异步 KDF 可以占工作线程/内存，HTTP 超期不自动取消已开始 KDF。并发配额须在真实回调完成后释放，不因浏览器关闭便放进更多计算。成功响应、日志与错误 body 都不包含 passwordHash、SID、token 或 DSN。

<a id="resources-backend-reading-04-session-and-authorization-易错点与练习"></a>

#### 易错点与练习

- 只测“登录后能读自己的东西”：补 A/B 双用户所有对象端点负向测试。
- 只清 Cookie 登出：保留旧 Cookie 重放，服务器必须拒绝。
- 以 MemoryStore 验收重启会话：用真实 PostgreSQL store，重启服务再验证。
- 把 SameSite 当 CSRF 已完成：去掉 token、换 Origin、用旧登录前 token，真实 HTTP 应拒绝。
- 把会话内容发给前端方便调试：返回最小 public user，不返回原 session JSON。
- 请求处理中信客户端 ownerId：发送额外字段，schema 和授权都不能被绕过。

<a id="resources-backend-reading-04-session-and-authorization-验收问题"></a>

#### 验收问题

你能从浏览器请求说到最终 owner SQL 吗？无身份、旧 SID、过期、另一个用户资源、CSRF失败分别怎样返回？学员真实数据库测试的记录与参考检查分开，不因为教材接好了 Passport 就宣称你的权限实现通过。

<a id="resources-backend-reading-04-session-and-authorization-核对来源"></a>

#### 核对来源

- [MDN 中文 HTTP Cookie](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/Cookies)：创建、作用域、安全属性；保留链接，不在本包镜像全文。
- [Express 中文安全最佳实践](https://expressjs.com/zh-cn/advanced/best-practice-security/)：TLS、输入、Cookie、暴力登录与依赖风险。
- [Passport 官方会话](https://www.passportjs.org/concepts/authentication/sessions/)：只看 serialize/deserialize 和 session 接线；示例不自动等于本项目生产配置。
- [express-session](https://github.com/expressjs/session)：只查 store、cookie、save/regenerate/destroy；[connect-pg-simple](https://github.com/voxpelli/node-connect-pg-simple)：现有 pool、表配置与 close/prune，按实际锁定版本核对。
- OWASP [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)、[Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)、[CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)：仅核对本项目选用机制，英文安全行为以当前主源为准，不增加一整套课程。


<a id="resources-backend-reading-05-http-integration-and-failure"></a>

<a id="resources-backend-reading-05-http-integration-and-failure-05让真实请求穿过浏览器而不只是演示-mock"></a>

### 05｜让真实请求穿过浏览器，而不只是演示 Mock

[资料入口](02-backend.md#resources-backend-readme) · [适用练习：B5](02-backend.md#labs-backend-05-integration-handoff-task)

建议阅读 60–90 分钟。保留已完成的前端 Mock，用独立联调入口连真实 API；不用在本阶段重写整个前端。

<a id="resources-backend-reading-05-http-integration-and-failure-机制http-adapter-是一个明确边界"></a>

#### 机制：HTTP adapter 是一个明确边界

Mock 可以稳定演示列表、空态和错误，但不经过真实 TCP/HTTP、Cookie、服务器授权和 PostgreSQL，因此不能验证它们。把 baseURL 改成后端地址也不等于适配完成：需要检查真实 DTO、UUID、分页、错误 envelope、Cookie 和 CSRF 协议。

现有前端的 ResearchApi 列表/详情/Mock summary 与后端 auth/资料/笔记契约不是一回事。限定联调入口要显式切换适配器，真实接口不偷偷回退 Mock，也不能用旧 mock 的 doc-a 当真实 UUID。04 前不伪造真实模型摘要接口。

同源 Vite `/api` 代理保持路径前缀，页面统一从 `127.0.0.1` 开，cookie host/允许 Origin 匹配。代理到 3000 还是3001必须明确；默认学员，无论换成参考还是 mock 都应在 UI 标识。不同模式通过只是各自的结果，不可合并写“全部完成”。

<a id="resources-backend-reading-05-http-integration-and-failure-机制状态更新还要考虑晚到的响应"></a>

#### 机制：状态更新还要考虑晚到的响应

旧账号请求可能在用户退出/换人之后才回来。取消 fetch 只请求停止等待；仍应给身份会话 epoch/请求编号，在更新页面前确认结果属于当前身份。登录状态切换先清个人数据、取消可取消请求，再加载新范围，不能让 A 的迟到列表出现在 B 页面。

重复提交也不是默认安全：按钮 pending 防重复只是交互层限制。本阶段不做复杂幂等体系，但应让用户看见保存中、失败、最终状态，不在请求结果不确定时无限自动重试写入。取消查询连接不等于取消业务副作用。

<a id="resources-backend-reading-05-http-integration-and-failure-机制故障从哪层发生在哪层限时"></a>

#### 机制：故障从哪层发生，在哪层限时

四个不同期限：浏览器 fetch、HTTP处理、驱动等待、数据库 statement/lock。它们不是一条魔法 timeout。数据库不可用不能返回空列表装成功；只读受控超期应有有界错误，pool 和 server 结束后不能留计时器/连接。

浏览器网络断开可能没有 JSON envelope；客户端需要兜底显示“无法连接/请求未完成”，保留 requestId（若收到），而不是解析 undefined 后制造另一个 JS 错误。服务器日志脱敏，测试夹具不写真实密码/会话/DSN，失败也不能把 SQL 堆栈当正常 API 响应。

<a id="resources-backend-reading-05-http-integration-and-failure-测试层分工"></a>

#### 测试层分工

| 检查 | 能证明 | 不能替代 |
| --- | --- | --- |
| 单元/Mock | 纯逻辑、状态转换、错误映射 | 真实数据库、Cookie、HTTP |
| 真实 PG API 集成 | 持久化、约束、权限、session store | 浏览器 Cookie/SameSite/代理体验 |
| 契约检查 | 请求/响应 schema 一致 | 所有业务授权与故障路径 |
| 浏览器手工联调 | 登录、Cookie、UI错误/恢复、身份切换 | 后端隐藏端点授权、完整安全审计 |

引用 fixture 测试不是学员作业完成。默认 learner 的真实测试、显式 reference 的制作检查、手工浏览器记录必须分别写。暂不要求公网部署、完整 E2E、SSE、Redis队列，放后续模块。

<a id="resources-backend-reading-05-http-integration-and-failure-易错点与练习"></a>

#### 易错点与练习

- 所有测试只有 assert status200：加非法输入、未登录、越权、CSRF、关系冲突、超限、数据库失联/超期。
- 用内存 store 展示“重启会话”：用真实 PG，两次进程间携带旧有效 Cookie 测试。
- 自动重试 PATCH 不核对状态：网络失败后查询服务端最终状态，再允许用户决定。
- 用真实开发数据库测清理：先运行专用测试目标守卫，用测试夹具只操作自造数据。
- 记录了“测试绿色”却没写模式：写清 learner/reference、命令、真实/Mock、数据库目标与日期。

<a id="resources-backend-reading-05-http-integration-and-failure-验收问题"></a>

#### 验收问题

至少十二类 API 行为（成功 CRUD、输入、错误契约、持久化、SQL值安全、登录、对象权限、会话轮换/失效、CSRF/Origin、资源限制、依赖故障、资源关闭）在真实测试里有证据。浏览器另验登录→列表→笔记→退出→换账号，以及故障提示恢复。未执行的浏览器/性能项保持待填写，不虚构截图和视频。

<a id="resources-backend-reading-05-http-integration-and-failure-核对来源"></a>

#### 核对来源

- [MDN 中文使用 Fetch](https://developer.mozilla.org/zh-CN/docs/Web/API/Fetch_API/Using_Fetch)：响应状态、JSON、credentials、AbortController；fetch收到4xx/5xx并不自动reject。
- [MDN 中文 HTTP Cookie](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/Cookies)：核对host/path与安全属性。
- [Vitest 中文](https://cn.vitest.dev/guide/)：按项目锁定版本查 Node 测试环境/异步；不使用 jsdom 模拟真实数据库或浏览器 Cookie。
- [node-postgres pooling](https://node-postgres.com/features/pooling)：连接释放与 pool.end；只核对资源退出，不另开英文课程。


## 练习与验收

- [B1｜原生 HTTP 的边界与运行机制](#labs-backend-01-node-http-task)
- [B2｜把业务规则变成可测试的 HTTP 契约](#labs-backend-02-api-contract-task)
- [B3｜用真实 PostgreSQL 替换内存，不改业务契约](#labs-backend-03-persistence-task)
- [B4｜成熟会话机制＋每个对象的授权](#labs-backend-04-session-permissions-task)
- [05｜真实 HTTP 联调与交接（W23–24，12–16h）](#labs-backend-05-integration-handoff-task)
- [后端实验：先看机制，再完成同一份业务 API](#labs-backend-readme)

<a id="labs-backend-01-node-http-task"></a>

<a id="labs-backend-01-node-http-task-b1原生-http-的边界与运行机制"></a>

### B1｜原生 HTTP 的边界与运行机制

[实验总览](02-backend.md#labs-backend-readme) · [中文机制说明](02-backend.md#resources-backend-reading-01-node-and-http)

W15–16，12–16 小时：阅读与预测 2h、实现 6–8h、测试与观察 3–4h、复盘 1–2h。这里是有边界的小实验，不写第二套业务 API。

<a id="labs-backend-01-node-http-task-先运行再实现"></a>

#### 先运行，再实现

在仓库根目录加载 Node：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
node labs/backend/01-node-http/tests/server.contract.mjs
```

默认选择 `starter/server.mjs`，初始应失败；501 `NOT_IMPLEMENTED` 是学员核心 TODO，不是参考实现自动回退。实验不用 Express、npm 或 Docker。显式对照：

```bash
LAB_IMPLEMENTATION=solution node labs/backend/01-node-http/tests/server.contract.mjs
node labs/backend/01-node-http/run.mjs starter
```

学员监听 `127.0.0.1:3100`；`run.mjs solution` 监听 3101。测试由工厂创建自己的 loopback 临时端口，并只关闭自己创建的服务器。监听被执行环境禁止时，应报告环境问题；不能把 EPERM 当成逻辑验收通过。该服务器不挂静态目录，不能读取简历或仓库文件。

<a id="labs-backend-01-node-http-task-实现契约"></a>

#### 实现契约

编辑 [starter/server.mjs](../labs/backend/01-node-http/starter/server.mjs)，保留 `createLabServer(options)` 工厂。它不能在 import 时监听端口，不能导入 solution。

| 路由 | 行为与边界 |
| --- | --- |
| `GET /health` | 200 JSON `{ok:true}`，服务端生成 `x-request-id` |
| `POST /echo` | 只收 `application/json` 对象；合法回 `{data:输入对象}` |
| `GET /downstream` | 等待可取消的模拟下游，默认延迟 120ms、期限 40ms |
| `GET /work/io` | 默认等待 100ms，不阻塞事件循环；延迟范围 5–200ms |
| `GET /work/cpu` | 故意同步忙循环默认 40ms，范围 5–120ms；只用于教学 |
| 未知路由/方法 | 404 JSON，无文件浏览能力 |

参数 `delayMs`/`timeoutMs`/`durationMs` 必须验证整数及范围。下游延迟 0–500ms、期限 5–500ms；不可接受负数或无限工作量。统一错误形状 `{error:{code,message,requestId}}`，不能把堆栈和路径传给客户端。实验 504 仅用于模拟下游期限，不擅自改业务 API 的数据库错误语义。

正文限制为 **16×1024 UTF-8 字节**，而非字符串长度。不依赖客户端 `Content-Length`：分块传输也须逐块累计。合法但非对象的 JSON 返回 400 `BAD_INPUT`；语法错 400 `INVALID_JSON`；类型错 415；超限 413。不要先无限收集，再用 `JSON.parse` 证明安全。

用 `options.onObservation(event)` 报告 `health`、`downstream-started`/`downstream-completed`、`deadline-exceeded`/`client-cancelled`、`io-started`/`io-completed`、`cpu-started`/`cpu-completed`。取消/超期观察包含 `pendingTimerCleared:true`，用 requestId 关联观察和响应，不记录请求正文；可追加 `request-finished` 状态记录。测试会观察事件顺序，避免把某次机器耗时当普遍性能数字。

<a id="labs-backend-01-node-http-task-特别需要解释的两个问题"></a>

#### 特别需要解释的两个问题

1. `req.close` 为什么不能直接理解为浏览器取消？现代 Node 的 IncomingMessage 在请求正文完成时也会关闭。监听响应提前关闭时须排除 `res.writableEnded`，并清理 deadline 和监听器。
2. HTTP 超时为什么不自动停掉计算？本实验的计时器支持 AbortSignal，是“合作停止”；同步 CPU、已提交 SQL、密码 KDF 并不因此被强杀。不能承诺取消后所有副作用消失。

<a id="labs-backend-01-node-http-task-验收与记录"></a>

#### 验收与记录

学员入口真实 HTTP 测试通过，至少覆盖合法/非法/多字节/分块 JSON、未知文件路径、正常 GET 不误取消、下游超期、客户端断开、I/O 交错和有界 CPU。先用语言预测健康检查会在哪个事件之前出现，再核对日志。没有浏览器性能基线、QPS 或生产 SLA 要求。

写一段复盘：如何限制内存、谁产生 requestId、哪些工作支持协作取消、为什么 `async` 不等于 CPU 并行。最后再对照 [solution](../labs/backend/01-node-http/solution/server.mjs)；不要以复制参考文件为作业证据。


<a id="labs-backend-02-api-contract-task"></a>

<a id="labs-backend-02-api-contract-task-b2把业务规则变成可测试的-http-契约"></a>

### B2｜把业务规则变成可测试的 HTTP 契约

[实验总览](02-backend.md#labs-backend-readme) · [中文阅读](02-backend.md#resources-backend-reading-02-express-and-contracts) · [业务项目](02-backend.md#projects-researchdesk-backend-readme)

W17–18，12–16 小时：阅读 2h、学员业务与路由 6–8h、测试/契约 3–4h、复盘 1–2h。只演进 ResearchDesk；不再新建“双用户笔记”副本。

<a id="labs-backend-02-api-contract-task-学员工作"></a>

#### 学员工作

按项目 README 完成 `npm ci`。阅读 `openapi.json` 和 `src/contracts/`，实现 `src/learner/` 中本阶段的业务 TODO；共同 schema 与基础设施是工具，不是运行时校验已完成的证据。明确哪些 DTO 属于输入、哪些属于输出，不能把数据库行直接透传。

实现资料列表/详情/创建/局部修改/删除，以及资料笔记的列表、创建、详情、修改和删除。资料 `ownerId` 来自服务端身份；id/时间戳由服务端生成。笔记通过 `documentId` 继承资料权限，不接受客户端重新挂靠另一个资料；带笔记的资料删除返回 409。URL 只保存 http/https 元数据，不抓取远程内容。

本阶段可以用项目明确的内存 repository 与开发身份夹具理解契约，**仅是实验模式**，不能把它写成认证/持久化已完成。最终 B4 模式不得启用身份 stub、不能缺数据库或密钥时自动回退。

输入检查包括：空白标题、过长标题/笔记、未知字段、伪造 `ownerId`、坏 UUID、分页范围、非法 JSON、非 JSON 正文和超过 16KiB。本阶段只支持 limit/offset、使用服务端固定稳定排序，`sort=title` 也作为未知 query 拒绝；若以后开放排序，才从允许字段映射固定 SQL，不能接受任意列名。外部输入不可信；TS 编译通过不能替代这些行为。

<a id="labs-backend-02-api-contract-task-错误链实验"></a>

#### 错误链实验

用项目提供的受控错误夹具分别验证：同步 throw、返回 Promise 的 reject、回调/定时器中的错误主动传给 `next`。Express 5 自动处理的是**返回到路由链的 Promise**；未 return/await 的后台 Promise 与脱离路由栈的 throw 不能偷换成自动安全。

错误处理中间件置于末尾并保留四个参数。每次请求只完成一次；已经发送 headers 后不能再发新 JSON。400/401/403/404/409/413/415/500/503 的意义以项目契约为准；不存在与无权访问资料统一 404，不用错误正文泄露资源存在性。

<a id="labs-backend-02-api-contract-task-运行与验收"></a>

#### 运行与验收

在 `projects/researchdesk/backend` 内用项目 README 给出的 `test:unit`、`test:contract` 检查学员；`test:reference` 和 `test:contract:reference` 仅验证参考。没有真实数据库的检查不能替代 B3/B4。

至少记录正常/空列表/坏参数/未知 ID/冲突删除/内部错误六组行为：状态码、响应字段、requestId、无堆栈、请求确实结束。OpenAPI 文件可解析只证明结构合法，还须让真实响应经运行时输出 schema 校验，测试请求应由同一契约约束。

交付一页说明：中间件顺序、输入/输出边界、错误码选择、为什么 POST/PATCH 不能相信客户端 ownerId。契约以当前锁定依赖实际行为为准，不照抄旧 Express 4 博客。


<a id="labs-backend-03-persistence-task"></a>

<a id="labs-backend-03-persistence-task-b3用真实-postgresql-替换内存不改业务契约"></a>

### B3｜用真实 PostgreSQL 替换内存，不改业务契约

[实验总览](02-backend.md#labs-backend-readme) · [中文阅读](02-backend.md#resources-backend-reading-03-postgres-and-repositories) · [环境](02-backend.md#environments-backend-readme)

W19–20，12–16 小时：SQL/资料 2–3h、repository 6–8h、真实数据库验证 3–4h、复盘 1h。环境制作方提供原生 PostgreSQL；你仍需学会按文档启动、迁移和区分开发/测试目标，不要求 Docker。

<a id="labs-backend-03-persistence-task-先确认目标"></a>

#### 先确认目标

开发是 `127.0.0.1:15432/researchdesk_dev`，测试是 `127.0.0.1:15433/researchdesk_test`。使用项目明确的配置与角色；不要把通用 `DATABASE_URL` 默认为开发再交给测试清理。库文件和本机凭据留在忽略目录，前端、日志和 Markdown 不存真实密码。

按环境与项目 README 操作，不能另用 SQLite 或只 mock `pg.Pool` 冒充这个阶段。禁止为了测试“方便”删除开发集群、复用开发资料或结束占端口的无关进程。

<a id="labs-backend-03-persistence-task-学员工作"></a>

#### 学员工作

仍然编辑同一 [ResearchDesk 后端](02-backend.md#projects-researchdesk-backend-readme) 的 `src/learner/`。以已有契约替换实现：用户唯一名；资料 ownerId/时间戳；笔记外键关联资料。没有企业/组织/共享 workspace 表；这里的个人资料范围就是后续 AI 服务要检查的授权 scope。

实现参数化 SQL 值、受限查询、固定稳定排序的分页、局部更新、带笔记删除冲突。本阶段不开放 sort 参数；以后扩展时，列名不能用 `$1` 参数绑定，必须由白名单映射固定 SQL。涉及用户范围的读取和修改应在 SQL 中带 owner 约束；笔记通过资料 JOIN/受限 INSERT SELECT 授权，不先检查后做无条件写入。

理解版本化迁移：顺序、校验和、已执行记录。已交付的数据库/session 表迁移由制作方提供，不让会话库隐式建表；先阅读再在指定目标运行。不要编辑已应用迁移后假装 schema 一致。`upstream-examples` 中的旧 session 表原件仅用来对照，含旧语法，**不能执行代替迁移**。

需要多个语句保持原子性时，用同一个 pool client `BEGIN/COMMIT/ROLLBACK`，finally 释放。单语句可以 `pool.query`；不能 BEGIN 在一个连接而 UPDATE 在另一个连接。资源异常与客户端放弃不是同一种事：HTTP 断开不证明 SQL 取消、已提交写入不会自动回滚。

<a id="labs-backend-03-persistence-task-验收"></a>

#### 验收

在项目目录执行学员真实 PostgreSQL/HTTP 测试 `test:integration`，显式参考数据库测试 `test:reference:db`。前者是否通过才反映学员 repository；后者只验证教材与环境可解。纯单测、内存模式和 fast 检查不构成数据库验收。

记录五项证据：创建后重启仍可读取；笔记外键拒绝坏 documentId；重复用户名被唯一约束拒绝；删除有笔记资料保持 409；诸如 `' OR 1=1 --` 的值不会扩大授权范围。测试结束连接池/HTTP 服务可退出，数据库 cleanup 在多重 test 目标守卫后只清理自造测试数据。

再故障一次：只让本次测试使用的数据库依赖受控不可用或 statement 超期，API 在有界期限内返回安全错误。不要停止正在用的开发数据库来演示，不能无限挂起、泄露 DSN，或把连接仍在跑 SQL 的 client 无条件放回池中。


<a id="labs-backend-04-session-permissions-task"></a>

<a id="labs-backend-04-session-permissions-task-b4成熟会话机制每个对象的授权"></a>

### B4｜成熟会话机制＋每个对象的授权

[实验总览](02-backend.md#labs-backend-readme) · [中文阅读](02-backend.md#resources-backend-reading-04-session-and-authorization) · [业务项目](02-backend.md#projects-researchdesk-backend-readme)

W21–22，12–16 小时：会话资料 2h、接线阅读/业务授权 5–7h、负向测试 4–5h、复盘 1–2h。不实现注册、找回密码、OAuth、JWT 第二套认证。

<a id="labs-backend-04-session-permissions-task-学员与基础设施边界"></a>

#### 学员与基础设施边界

制作方提供 Passport Local、express-session、PostgreSQL store、密码哈希与 CSRF 接线；你要阅读控制流、把业务调用接在真实身份之后、实现每个资源的对象授权与负向测试。不要自研密码算法，也不能因基础设施共享便直接导入 reference 业务。

两个自造用户 A/B 足够，不建立共享工作区。登录建立服务端身份；客户端 ownerId、用户名查询参数、前端隐藏按钮均不构成权限。资料读/写/删、列表与笔记读/写/删必须限制到当前用户；笔记 owner 由资料继承。无权对象与不存在对象都返回 404。

最终模式缺 PostgreSQL 或 session secret 必须拒绝启动，不回退 MemoryStore/开发身份。用户名错误也走同等哈希成本的安全辅助；密码不 trim/截断、日志不记密码/Cookie/CSRF token/SQL连接串。有限并发的异步 KDF 仍消耗资源，HTTP 放弃不等于 KDF 已停止。

<a id="labs-backend-04-session-permissions-task-浏览器协议"></a>

#### 浏览器协议

读项目真实 `/api/auth/csrf → /api/auth/login → /api/auth/me → /api/auth/logout` 契约。登录前取得 CSRF token，写请求带匹配 token 与允许 Origin；登录会话轮换后使用新 token。登出必须销毁服务端会话，不能只删除浏览器 Cookie 后声称失效。

本地 Cookie 为 HttpOnly、SameSite=Lax、host-only；本地 HTTP 可以 Secure=false，未来 HTTPS 再启用 Secure。SameSite 不代替 CSRF。使用固定 `127.0.0.1` 同源代理，不在 `localhost` 和 `127.0.0.1` 间混用。Cookie 不按端口隔离，学员与参考服务器应有不同 Cookie 名/密钥，明确前端代理到哪一个。

<a id="labs-backend-04-session-permissions-task-必须实际测试"></a>

#### 必须实际测试

执行学员 `test:integration` 与契约检查；参考独立用 `test:reference:db`，不混淆结果。至少覆盖：匿名 401；正确登录；错误密码；登录 SID 轮换；A 不能读取/更改/删除 B 的资料及笔记；伪造 ownerId 不能改变归属；坏/缺 CSRF 或错误 Origin 403；登出后旧 Cookie 401；服务端过期后旧 Cookie 401；重启后有效会话仍能验证。

过期测试只修改专用测试库中的会话期限，不等待半小时，也不把 JavaScript 假时间当 PostgreSQL 时钟已改变。库错误/销毁失败时不能返回虚假的成功登出。保存状态码与脱敏观察，不提交真实 session ID。

用一段话解释认证（是谁）和授权（能做什么）的区别，再追踪一次从 Cookie 到资料 SQL 的真实路径。到 B5 时必须退出内存/stub 模式，所有前端权限行为都由 HTTP 返回验证。


<a id="labs-backend-05-integration-handoff-task"></a>

<a id="labs-backend-05-integration-handoff-task-05真实-http-联调与交接w23241216h"></a>

### 05｜真实 HTTP 联调与交接（W23–24，12–16h）

[后端学习章节](02-backend.md#docs-learning-02-backend) · [后端原生环境](02-backend.md#environments-backend-readme) · [HTTP 入口说明](02-backend.md#projects-researchdesk-frontend-src-integration-readme)

<a id="labs-backend-05-integration-handoff-task-目标与前置"></a>

#### 目标与前置

已完成自己的持久化、成熟会话和对象授权后，再把它们接入隔离的 HTTP 练习入口。只有安装/构建通过或参考测试通过，不等于学员完成。

当前原前端 `src/learner` 仍可能有核心 TODO。本实验不填完它，也不把原 `reference.html` 的 Mock 换成真实 API。新增入口是同一 Vite 工程的两个页面，不增加第二套脚手架：

- `integration.html`：学员骨架，保留核心 TODO。
- `integration-reference.html`：显式参考，有限的会话＋文档/笔记 CRUD，无 AI/摘要。

Node 继续使用仓库固定版本。PostgreSQL 是本仓库的原生本地集群，**不需要 Docker**；首次安装/初始化、角色和迁移按上面的环境说明执行。这里不重复搭建数据库，也不允许回退到 SQLite/MemoryStore 来验收。

<a id="labs-backend-05-integration-handoff-task-启动与模式"></a>

#### 启动与模式

以下命令从仓库根目录运行。每个新 WSL 终端都先加载 nvm 并切换版本。先完成依赖安装与环境初始化；运行说明不代表已完成真实浏览器验收。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/backend-db.sh start dev
```

终端 A：自己的后端（默认 3000）；核心 TODO 未完成时接口失败是预期信号：

```bash
APP_ORIGIN=http://127.0.0.1:5173 npm --prefix projects/researchdesk/backend run dev
```

终端 B：自己的前端，默认代理学员 3000：

```bash
npm --prefix projects/researchdesk/frontend run dev
```

访问 `http://127.0.0.1:5173/integration.html`。先在 `src/integration/learner/exercises.ts` 实现任务，再连接自己的组件；页面初始按钮禁用、没有自动业务请求，不能标记联调完成。

需要观察独立参考时，先用 Ctrl+C 停止自己启动的对应服务。在终端 A 启动参考后台：

```bash
APP_ORIGIN=http://127.0.0.1:5173 npm --prefix projects/researchdesk/backend run dev:reference
```

终端 B 启动显式参考代理：

```bash
VITE_BACKEND_MODE=reference npm --prefix projects/researchdesk/frontend run dev
```

访问 `http://127.0.0.1:5173/integration-reference.html`。参考后台为 3001；页面名称不会自动改变代理。VITE_BACKEND_MODE 只接受 learner/reference，不接受任意远程地址。两账号为公开合成 `alice/bob`，教学密码 `LearningOnly-2026!`，若已在私有配置改过种子密码，按自己的配置操作；不要使用真实账号密码。

4173 preview 的 APP_ORIGIN 必须精确匹配 4173，build 与 preview 都显式选同一后台模式。先停止自己启动的 5173 后端，在终端 A、仓库根目录按 4173 重启：

```bash
APP_ORIGIN=http://127.0.0.1:4173 npm --prefix projects/researchdesk/backend run dev:reference
```

终端 B、前端项目目录执行：

```bash
VITE_BACKEND_MODE=reference npm run build
VITE_BACKEND_MODE=reference npm run preview
```

浏览器用 `http://127.0.0.1:4173/integration-reference.html`。不要混用 localhost、127.0.0.1、任意端口，不因 build 成功就假称 preview 代理可用。

<a id="labs-backend-05-integration-handoff-task-学员任务"></a>

#### 学员任务

1. 读 `src/api/http/contracts.ts`：HTTP 文档有 ownerId/时间字段；旧 Mock 类型不等于完整业务契约。将分页 DTO 显式适配到组件，不用 `as` 信任外部 JSON。
2. 实现 token → login/me → 列表/详情；401 清理身份和用户数据，403 不自动重放写入。token 只留当前运行内存，密码不写 localStorage，不在日志输出 Cookie/token。
3. 实现文档和笔记 create/patch/delete。只发送允许的业务字段；ownerId、ID、时间由服务端生成。含笔记文档删除返回 409，先明确删除笔记，不能偷偷级联。
4. 用请求代次和 AbortController 处理身份切换、取消、卸载和迟到结果。A 的旧响应不能进入 B 的页面；停止等待不等于撤销数据库写入。
5. 映射 HTTP 状态、JSON/schema、204、HTML 回退与 requestId。写请求网络失败/取消/超时可能已经提交，提示结果未确认，先重新读取，不自动重复提交。
6. 补自己的交互测试与 API 测试，演示一次浏览器→requestId→脱敏服务端日志的故障定位。

HTTP adapter 属于共同基础设施，可使用；参考 UI 不得作为学员自动回退或导入即通关。`src/integration/reference` 不从原 learner 导入业务答案。

<a id="labs-backend-05-integration-handoff-task-自动验证分栏"></a>

#### 自动验证分栏

前端项目目录：

```bash
npm run typecheck
npm run test:reference
npm run test:integration
npm run build
```

`test:integration` 验证 HTTP 数据层和有限参考 UI，使用可控假响应，不访问真实网络；不是学员 TODO 完成证明，也不是浏览器 Cookie/真实数据库验收。原 `test:reference` 仍是 Mock 机制参考范围。新增学员测试写进自己的明确入口，不能用参考绿色结果代替。

后端学员完成后在后端项目运行 `npm run check`；观察参考时用 `npm run check:reference`。真实数据库测试缺环境必须明确失败，不静默跳过。测试只使用已确认的 test 集群，不用 dev 数据；清理命令的影响与保护见环境说明。

<a id="labs-backend-05-integration-handoff-task-必须实际执行的人工检查"></a>

#### 必须实际执行的人工检查

在自己的学员实现与专用练习数据上完成以下清单。记录浏览器版本、URL、模式和观察结果；没有执行的项保持未勾选，公共参考测试不会替你完成它们。

- [ ] 登录 alice，读取 me 与资料：Network 请求走同源 `/api`，Cookie 属性正确；观察 SID/token 轮换但不记录完整值。
- [ ] 新建并修改自己的临时资料与笔记：201/200，正文按纯文本显示，刷新后仍在。
- [ ] 尝试删除含笔记资料：收到 409 和可解释提示，没有自动重试。
- [ ] 删除该笔记再删除指定临时资料：204 不触发 JSON 解析错误，只删除自己的练习对象。
- [ ] 退出 alice，再登录 bob：不显示 alice 的资料、草稿或迟到响应；对照一次 A 慢/B 快的身份切换。
- [ ] 保留自造笔记，刷新页面并重启自己的 API：真实 PG 数据仍在；会话未到期时可以恢复身份。
- [ ] 停止自己的 API 后刷新，再恢复：有限失败提示清晰，恢复后能重新读取。
- [ ] 使用已构建的 4173 预览并核对匹配的 `APP_ORIGIN`：登录、写操作和 Cookie 行为正常。
- [ ] 停止等待一次写操作：显示结果未确认，重新读取核对，不承诺回滚，也不自动重放写入。

不要结束他人进程。DevTools Offline、页面返回 404/SPA 200 不能单独证明应用“不访问外网”；检查真实 Network 请求目标及静态资源，本练习不用 CDN、远程字体或模型。自动假响应测试不能证明浏览器 Cookie 或 PG 重启行为。

<a id="labs-backend-05-integration-handoff-task-交接"></a>

#### 交接

记录准确日期、浏览器/Node/npm/PG 版本、URL、后台模式、命令与脱敏 requestId。参考对照、自己的实现与真实浏览器检查分别填写；未执行保持待执行。

用 Ctrl+C 停止自己启动的 API/前端。再按环境说明停止本项目 dev/test 集群，保留开发数据，不递归删除 `.local`，不清空开发表。不从仓库根目录启动静态服务器，那里包含私人简历。


<a id="labs-backend-readme"></a>

<a id="labs-backend-readme-后端实验先看机制再完成同一份业务-api"></a>

### 后端实验：先看机制，再完成同一份业务 API

[学习路线](verification.md) · [资料入口](02-backend.md#resources-backend-readme) · [后端章节](02-backend.md#docs-learning-02-backend)

W15–24，共五个双周，每双周 12–16 小时；阅读、练习、测试与复盘合计 60–80 小时。环境和参考制作不占成新的第十一周，首次操作环境仍计入你的学习时间。已有 Python/C++/Agent 基础无需重学。

| 阶段 | 学员入口 | 主要产物 |
| --- | --- | --- |
| B1 / W15–16 | [原生 Node HTTP](02-backend.md#labs-backend-01-node-http-task) | 有限正文、JSON、I/O 与 CPU、期限和协作取消 |
| B2 / W17–18 | [API 契约](02-backend.md#labs-backend-02-api-contract-task) | ResearchDesk 同一业务 API 的校验、路由和错误 |
| B3 / W19–20 | [真实持久化](02-backend.md#labs-backend-03-persistence-task) | PostgreSQL repository、约束和重启记录 |
| B4 / W21–22 | [会话与对象权限](02-backend.md#labs-backend-04-session-permissions-task) | 双用户登录、持久会话和越权负向测试 |
| B5 / W23–24 | [真实前后端联调](02-backend.md#labs-backend-05-integration-handoff-task) | 浏览器真实 HTTP、故障恢复与交接 |

B1 只需仓库 `.nvmrc` 对应 Node，不需 npm 依赖。B2–B5 只使用 [ResearchDesk 后端](#projects-researchdesk-backend-readme)；先按该节运行说明执行 `npm ci`，不在各实验下重复安装框架或另建 CRUD。数据库按 [本地环境说明](#environments-backend-readme) 使用原生 PostgreSQL，开发 15432、测试 15433，不能把 SQLite 或 Mock 当作 PostgreSQL 已通过。

默认运行学员代码，核心 TODO 未完成时测试应失败。`solution`/`reference` 必须显式选择，它们证明任务可解，不证明你已完成。共同提供的会话库接线、输入 schema、安全哈希辅助和夹具不属于参考业务答案；学员仍须实现自己的查询、更新和对象权限。

完成标准：不仅“页面能打开”，还应能解释一次错误请求如何结束、一个 SQL 连接如何释放、另一个用户为什么拿不到资料。记录实际命令和结果，不补造浏览器、吞吐量或安全测试证据。


## 项目实现与联调

- [ResearchDesk 后端学习包](#projects-researchdesk-backend-readme)
- [独立 HTTP 联调入口](#projects-researchdesk-frontend-src-integration-readme)

<a id="projects-researchdesk-backend-readme"></a>

<a id="projects-researchdesk-backend-readme-researchdesk-后端学习包"></a>

### ResearchDesk 后端学习包

[后端任务入口](02-backend.md#labs-backend-readme) · [中文本地资料](02-backend.md#resources-backend-readme) · [原生数据库环境](02-backend.md#environments-backend-readme) · [实施与进度](02-backend.md) · [验收证据](verification.md)

普通业务 API：Document/Note CRUD、两个预建账号、持久会话与个人资料授权。**不需要 Docker，不接真实 AI。** 默认是学员骨架，核心 TODO 未完成；参考只能显式选择，参考检查通过不等于学员通关。

03 的数据库/缓存/并发学习包已追加到同一工程。新 `/api/data/v1`、原生 Redis、任务与六入口前端的运行方法见 [数据章节运行手册](03-data-and-concurrency.md#projects-researchdesk-backend-src-data-readme)，验收见 [数据记录](verification.md)。旧命令不自动启用数据扩展，也不要求 Redis；下文继续描述 B0–B5。

<a id="projects-researchdesk-backend-readme-环境与安装"></a>

#### 环境与安装

从仓库根目录执行。Node 使用现有 nvm；Python 保留已有 Conda 工具环境，但后端不依赖 Python。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
npm --prefix projects/researchdesk/backend ci --ignore-scripts
bash scripts/install-backend-postgres.sh
bash scripts/backend-db.sh init dev
bash scripts/backend-db.sh init test
npm --prefix projects/researchdesk/backend run db:migrate -- --target dev
npm --prefix projects/researchdesk/backend run db:seed -- --target dev
npm --prefix projects/researchdesk/backend run db:migrate -- --target test
npm --prefix projects/researchdesk/backend run db:seed -- --target test
bash scripts/check-backend-env.sh
```

本机已制作并验证上述原生 PG 环境；换机仍需实际执行。安装脚本只使用仓库 `.local/backend/`，没有 sudo/apt/Windows 系统变更；源码、工具和数据目录被忽略，不是需要提交的学习代码。脚本不会删除已有目录重建；缺编译工具、摘要不符或错误集群标记会拒绝。详细来源、关闭的 ICU/zlib/Readline/SSL 能力及权限见环境 README。

后续重新开启 WSL 时，先 `bash scripts/backend-db.sh start dev`；测试时再 start test。不会创建系统开机服务，也不需要安装 Docker Desktop。命令若受执行环境的本机端口/进程限制，应获得对应权限，不以更改监听地址绕过。

<a id="projects-researchdesk-backend-readme-运行模式"></a>

#### 运行模式

后端项目目录内运行：

```bash
npm run dev:memory
npm run dev:memory:reference
```

这两个命令是 B2 的显式内存/开发身份模式，用 MemoryStore，不能作为 B4 的认证或持久化验收。用户名 dev-stub；写请求仍需同源 Origin 与 CSRF token。每次启动内存资料丢失是教学预期。

进入真实 PG：

```bash
npm run dev
npm run dev:reference
```

两条命令择一启动。学员在 `127.0.0.1:3000`，参考在 `127.0.0.1:3001`；默认读取忽略的 `environments/backend/.env.dev`，配置缺失或数据库/迁移不符时不回退。公开合成账号 alice/bob，教学密码 **LearningOnly-2026!**；仅本地，不可用于真实账号或公开部署。

联调参考在另一终端的前端目录运行：

```bash
VITE_BACKEND_MODE=reference npm run dev
```

打开 `http://127.0.0.1:5173/integration-reference.html`。学员使用默认前端代理与 `/integration.html`；原 `/index.html` 和 `/reference.html` 学习入口不变。

预览须将后端来源明确设为4173：后端目录运行 `APP_ORIGIN=http://127.0.0.1:4173 npm run dev:reference`，前端目录执行 `VITE_BACKEND_MODE=reference npm run build` 后执行 `VITE_BACKEND_MODE=reference npm run preview`。页面名不会自动改变代理目标；不要混用 localhost 和127.0.0.1。

<a id="projects-researchdesk-backend-readme-代码与学员任务"></a>

#### 代码与学员任务

- `src/contracts`：Zod 输入/DTO schema 与 repository 合同，和前端的外部 JSON 是独立信任边界。
- `src/app.ts`：可注入存储的 Express 工厂、成熟会话/CSRF 接线、认证与 HTTP 基础设施，不在导入时监听端口。
- `src/server.ts`：显式 learner/reference、memory/pg；监听与有限关闭，只操作自己的进程。
- `src/learner/repository.ts`：B2 内存 CRUD、B3 参数化 SQL、B4 身份与每条 SQL 的对象授权 TODO。构造器注入 owned pool；不能另读通用 DSN 或自动导入 reference。
- `src/reference`：完整内存/PG 业务对照。仅完成自己的练习后比较，不能拿默认入口悄悄切参考来通关。
- `src/infrastructure`：现成安全哈希辅助、数据库有界等待、迁移与显式目标 CLI。不要为练习重写密码算法。
- `migrations`：版本化 SQL；Note 继承 Document 归属，含笔记的资料删除409/RESTRICT，不默认级联丢数据。

开发/测试不同集群、角色和凭据。用户ID只来自认证上下文；ownerId/ID/时间等伪造输入拒绝。接口见 [OpenAPI 3.0.3](../projects/researchdesk/backend/openapi.json)，错误统一 `{error:{code,message,requestId}}`。501/LEARNER_TODO 只表示学员未实现，不是生产 API 完成。

HTTP body最多16KiB，title最多120、note最多2000、content最多8000个JS UTF-16 code units；密码以UTF-8字节计。数据库约束用字符口径且content防御上限较宽（100000），不是和API校验完全等价。不要删掉应用校验，以数据库约束代替全部接口合同。

登录生成新 SID/token；HttpOnly/SameSite Cookie、本地HTTP Secure=false，所有写操作检查完整Origin及CSRF，logout/DELETE无body。密钥按模式使用标准HMAC派生，学员/参考的Cookie名与签名密钥不同。当前 store 禁用定期 prune，过期查询仍立即拒绝；测试重置清理过期测试行，后续可增加有界垃圾回收。

<a id="projects-researchdesk-backend-readme-测试与完成状态"></a>

#### 测试与完成状态

后端目录内：

| 命令 | 范围 |
| --- | --- |
| npm run typecheck / npm run build | 严格类型与编译；不证明业务完成 |
| npm run test:unit | 基础设施＋学员内存作业；初始核心作业故意失败 |
| npm run test:reference | 密码/schema与参考内存HTTP，当前12项 |
| npm run test:integration | 学员自己的完整20类真实PG/HTTP合同；初始TODO失败 |
| npm run test:reference:db | 同一完整合同选择参考；当前20项，无跳过 |
| npm run test:contract / test:contract:reference | OpenAPI结构＋对应模式真实HTTP代表样例，不是仅解析规范 |
| npm run check / check:reference | 对应模式类型、单元、真实数据库、契约和构建综合检查 |
| npm run check:reference:fast | 不用数据库的快速子集，不能代替完整交付 |

真实数据库测试直接读取 `.env.test`，缺配置/DB 时失败，不静默跳过。`tests/integration` 的两种实现独立校验已迁移 test 目标，自造随机账号与对象并精确清理，不 reset、不依赖先跑参考留下的数据。`test:contract` 仍需教学账号 seed；显式 `db:test-reset` 会删除**专用测试库**课程记录，不能与保留数据的集成检查混淆。只在确认影响后执行对应命令，勿往测试库存放要保留的资料。

仓库根目录的其他检查：

```bash
LAB_IMPLEMENTATION=solution node labs/backend/01-node-http/tests/server.contract.mjs
node scripts/backend-package.test.mjs
node scripts/backend-http-smoke.mjs
```

原生实验默认starter初始红，solution才是参考。交付检查验证文件/许可/边界及原生参考。HTTP smoke 需先构建前后端，使用专用test库的现有种子、自建API/Vite子进程，核验真实重启、持久资料/会话和5173/4173代理；会删除它自己新建的一条合成资料，不清理开发记录。

前端 `npm run test:integration` 是32项可控假HTTP/参考交互检查，不等于真实浏览器。真实 Cookie、布局、键盘和 Network 按 [人工清单](#labs-backend-05-integration-handoff-task-必须实际执行的人工检查)逐项验证；记录自己的结果，不复用参考或他人反馈作为个人验收。

<a id="projects-researchdesk-backend-readme-安全停止与限制"></a>

#### 安全停止与限制

先在 API/前端自己的终端 Ctrl+C，再运行 `bash scripts/backend-db.sh stop dev` 和 `stop test`（需要哪套就停哪套）。数据保留，重开用start；不使用killall、prune或删除目录。测试库清理只有 `db:test-reset -- --target test` 且必须migrator与标记匹配。

本章练习限定为本地资料/笔记 API，不实现注册、真实 AI、SSE、HTTPS、公网或完整浏览器 E2E；后续数据、AI 和交付能力各有独立章节，不把本章通过扩展为生产认证。B0–B5 不启用队列，03 的数据扩展另见 [数据手册](03-data-and-concurrency.md)。写请求超时/取消可能已提交，前端显示结果未确认并重新读取，不自动重放；绝不承诺 abort 等于回滚。项目日志只记录脱敏请求 ID、方法、状态、耗时和错误类别。


<a id="projects-researchdesk-frontend-src-integration-readme"></a>

<a id="projects-researchdesk-frontend-src-integration-readme-独立-http-联调入口"></a>

### 独立 HTTP 联调入口

本目录不完成原 `src/learner` 的 TODO，也不把 Mock 参考实验改为真实后端。

- `/integration.html`：明确保留核心 TODO 的学员练习壳子。
- `/integration-reference.html`：可显式选择的有限 HTTP 参考；无 AI/摘要。
- `src/api/http/`：同源请求、手写运行时 DTO 校验、CSRF 与错误适配，共同基础设施。

从前端项目目录运行，默认代理学员后台 `127.0.0.1:3000`：`npm run dev`。
独立参考后台 `127.0.0.1:3001` 要用 `VITE_BACKEND_MODE=reference npm run dev`，再打开 `http://127.0.0.1:5173/integration-reference.html`。页面名称不会自动改变代理。

preview 同样需要显式后台模式：先 `VITE_BACKEND_MODE=reference npm run build`，再 `VITE_BACKEND_MODE=reference npm run preview`；后台 `APP_ORIGIN` 要从 5173 改为精确的 4173。不要混用 localhost/127.0.0.1，也不要把构建成功当成真实代理验收。

`npm run test:integration` 仅验证新增 HTTP 数据层与独立参考交互（可控假响应、无真实网络），不证明学员 TODO 已完成、数据库运行或浏览器 Cookie 行为。原 `test:reference` 与原默认作业测试保持自己的范围。

自动测试：`npm run typecheck`、`npm run test:reference`、`npm run test:integration`、`npm run build`。原学员 TODO 测试仍可能失败，不用参考来兜底。

人工检查必须实际执行并记录：登录/token/SID 轮换，文档和笔记创建/修改/删除，含笔记文档的 409，退出 A 再登录 B，刷新页面与 API 重启后数据保留，Cookie/Network 与故障恢复。写请求取消或网络失败可能已经提交；停止等待不是撤销，不自动重放，先重新读取确认。

参考页只操作当前登录用户的练习数据。删除按钮是真实删除单个对象；不要输入需要保留的真实资料。密码仅留在当前提交过程，不保存在浏览器存储，CSRF token 不展示或记录。
