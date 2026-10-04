# 学习资料、来源与许可

[学习入口](../README.md) · [验证范围](verification.md) · [资料许可](sources.md)

本手册集中登记中文学习资料、固定下载版本、来源与许可。原创讲义位于各章“中文机制讲义”部分；上游原文和完整许可仍与固定源码放在一起。仓库自编的来源导航已同步到新手册，原文、哈希清单和许可未改动。

本仓库原创代码、中文讲义、练习与工具默认采用根目录 [MIT License](../LICENSE)，版权署名为 `2026 TossherO and contributors`；标准条款可对照 [Open Source Initiative 原文](https://opensource.org/license/mit)。已有单独声明的内容优先遵循其原有许可：例如 AI 合成语料、评测用例和跨语言协议夹具继续按 CC0-1.0 提供，第三方快照、摘录及改编部分遵循各自许可，不因根目录 MIT 而重新授权。安装依赖也沿用各自许可证，不能从本仓库的许可推定依赖或上游网页全文的许可。

本地摘选中的 All-in-RAG 教材采用 CC BY-NC-SA 4.0，**不是 MIT**。不得默认用于商业产品再分发；商业使用需要另行获得适当授权。原件、完整许可和逐文件哈希仍保存在上游目录。

## 目录

- [资料原件与许可](#资料原件与许可)

## 资料原件与许可

- [AI 环境来源与锁](#environments-ai-sources)
- [原生 PostgreSQL 构建来源](#environments-backend-sources)
- [数据环境来源与固定构建](#environments-data-sources)
- [固定工具来源与许可](#environments-ops-sources)
- [来源、版本与中文阅读选择](#resources-ai-sources)
- [来源、版本与版权策略](#resources-backend-sources)
- [第六章来源与许可](#resources-capstone-sources)
- [来源与许可界限](#resources-data-sources)
- [前端本地内容：来源、版本与许可清单](#resources-frontend-sources)
- [来源、语言与再分发边界](#resources-ops-sources)

<a id="environments-ai-sources"></a>

<a id="environments-ai-sources-ai-环境来源与锁"></a>

### AI 环境来源与锁

核对日期：2026-10-03。版本来自实际安装元数据与固定来源，不使用 star 数作为正确性证据。

- [Conda 环境管理](https://docs.conda.io/projects/conda/en/latest/user-guide/tasks/manage-environments.html)：独立 prefix 与 explicit 原生包导出；仓库已使用 Conda25.11.1。
- [uv requirements 编译](https://docs.astral.sh/uv/pip/compile/)：`requirements.in` → 带 SHA256 的完整传递锁；工具 uv0.11.29。
- [FastAPI 中文 lifespan](https://fastapi.tiangolo.com/zh/advanced/events/)：启动/关闭资源归属。本地实现没有安装教程的全部依赖。
- [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence)、[interrupt](https://docs.langchain.com/oss/python/langgraph/interrupts)：持久图与暂停恢复。文档的 memory 示例不等于跨进程可靠性；本包另有真实 PG 测试。
- [checkpoint-postgres 官方源码](https://github.com/langchain-ai/langgraph/tree/main/libs/checkpoint-postgres)：固定安装3.1.2上的单连接保护包装；升级前须重新跑 SQL/partial-write/cancel barriers。
- [pgvector 官方项目](https://github.com/pgvector/pgvector)：v0.8.7，commit `f37c13f68b57d2c3472b2214fbcff699d6d34876`；下载该 commit tarball 的 SHA256 为 `83d673c3b287cddbf3879f86215f043f2c2b56c69d37b2a77504910db1ed6e56`。源码许可证保留在忽略的 `.local/ai/pgvector-<commit>/LICENSE`；不是复制到原创代码后移除许可证。

Python 锁覆盖54个分发，原生 Conda快照覆盖28个原生包。下载/构建物在 `.local`，公共规格和锁在此目录。中文教程本地摘选的独立来源与完整许可证另见 [resources/ai](04-ai-engineering.md#resources-ai-readme)；不混淆代码许可与教程的非商业许可。


<a id="environments-backend-sources"></a>

<a id="environments-backend-sources-原生-postgresql-构建来源"></a>

### 原生 PostgreSQL 构建来源

核验日期：2026-10-03。归档、源码、构建目录、工具和 pgdata 都位于忽略的 `.local/backend/`；没有写入 `/usr`、系统服务或 Conda。归档保留上游许可原件，学习仓库不重新许可第三方源码。

| 软件 | 官方下载 | 固定 SHA-256 | 核验依据 |
| --- | --- | --- | --- |
| PostgreSQL 18.6 | [官方 tar.bz2](https://ftp.postgresql.org/pub/source/v18.6/postgresql-18.6.tar.bz2) | `555610c24d53e4316da5b7d3fc25c279d96856d5e0e23ee308c328c5fa881d9f` | 与同目录官方 `.sha256` 相同；PostgreSQL License |
| GNU M4 1.4.20 | [GNU tar.xz](https://ftp.gnu.org/gnu/m4/m4-1.4.20.tar.xz) | `e236ea3a1ccf5f6c270b1c4bb60726f371fa49459a8eaaebc90b216b328daf2b` | [维护者发布公告](https://lists.gnu.org/archive/html/m4-announce/2025-05/msg00000.html)；GPL |
| GNU Bison 3.8.2 | [GNU tar.xz](https://ftp.gnu.org/gnu/bison/bison-3.8.2.tar.xz) | `9bba0214ccf7f1079c5d59210045227bcf619519840ebfa80cd3849cff5a5bf2` | [维护者公告](https://lists.gnu.org/archive/html/bug-bison/2021-09/msg00056.html)的 base64 SHA-256 转为 hex；GPL |
| Flex 2.6.4 | [维护者 release tar.gz](https://github.com/westes/flex/releases/download/v2.6.4/flex-2.6.4.tar.gz) | `e87aae032bf07c26f85ac0ed3250998c37621d95f8bd748b31f15b33c45ee995` | 官方 HTTPS 发布归档的本次本地摘要，安装脚本固定后每次复核；GitHub 旧资产 digest 为 null，**未进行 GPG 签名验证，不把本地摘要称为发布者独立认证**；BSD 类许可见源码 COPYING |

构建要求以 [PostgreSQL 18 官方说明](https://www.postgresql.org/docs/18/install-requirements.html) 校对。运行时版本18.6；prefix 为本仓库绝对路径下的 `.local/backend/postgresql-18.6`，构建工具 prefix 为 `.local/backend/tools`，原始归档为 `.local/backend/downloads`。不自动追最新版或升级已有数据目录。

本机 GCC 9.4.0、GNU Make 4.2.1；缺 M4/Bison/Flex 时分别在上述 prefix 编译。tar 解压曾使用已有 PATH 中的 xz/bzip2（来自现有 Conda 安装），没有创建/修改 Conda 环境或通过 Conda 安装 PostgreSQL。


<a id="environments-data-sources"></a>

<a id="environments-data-sources-数据环境来源与固定构建"></a>

### 数据环境来源与固定构建

核验日期：2026-10-03。这里记录原生工具，不把“源码编译通过”写成上游测试通过。

| 项目 | 固定来源 / 核验 |
| --- | --- |
| Redis | [官方7.2.14安全发布](https://github.com/redis/redis/releases/tag/7.2.14)，2026-05-05 |
| 归档 | `https://download.redis.io/releases/redis-7.2.14.tar.gz` |
| SHA-256 | `21326da3f66c0aead4c8204c0ac52ff905337a77cadd169f75ac22835ea30025` |
| 摘要来源 | [redis-hashes固定commit](https://github.com/redis/redis-hashes/blob/1ae1e93d5c6234bb991f2dd74e6f89abaeb6ba11/README)，按归档名核对 |
| 许可证 | [7.2.14 COPYING](https://github.com/redis/redis/blob/7.2.14/COPYING)，BSD-3-Clause；归档内保留原件 |
| 支持情况 | [Redis Open Source版本管理](https://redis.io/docs/latest/operate/oss_and_stack/install/version-mgmt/)核验时7.2为Extended/GA、EOL 2029-12-01；不混用Redis Software企业版的7.2生命周期 |
| 构建 | `make -j4 MALLOC=libc REDIS_CFLAGS='' REDIS_LDFLAGS=''`，`make PREFIX=<repo>/.local/data/redis-7.2.14 install` |
| 安全配置 | [ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)、[持久化](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) |

源码和构建产物只在忽略的`.local/data/`，未修改上游源码。安装固定补丁，不自动升级、不使用redis-stable；需要更新时重新核对补丁、摘要、许可与测试。

缓存无持久化、64MiB/allkeys-lru；队列64MiB/noeviction、AOF everysec。AOF不能保证任何中断下零丢失，PostgreSQL中的任务与对账仍是业务事实。仅绑定127.0.0.1，未配置TLS，不能暴露公网。这是学习环境，不是生产部署模板。


<a id="environments-ops-sources"></a>

<a id="environments-ops-sources-固定工具来源与许可"></a>

### 固定工具来源与许可

版本核对日2026-10-04；实际下载/安装/浏览器验收分别记录，不从版本候选推断已完成。完整hash见 [tools.lock.json](../environments/ops/tools.lock.json)。

| 工具 | 固定来源 | 许可和限制 |
| --- | --- | --- |
| Playwright1.63.0 | [官方release](https://github.com/microsoft/playwright/releases/tag/v1.63.0)、独立e2e package-lock中的npm integrity | [软件Apache2.0](https://github.com/microsoft/playwright/blob/v1.63.0/LICENSE)；文档CCBY4.0/代码MIT另外区分。npm仅私有客户端，不全局安装 |
| WindowsNode24.21.0 x64 ZIP | [固定ZIP](https://nodejs.org/dist/v24.21.0/node-v24.21.0-win-x64.zip)、[官方SHASUMS256](https://nodejs.org/dist/v24.21.0/SHASUMS256.txt) | MIT与archive/LICENSE内第三方声明。先校验ZIP与node.exe SHA，仅仓库.local/ops/windows-node；不MSI、不改系统PATH/用户profile |
| Caddy2.11.7 linuxamd64 | [固定release](https://github.com/caddyserver/caddy/releases/tag/v2.11.7)、[资产](https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_linux_amd64.tar.gz)、[checksums](https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_checksums.txt) | [软件Apache2.0](https://github.com/caddyserver/caddy/blob/v2.11.7/LICENSE)，不表示官网文字同许可；无systemd/system service安装 |
| Edge现有Windows稳定版 | 系统ProgramFiles固定位置，`channel: msedge` | 浏览器专有软件，未再分发/未安装；版本会变，运行时记录，不伪造固定browser revision |

Playwright1.63.0官方支持Windows11+/Server2019+、Ubuntu22.04/24.04/26.04、Debian12/13；本机Ubuntu20.04拒绝Linuxbrowser。此学习客户端只支持Windows11 x64和上述Linux x64，不自动适配Server/ARM/Mac。WindowsNode本身可支持更早Windows，不会降低Playwright门禁。[平台要求](https://playwright.dev/docs/intro#system-requirements)、[NodeBUILDING](https://github.com/nodejs/node/blob/v24.21.0/BUILDING.md)。

现有Edge不能执行`playwright install msedge`（会写全局）；Linux不自动sudo/apt、不给--no-sandbox、不装老版本掩盖兼容。未来CI匹配Chromium的系统依赖只在明确临时runner上安装，不把浏览器库license当浏览器/第三方全部许可。[浏览器安装合同](https://playwright.dev/docs/browsers)。中文资料归档许可另见 [resources](sources.md#resources-ops-sources)。


<a id="resources-ai-sources"></a>

<a id="resources-ai-sources-来源版本与中文阅读选择"></a>

### 来源、版本与中文阅读选择

核验日期：2026-10-03。本地讲义是根据本项目边界独立编写的机制解释，不是对整篇教程的翻译或替换；上游原件单独保存，不执行其中示例或安装教程依赖。

| 来源 | 用途与限定阅读 | 本地化方式 / 注意 |
| --- | --- | --- |
| [All-in-RAG](https://github.com/datawhalechina/all-in-rag) | 分块、格式化生成、系统评估 | 仅3篇中文原件，完整commit `cec956e80ae28d6c0ca84c9d39dddcf61ad633fd`，见manifest；CC BY-NC-SA4.0，商业发布需另行处理 |
| [FastAPI中文请求体](https://fastapi.tiangolo.com/zh/tutorial/body/) / [响应模型](https://fastapi.tiangolo.com/zh/tutorial/response-model/) / [lifespan](https://fastapi.tiangolo.com/zh/advanced/events/) | Python API schema、资源生命周期 | 保留链接，用原创例子讲解；部分中文为人类引导AI翻译，按固定依赖实测API |
| [Pydantic strict mode](https://docs.pydantic.dev/latest/concepts/strict_mode/) | 未知字段、bool/int、强制转换 | 英文原文校对，项目请求与模型结果分别严格校验 |
| [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) / [interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts) | 持久化和暂停恢复 | 原创中文说明；恢复可能从节点头重执行，不承诺模型exactly-once |
| [checkpoint-postgres实现](https://github.com/langchain-ai/langgraph/tree/main/libs/checkpoint-postgres) | 同连接锁与写边界 | 阅读实际安装版本源码，Node业务状态与checkpoint不能互相代替 |
| [pgvector](https://github.com/pgvector/pgvector) | exact距离和原生PG扩展 | 不要求ANN；扩展实际测试与标准库回退分开记证据 |
| [MDN中文SSE](https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events/Using_server-sent_events) / [WHATWG](https://html.spec.whatwg.org/multipage/server-sent-events.html) | 同源Cookie、事件字段、主动close | 原创协议例子；浏览器退订不等于取消业务任务 |
| [OWASP简中2025指南](https://genai.owasp.org/download/46125/?tmstv=1741814490) / [防注入参考](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) | 注入、过度代理、不安全输出、资源预算 | 本地合成恶意文档；不声称prompt能消灭注入 |
| [Langfuse中文概览](https://langfuse.com/cn) | 观察和评测术语 | 中文概览不是完整中文SDK教程，本章不连接Cloud或自托管 |

完整下载字节、许可与哈希在 [上游manifest](../resources/ai/upstream/manifest.json)，本地检查：

```bash
node resources/ai/upstream/verify.mjs
```

原件中的相对图像、旧依赖或外部API示例保持上游原样，不能把它们当本仓库可运行入口。需要的机制由讲义和 `projects/researchdesk/ai-service` 本地代码承接。


<a id="resources-backend-sources"></a>

<a id="resources-backend-sources-来源版本与版权策略"></a>

### 来源、版本与版权策略

[中文资料入口](02-backend.md#resources-backend-readme)

核验/获取日期：2026-10-03。章内中文讲义为本仓库原创解释；上游章节只选与实验有关的段落，不下载整站或完整课程。下列“链接”不表示本地全文存在，也不推定站点翻译可以随意复制。

<a id="resources-backend-sources-本地精选原件"></a>

#### 本地精选原件

| 本地文件 | 上游/固定提交 | 许可与处理 |
| --- | --- | --- |
| [Express 错误处理节选](../resources/backend/upstream-examples/express/error-handling-excerpt.md) | `expressjs/expressjs.com`：`5958687c3c69a02faea1694cd611c99c3fd7d7e7`；`src/content/docs/zh-cn/5x/guide/error-handling.mdx` | 文档 CC BY 4.0，不是 Express 库 MIT；节选两段、删除站点元数据，文件内保留作者群体、精确源URL、许可和修改声明 |
| [connect-pg-simple 表定义](../resources/backend/upstream-examples/connect-pg-simple/table.sql) | `voxpelli/node-connect-pg-simple`：`c46daef6d06d257a0fb946ad90b9fb9a652bbe90`；`table.sql` | 原件未适配、保留 [MIT LICENSE](../resources/backend/upstream-examples/connect-pg-simple/LICENSE)；其旧 OIDS 语法不能用作现代 PG 迁移，另见 [说明](../resources/backend/upstream-examples/connect-pg-simple/README.md) |

文件 SHA-256 与上游地址见 [快照清单](../resources/backend/upstream-examples/manifest.json)，制作检查会比对本地哈希。快照不是“当前最新全文”；更新时先核验新提交、许可、API差异和实际测试，不自动跟主分支替换。

<a id="resources-backend-sources-阅读链接中文优先按需校对"></a>

#### 阅读链接：中文优先，按需校对

| 来源 | 精选范围 | 本地策略/注意 |
| --- | --- | --- |
| [Node.js 中文网 HTTP](https://nodejs.cn/learn/http/anatomy-of-an-http-transaction) / [事件循环](https://nodejs.cn/learn/asynchronous-work/event-loop-timers-and-nexttick) | 请求/响应流、I/O与CPU、timers/poll | 社区译文许可未核验：只链接＋原创解释，不全文复制，也不称官方中文 |
| [Node v24 HTTP API](https://nodejs.org/docs/latest-v24.x/api/http.html) | close、writableEnded、请求期限 | 官方英语仅用于校对；本仓库 `.nvmrc` 固定v24.21.0，主源v24页面会更新。已核验该tag所指commit `955266bfdd854cd280dffd47548673914484e4c0`；本包未声称镜像其完整API文档 |
| [MDN 中文 Express 路由](https://developer.mozilla.org/zh-CN/docs/Learn_web_development/Extensions/Server-side/Express_Nodejs/routes) / [Cookie](https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Guides/Cookies) / [Fetch](https://developer.mozilla.org/zh-CN/docs/Web/API/Fetch_API/Using_Fetch) | 路径参数、Cookie作用域、HTTP状态与Abort | 本包链接＋原创项目解释。MDN prose许可 [CC BY-SA2.5](https://github.com/mdn/translated-content/blob/main/LICENSE.md)，不能把全文当代码CC0，未镜像相邻教程 |
| [Express 中文中间件](https://expressjs.com/zh-cn/guide/using-middleware/) / [错误](https://expressjs.com/zh-cn/guide/error-handling/) / [安全](https://expressjs.com/zh-cn/advanced/best-practice-security/) | 顺序、返回Promise与回调、Cookie/输入 | 指定片段入库，其余链接；CC BY4.0文档与MIT框架区分，中文部分仍有英语，按Express5实际锁定依赖验证 |
| [PostgreSQL 中文手册](https://github.com/postgres-cn/pgdoc-cn/releases) | 18.3教程SQL和约束 | 社区主源包含辅助翻译与审校；沿用后续03的中文版本，实际原生运行版本另记；不假称完整手册已下载。关键行为对照 [官方18](https://www.postgresql.org/docs/18/) 与真实数据库 |
| [node-postgres queries](https://node-postgres.com/features/queries) / [transactions](https://node-postgres.com/features/transactions) / [pooling](https://node-postgres.com/features/pooling) | 参数化值、同client事务、释放关闭 | 官方英语小节＋原创中文示例；网站全文复制许可未确认，不搬运 |
| [Passport sessions](https://www.passportjs.org/concepts/authentication/sessions/) / [express-session](https://github.com/expressjs/session) | 会话序列化、cookie/store、save/regenerate/destroy | 关键库行为英语主源为准；共享基础设施与学员业务分离，不将网站内容默认套库MIT，不全文复制 |
| [OpenAPI 中文3.0.0](https://openapi.apifox.cn/3.0.0) / [规范3.0.3](https://spec.openapis.org/oas/v3.0.3.html) | paths、schemas、errors | 中文帮助理解，实际项目规范3.0.3；不混版本，不镜像完整规范 |
| OWASP [密码](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) / [会话](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) / [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) | 本项目机制与负向测试对应小节 | 英语安全主源，原创建模与说明，不全文翻译搬运；参数/建议会变，实际配置与锁文件需验证 |

原创 reading 不保证上游中文始终同步；涉及异步错误、Cookie/session生命周期、库API、数据库取消、密码成本等行为，以已安装版本代码、官方说明和真实测试为准。例子是教学机制，不是生产安全审计认证。


<a id="resources-capstone-sources"></a>

<a id="resources-capstone-sources-第六章来源与许可"></a>

### 第六章来源与许可

资料整理日期：2026-10-04。外链有中文版本优先；本目录五篇讲义、阶段模板和项目化问题为AI协作制作的原创学习内容，采用本仓库 MIT 许可，不表示用户独立完成。上游原件与已有单独许可声明仍遵循各自许可。

<a id="resources-capstone-sources-本地原件"></a>

#### 本地原件

- 上游：[infiniflow/ragflow](https://github.com/infiniflow/ragflow)，[v0.27.2](https://github.com/infiniflow/ragflow/releases/tag/v0.27.2)，固定[commit](https://github.com/infiniflow/ragflow/commit/a024bea0cd93f39e6652a42bf84dd20c55bc560b)。仅保存manifest列出的九个UTF-8文本原件，总233855字节；下载完成后二次读取同一官方raw逐文件SHA一致。
- 原件目录：`resources/capstone/upstream/ragflow-v0.27.2`；完整[Apache-2.0 LICENSE](../resources/capstone/upstream/ragflow-v0.27.2/LICENSE)与原文件头保留。原件无内容修改；中文讲义放在第六章，不追加到原件。
- 固定版路由链、参数、过滤及测试由本地源码静态阅读；**未运行RAGFlow或上游测试**。本地`verify.mjs`只验文件集合/路径/字节/SHA/许可，不验模型效果、线上安全或全部依赖许可证。
- README中的远程图片、品牌素材、模型及第三方依赖不在本地包内，不推定都使用同一许可。发布精选代码时需携带LICENSE/版权头并说明来源；计划换新版本时先重新核验调用链及许可，不静默把main覆盖本包。
- [v1.0.0-rc1](https://github.com/infiniflow/ragflow/releases/tag/v1.0.0-rc1)是2026-10-04核验时的preview重构说明，不因为GitHub latest标记就拿它替换本章固定样本。

<a id="resources-capstone-sources-中文官方参考外链不整页复制"></a>

#### 中文官方参考（外链，不整页复制）

| 用途 | 来源 | 采用方式 |
| --- | --- | --- |
| 产品说明 | [GitHub中文README指南](https://docs.github.com/zh/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) | 原创一页范围、安装和边界模板 |
| 架构决策 | [微软中文ADR](https://learn.microsoft.com/zh-cn/azure/well-architected/architect-role/architecture-decision-record) | 原创决策记录，不要求Azure |
| 技术表达 | [微软中文快速写作指南](https://learn.microsoft.com/zh-cn/contribute/content/style-quick-start) | 面向读者的原创讲解与复盘 |
| 供应链及秘密 | [依赖审查](https://docs.github.com/zh/code-security/concepts/supply-chain-security/dependency-review)、[秘密扫描](https://docs.github.com/zh/code-security/concepts/secret-security/secret-scanning)、[代码扫描](https://docs.github.com/zh/code-security/concepts/code-scanning/code-scanning) | 审查概念，不购买服务，不宣称已跑远程扫描 |

<a id="resources-capstone-sources-算法sql和招聘"></a>

#### 算法、SQL和招聘

[Hello算法](https://www.hello-algo.com/)用于按需补充哈希、二分、堆、图和背包。其[LICENSE](https://github.com/krahets/hello-algo/blob/main/LICENSE)覆盖文字/代码等的CC BY-NC-SA 4.0，**不是MIT**；默认只链接，不将其代码或教材复制进产品。

PG中文社区[18.3v1.0 release](https://github.com/postgres-cn/pgdoc-cn/releases/tag/v18.3v1.0)是已有中文阅读入口，不是本机PG18.6运行版或其降级要求；本轮逐章中文正文未成功访问，不声称已读，译文许可不可推定等同英文。SQL语义按官方PG18的[连接](https://www.postgresql.org/docs/18/tutorial-join.html)、[聚合](https://www.postgresql.org/docs/18/tutorial-agg.html)、[窗口](https://www.postgresql.org/docs/18/tutorial-window.html)、[WITH](https://www.postgresql.org/docs/18/queries-with.html)核对；题面、合成数据和测试为原创。

岗位小样本的采样边界见[C1岗位审计任务](06-capstone-and-career.md#labs-capstone-01-product-audit-task)，原样本核验日期为2026-10-04，见[C1样本清单](../labs/capstone/01-product-audit/jd-samples.json)。两个百度正文、一个腾讯官方索引和一个仅页面壳必须分别标记，不凑成五个完整岗位、不补写资格或年限；学员使用时重新采样，记录实际获取日期。


<a id="resources-data-sources"></a>

<a id="resources-data-sources-来源与许可界限"></a>

### 来源与许可界限

核对日期：2026-10-03。本目录讲义和 `labs/data/` 代码、SQL、解释为本仓库原创；`upstream/`另外保留两个逐字短源码片段和完整MIT许可。没有复制第三方完整教程或项目，也没有声称已审阅全部上游源码。没有必须执行的第三方安装脚本或漂移主分支依赖。

| 来源 | 限定用途与版本 |
| --- | --- |
| [PG中文手册18.3发布](https://github.com/postgres-cn/pgdoc-cn/releases/tag/v18.3v1.0) | 外链中文阅读：教程、约束、EXPLAIN、事务、备份；不在本地整本再分发。社区翻译不是运行版本标识 |
| [PG18约束](https://www.postgresql.org/docs/18/ddl-constraints.html) | 校对NULL、唯一、关系约束；运行环境固定18.6，18版文档可能更新 |
| [PG18 EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) | 校对估计/实际计划与BUFFERS，不复制官方示例表 |
| [PG18事务隔离](https://www.postgresql.org/docs/18/transaction-iso.html) | 校对Read Committed与重复读行为 |
| [node-postgres事务](https://node-postgres.com/features/transactions) | 同一client的事务边界；本地事务示例为原创 |
| [PG18 SQL转储](https://www.postgresql.org/docs/18/backup-dump.html) | 限定到test数据真实新目标恢复；不含会话/密钥 |
| [Redis持久化](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) | 理解AOF并非零丢失承诺，cache与queue实例必须分开 |
| [Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/) | 限定命令权限，不靠key前缀替代禁止管理命令 |
| [BullMQ幂等任务](https://docs.bullmq.io/patterns/idempotent-jobs) | 队列重投与业务幂等边界，实际库固定6.3.11，不照搬旧v5字段 |
| [BullMQ Connections](https://docs.bullmq.io/guide/connections)、[快速失败](https://docs.bullmq.io/patterns/failing-fast-when-redis-is-down) | HTTP/dispatcher有限等待与worker连接恢复是不同用途 |
| [BullMQ stalled](https://docs.bullmq.io/guide/jobs/stalled)、[Job IDs](https://docs.bullmq.io/guide/jobs/job-ids) | stalled不是PG业务状态，jobId去重不是永久业务幂等 |
| [MySQL8.4事务模型](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-model.html) | 仅差异笔记，不安装第二套数据库 |

官方网页、代码和社区译文可能采用不同许可证；不能从“代码MIT”推定所有官网文字也可整站复制。[上游源码目录](../resources/data/upstream/README.md)仅摘选ioredis6.0.0与BullMQ6.3.11两个固定发布gitHead各13行，完整MIT许可、版权、来源URL、完整commit、范围和SHA-256均在本地；对片段内容没有改动。固定原源码与LICENSE已实际读取核对，默认参数与本项目推荐配置的差异用原创解释单列。Redis源码归档、SHA-256和许可证由环境的SOURCES独立登记。

网页中机制说明用于校对，不代表已执行上游完整测试。生产库发布版本、实际测试记录与访问网页日期分别记录，不能把页面版本漂移当环境升级。


<a id="resources-frontend-sources"></a>

<a id="resources-frontend-sources-前端本地内容来源版本与许可清单"></a>

### 前端本地内容：来源、版本与许可清单

[资料导航](01-frontend.md#resources-frontend-readme)

原创资料、改编说明、第三方快照分开管理；网道/React只保存精选章节，不保存全站，Ant Design X未下载。本仓库原创内容默认采用根目录 MIT 许可，第三方材料及已有单独许可声明保持不变，不能把整个目录的上游原件统一重新声明为 MIT。

<a id="resources-frontend-sources-已保存的第三方原件"></a>

#### 已保存的第三方原件

作者/维护项目：MDN contributors，仓库 `mdn/learning-area`。固定完整commit：`dbed6bcb8284634c7549c4da596ec30b0cfc6e7e`。下载日期2026-10-03。来源：[固定提交](https://github.com/mdn/learning-area/commit/dbed6bcb8284634c7549c4da596ec30b0cfc6e7e)。

| 上游原路径 | 本地路径 | 修改 | 许可 |
| --- | --- | --- | --- |
| `javascript/building-blocks/events/random-color-addeventlistener.html` | [点击示例](../resources/frontend/upstream-examples/mdn-events/random-color-addeventlistener.html) | 无；Git blob已核对 | CC0 1.0 Universal |
| `javascript/building-blocks/events/preventdefault-validation.html` | [表单示例](../resources/frontend/upstream-examples/mdn-events/preventdefault-validation.html) | 无；Git blob已核对 | CC0 1.0 Universal |
| 根目录 `LICENSE` | [许可原文](../resources/frontend/upstream-examples/mdn-events/LICENSE) | 无；固定提交取回 | CC0 1.0 Universal |

校验摘要与运行导读见 [UPSTREAM.md](../resources/frontend/upstream-examples/mdn-events/UPSTREAM.md)。这里只使用代码仓库许可，没有复制MDN中文文档正文、照片、标识或视频。

<a id="resources-frontend-sources-新增中文章节"></a>

##### 中文章节

| 作者/项目 | 本地内容 | 固定commit | 许可/保留方式 |
| --- | --- | --- | --- |
| 阮一峰、网道及教程贡献者 | [3份TypeScript Markdown](../resources/frontend/upstream-examples/wangdoc-typescript/UPSTREAM.md) | `af3943a18219875aaef9af6b10ca756f2ab09841` | 官网声明CC BY-SA 3.0；署名/来源/协议文本；正文及原始换行未改 |
| React与中文翻译贡献者 | [状态管理/Effect 2份原始正文](../resources/frontend/upstream-examples/react-zh/UPSTREAM.md) | `cbd15b39c0cffc9ae5e46c1602722380026023b4` | CC BY 4.0文档许可；保留译者、原文、LICENSE-DOCS；仅扩展名改mdx |

上述原件下载日期2026-10-03，正文Git blob已对照上游API树核验，SHA-256和具体路径见各导读。React自定义组件、图片、跨章路由未镜像；网道原文中其他章节不表示已下载。原件只用于阅读，运行示例均另行编写。

<a id="resources-frontend-sources-本仓库新增内容"></a>

#### 本仓库原创内容

- [HTML/CSS说明](01-frontend.md#resources-frontend-reading-01-html-css-and-accessibility)、[JS机制说明](01-frontend.md#resources-frontend-reading-02-javascript-browser-mechanisms)、[回放设计提示](01-frontend.md#resources-frontend-reading-03-data-and-replay-design)：原创中文学习说明，引用链接用于查阅，不是上游正文摘录或整篇翻译。
- MDN目录内 `index.html`、`UPSTREAM.md`：新增中文导航与来源说明，不冒充MDN官方内容。
- `labs/frontend/` 的任务、骨架、机制实验、参考实现、夹具与测试：为本仓库独立编写，夹具人工编造。
- `scripts/` 与环境说明：本仓库运行与验收工具；没有复制第三方安装脚本。
- [04–07中文机制说明](01-frontend.md#resources-frontend-readme)、`labs/frontend/03–07`任务/模板/练习与 `projects/researchdesk/frontend`学员壳子、机制实验、Mock、测试：独立编写，数据人工编造，没有复制聊天成品或将第三方UI充当作业。
- React、Vite、TypeScript、Vitest等软件包以npm依赖安装，精确版本见应用package/lock；各包遵守自身许可，依赖目录不进仓库。本清单的文档许可不替代依赖许可。

更新策略：手动选择新commit，逐文件检查许可与依赖，保留差异说明，重跑校验与回归；不自动追main。对外公开前复核第三方许可、版权与修改声明，以及敏感文件排除范围；原创内容再分发时携带根目录 MIT 许可。


<a id="resources-ops-sources"></a>

<a id="resources-ops-sources-来源语言与再分发边界"></a>

### 来源、语言与再分发边界

核对日期：2026-10-04。下列版本是课程固定候选/实际锁，不表示已安装或浏览器验收成功。

| 来源 | 语言/用途 | 本地处理 |
| --- | --- | --- |
| [MDN SSE](https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events/Using_server-sent_events) | 官方中文；事件格式、关闭 | 固定 commit 原件一篇，CC BY-SA 2.5，附 LICENSE.md/作者/来源/SHA；代码许可见许可证 |
| [GitHub Node](https://docs.github.com/zh/actions/tutorials/build-and-test-code/nodejs)、[Python](https://docs.github.com/zh/actions/tutorials/build-and-test-code/python)、[安全](https://docs.github.com/zh/actions/reference/security/secure-use) | 官方中文在线；原仓库英文校对 | 固定英文原稿三篇与许可证；content CC BY 4.0、code MIT；Liquid 未渲染 |
| [Playwright 1.63.0](https://github.com/microsoft/playwright/releases/tag/v1.63.0)、[入门](https://playwright.dev/docs/intro)、[浏览器](https://playwright.dev/docs/browsers) | 官方英文；平台/安装合同 | 链接＋原创中文讲义；软件 Apache 2.0 与 [网站文档 CC BY 4.0](https://github.com/microsoft/playwright.dev/blob/main/LICENSE) 分开 |
| [Microsoft Learn 中文练习](https://learn.microsoft.com/zh-cn/training/modules/build-with-playwright/3-set-up-playwright) | 官方中文；首条浏览器测试 | 在线读，不整课归档；未确认开放再分发许可 |
| [WSL 网络](https://learn.microsoft.com/zh-cn/windows/wsl/networking) | 官方中文；Windows→WSL loopback | 在线读、实测指定 Origin，不复制整页 |
| [Caddy 2.11.7](https://github.com/caddyserver/caddy/releases/tag/v2.11.7)、[安装](https://caddyserver.com/docs/install#static-binaries)、[Streaming](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#streaming) | 官方英文；原生代理 | 软件 Apache 2.0 不自动覆盖官网文字；只链接/原创解释 |
| [Google SRE](https://sre.google/sre-book/monitoring-distributed-systems/)、[Arthur Chiao 笔记](https://arthurchiao.art/blog/sre-notes-zh/) | 英文原章/中文社区；四信号 | 仅在线读，社区再分发许可未确认，不下载整书 |
| [PG18 dump](https://www.postgresql.org/docs/18/app-pgdump.html)、[restore](https://www.postgresql.org/docs/18/app-pgrestore.html) | 官方英文；恢复语义 | 在线核对参数，原创中文合成案例 |

已归档文件的精确版本/归属/许可见 [manifest](../resources/ops/upstream/manifest.json)。GitHub/MDN 商标、视觉、导航不在正文许可的自动授权范围。五篇 reading 不声称官方翻译；材料只为本机 test/fake 学习，不提供公网生产安全或真实模型效果结论。工具固定来源另见 [工具来源](sources.md#environments-ops-sources)。
