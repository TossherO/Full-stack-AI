# 数据与并发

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

- [03 · 数据、事务与并发](#docs-learning-03-data-and-concurrency)

<a id="docs-learning-03-data-and-concurrency"></a>

<a id="docs-learning-03-data-and-concurrency-03--数据事务与并发"></a>

### 03 · 数据、事务与并发



| 双周块 | 本地阅读与实验 | 可核验交付 |
| --- | --- | --- |
| W25–26 | [关系与SQL](03-data-and-concurrency.md#resources-data-reading-01-model-and-sql) / [D1](03-data-and-concurrency.md#labs-data-01-sql-and-constraints-task) | 八题starter/solution、确定expected、真实约束反例 |
| W27–28 | [索引与游标](03-data-and-concurrency.md#resources-data-reading-02-indexes-and-cursors) / [D2](03-data-and-concurrency.md#labs-data-02-indexes-and-pagination-task) | 两表各5万行、两真实前后计划、分页边界 |
| W29–30 | [事务与竞争](03-data-and-concurrency.md#resources-data-reading-03-transactions-and-concurrency) / [D3](03-data-and-concurrency.md#labs-data-03-transactions-and-concurrency-task) | 资料/笔记CAS20轮、事务回滚、请求账本与业务防重 |
| W31–32 | [恢复与缓存](03-data-and-concurrency.md#resources-data-reading-04-recovery-and-cache) / [D4](03-data-and-concurrency.md#labs-data-04-recovery-and-cache-task) | 新数据库实际恢复、版本详情缓存、授权与断开回退 |
| W33–34 | [任务与失败窗口](03-data-and-concurrency.md#resources-data-reading-05-jobs-and-failure-windows) / [D5](03-data-and-concurrency.md#labs-data-05-jobs-and-failure-windows-task) | outbox/dispatcher/worker、有限重试、真实进程中断与数据页 |

本地讲义替代部分下方外链阅读，不在60–80小时之外追加一套课程。所有完成清单由你实际执行；公共参考结果不自动勾选个人学习进度。

<a id="docs-learning-03-data-and-concurrency-定位与时间"></a>

#### 定位与时间

本模块安排在 **W25–W34，共 10 个有效学习周、60–80 小时**。周编号属于总览的 64 周有效学习计划；全程另有 8 周弹性，不意味着每个模块额外增加 8 周。每周投入 6–8 小时：约 1.5–2 小时指定资料、3–4 小时练习与实验、1.5–2 小时主项目增量和记录。

目标是把 ResearchDesk 从“接口能返回结果”推进到“数据有约束、并发不破坏状态、后台任务失败后能恢复”。这十周建立应用级数据工程能力，不承诺掌握大规模分布式数据库、消息系统或数据库内核。

技术选择固定为 PostgreSQL、Redis、BullMQ。沿用 02 模块的 Node.js/TypeScript + Express、`node-postgres` 与参数化 SQL，不重新换成 Nest 或另加 ORM；Python 保留为后续 AI 服务。SQL 以 PostgreSQL 为主，MySQL/InnoDB 只做差异映射。BullMQ 是基于 Redis 的后台任务队列，本模块不再并行学习 Kafka、RabbitMQ、RocketMQ。PostgreSQL 中文手册固定读社区发布的 **18.3** 版，英文校对固定 18 版；实验环境采用仍受支持的版本并记录差异，不要求追最新版本。

进入前应能完成一个带参数校验、身份校验和错误处理的 API，理解 `async/await`，会运行既有测试。数据库仅会基本 CRUD 也可进入，但不从零重学操作系统、网络或编程语言。

<a id="docs-learning-03-data-and-concurrency-主资料先教程与指定章节再少量源码"></a>

#### 主资料：先教程与指定章节，再少量源码

资料于 **2026-10-03** 核验。下列三组为主资源，均有公开、免费可读的教程或文档；它们不是同一门完整视频课程。中文优先用于理解，涉及隔离、故障恢复、客户端行为时保留官方英文校对。阅读时间是本计划的预算，不是提供方承诺。用本地服务完成必做练习，不要求购买云服务。

| 主资源 | 类型、费用与先修 | 本模块使用范围 |
| --- | --- | --- |
| [PostgreSQL 中文手册发布入口](https://github.com/postgres-cn/pgdoc-cn/releases) ＋ [官方英文 Tutorial](https://www.postgresql.org/docs/18/tutorial.html) | 免费社区翻译的实操教程＋参考手册，译者为中国 PostgreSQL 用户组，不是 PostgreSQL 官方中文发行。教程仅需一般计算机使用能力；手册进阶需基本 SQL | 选择发布页的 18.3 中文手册，按第 2 章 SQL、第 3 章外键/事务/窗口函数开始；再读下方指定章。发布说明注明使用 LLM 增量翻译和校对，关键术语/行为对照英文与实验，不把译文当作规范的替代 |
| [Redis 中文文档入口](https://redis.com.cn/documentation.html) ＋ [官方缓存教程](https://redis.io/tutorials/howtos/solutions/microservices/caching/)、[Node.js 客户端指南](https://redis.io/docs/latest/develop/clients/nodejs/) | 免费社区中文资料＋官方英文实操教程；先会 API、数据库查询、JS 异步。中文站的整体基准版本与同步机制未确认，不能作为新版客户端或队列可靠性的依据 | 中文先读“Redis 数据类型”“过期”“把 Redis 当作 LRU 缓存”，只补稳定概念与命令；随后按英文教程核对 cache-aside、命中/未命中、TTL 与失效，客户端只读 Install、Connect and test。不照抄中文站旧安装指令，不做电商微服务整套部署，不购买 Redis Cloud |
| [BullMQ Quick Start](https://docs.bullmq.io/quick-start) 与 Guide/Patterns 指定页面 | 免费官方英文入门教程＋实践指南；未核验到足够可靠、完整的中文版本，因此不强行换译站。先会 TS 异步、有运行中的 Redis；使用基础功能，不需要 BullMQ Pro | Queue/Worker；[Connections](https://docs.bullmq.io/guide/connections)、[Retrying failing jobs](https://docs.bullmq.io/guide/retrying-failing-jobs)、[Stalled Jobs](https://docs.bullmq.io/guide/workers/stalled-jobs)、[Job Ids](https://docs.bullmq.io/guide/jobs/job-ids)、[Idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs)。按小节做自己的中文笔记，并用本模块故障实验检验理解 |

中文 PostgreSQL 手册的仓库与发布版本已核验；其在线站点在本次检查中未能打开，所以**从发布页选择作者提供的在线/下载入口**，不猜测中文章节 URL。下方保留官方英文链接用于定位，中文按相同章节名阅读；若中文分节编号有差异，以标题对应。只读指定部分，不把整份手册加入十周任务。

**中文实践对照**：选中文版 Tutorial 第 2 章中的建表、插入、查询、连接、聚合 SQL 示例，先在独立测试库运行，再改成论文/文档场景并写预期结果；这就是 W25–W26 练习的一部分，不另开项目。[译者仓库](https://github.com/postgres-cn/pgdoc-cn) 是手册源文档，不是现成业务后端或数据库内核课程。

源码阅读与教程分开：最后一个双周块从 [BullMQ 官方仓库](https://github.com/taskforcesh/bullmq) 中只追一条“取任务→执行→处理失败/恢复”的调用链。[`src/classes/worker.ts`](https://github.com/taskforcesh/bullmq/blob/master/src/classes/worker.ts) 是入口；先搜索 `run`、`mainLoop`、`processJob` 和 stalled/lock 相关调用，不通读整个仓库。限时 1–2 小时，记录自己的依赖版本、阅读的 tag/commit；网页 `master` 会变化，不把最新源码当作已安装版本的实现。该仓库是库的源码，不是系统教学课程。

<a id="docs-learning-03-data-and-concurrency-主项目增量的边界"></a>

#### 主项目增量的边界

ResearchDesk 是研究知识工作台，本模块只增强已有文档与笔记功能，不提前展开复杂 RAG 或 Agent 编排。为避免混淆，下文把 02 模块已有的 `ownerId` 用户授权范围称为“租户范围”；这不是要求先构建企业组织管理或共享工作空间系统。继续沿用成熟会话方案或明确不可公开的开发用户 stub，不在本模块自写密码体系或重新切换 JWT。

最小数据模型保留 `Document{id,title,sourceUrl,tags}`、`Note{id,documentId,text}` 与 02 模块加入的 `ownerId`、审计时间，再增补文档版本和处理任务。笔记关联文档，授权沿文档归属校验；任务关联具体文档版本。明确主键、外键、非空、唯一约束、删除策略以及时间字段，核心关系不要全部塞进一个 JSON 字段。幂等键至少包含授权范围、目标对象/版本和操作类型，避免跨用户串用。

十周结束时需要具备：

- 数据库重启后数据仍在；关系和重复写入规则由数据库约束参与保证。
- 文档列表有稳定排序与分页，能解释至少两个查询的执行计划。
- 两个请求同时修改笔记或提交任务时，结果符合事先定义的业务规则。
- 迁移可重放，备份能恢复到另一个测试数据库；缓存故障不会变成越权或数据丢失。
- 一条文档预处理任务可异步执行、有限重试、恢复与去重；本模块先用确定性的 fake 处理器或本地文本处理代替真实模型，避免把模型费用与不确定性带入并发实验。Python AI 服务在 04 模块引入。

<a id="docs-learning-03-data-and-concurrency-w25w26关系建模与可解释的-sql1216-小时"></a>

#### W25–W26：关系建模与可解释的 SQL（12–16 小时）

**指定资料**：中文版 PostgreSQL Tutorial 第 2 章 2.3–2.9、第 3 章 3.3–3.5；中文版“约束”，对照官方 [5.5 Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html)，先读 NOT NULL、UNIQUE、PRIMARY KEY、FOREIGN KEY。已有 SQL 基础时用练习检查代替重读入门页。

**独立练习**：为一个小型论文收藏场景画关系模型；手写至少 8 条有确定结果的 SQL，覆盖连接、聚合、去重、NULL、排序与分页，可加一条窗口函数。先预测输出，再执行；至少保留一个重复数据和一个缺失关联对象的反例。理解参数化查询如何绑定值；排序字段等 SQL 结构不能当作普通值绑定，应以白名单选择，不用字符串拼接用户输入。

**ResearchDesk 增量**：深化 02 模块已有的 PostgreSQL 文档/笔记 CRUD，用版本化 SQL 迁移补齐模型约束；每次变更注明前提、验证与恢复步骤。完善按用户归属查询的文档列表，定义重复导入与删除关联笔记的规则。数据库唯一约束与外键是完整性约束，不能代替 API 的对象级授权。

**验收**：全新测试库可由迁移和测试种子数据重建；非法关联、重复业务键被拒绝并转成合适的 API 错误；能用 SQL 解释用户文档数与任务状态统计；列表排序包含唯一的平局裁决键，不因同一时间戳漏项或乱序。

<a id="docs-learning-03-data-and-concurrency-w27w28索引执行计划与分页1216-小时"></a>

#### W27–W28：索引、执行计划与分页（12–16 小时）

**指定资料**：中文版“索引”的 11.1、11.2.1 B-Tree、11.3 多列索引、11.4 索引与排序、11.6 唯一索引，以及“使用 EXPLAIN”的基础与 `EXPLAIN ANALYZE`；对应官方 [第 11 章 Indexes](https://www.postgresql.org/docs/18/indexes.html)、[14.1 Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)。部分索引、覆盖索引遇到实际需要再读，不预先学习全部索引类型。

**独立实验**：使用合成数据，例如 5 万条文档，包含不同用户、不同状态和时间分布。挑“用户最近文档”和“待处理任务”两种访问模式，对比无索引、合适的联合索引、冗余索引；保存 SQL、数据规模、索引定义、执行计划与运行环境。用 `EXPLAIN (ANALYZE, BUFFERS)` 看估算/实际行数、扫描、排序和缓冲区，不只看耗时。

**ResearchDesk 增量**：为真实查询设计少量索引；对列表比较 OFFSET 与游标式分页，选择一项说明理由。检查请求产生的 SQL 数量，识别一次列表请求触发大量逐行查询的情况。

**验收**：提交两个查询的前后计划及解释，说明索引的读收益和写/空间代价；测试分页边界、相同时间戳和插入新数据。小表选择顺序扫描并非失败；不能以“必须走索引”或不同机器上的绝对毫秒值为唯一标准。

安全边界：`EXPLAIN ANALYZE` 会真实执行语句。实验优先使用 SELECT 和隔离的合成数据库；不要直接对真实数据执行带写操作的分析。

<a id="docs-learning-03-data-and-concurrency-w29w30事务竞争条件与-mysql-映射1216-小时"></a>

#### W29–W30：事务、竞争条件与 MySQL 映射（12–16 小时）

**指定资料**：中文版“事务隔离”的 Read Committed、Repeatable Read，Serializable 先读概念与重试要求；“显式锁定”的行级锁与死锁。关键保证对照官方 [13.2 Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html)、[13.3 Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html)，再用两个会话验证。MySQL 仅读下节对应官方页面，总预算 1–2 小时；这里保留英文规范，避免引入未核验版本的第二套中文资料。

**独立实验 A：两个客户端的同一份笔记**。

1. 用两个数据库会话或同步起跑的两个请求，让双方先读相同版本，再分别写回，稳定复现一次覆盖更新。不要仅靠随机睡眠碰运气。
2. 选择版本号条件更新（乐观并发）或行锁事务修复；业务规则应是“拒绝过期修改并提示冲突”，或明确允许串行合并，不含糊地声称并发正确。
3. 保存操作顺序、事务边界、隔离级别、预期/实际结果；设计一个可重复运行的测试。需要重试时重试整个事务，并设置上限。

**ResearchDesk 增量**：给笔记编辑增加版本冲突处理；给“文档记录＋处理任务记录”增加同一数据库内的事务。另做一次任务重复提交实验，用数据库唯一约束或原子条件更新保证单次业务结果。不要在持有数据库锁的事务中等待模型调用或文件网络上传。

**验收**：并发测试至少重复 20 轮，结果满足既定业务不变量；能指出应用层“先查有没有，再插入”为什么不能单独防重。能说明普通事务不自动保证跨数据库/Redis/外部服务原子性，以及数据库隔离级别不是后端的万能修复开关。

<a id="docs-learning-03-data-and-concurrency-mysqlinnodb-差异映射用于迁移与面试不开启第二条主线"></a>

##### MySQL/InnoDB 差异映射：用于迁移与面试，不开启第二条主线

| 主题 | PostgreSQL 主线与 InnoDB 差异 | 指定官方资料 |
| --- | --- | --- |
| 默认隔离 | PostgreSQL 默认 Read Committed；InnoDB 默认 Repeatable Read。相同的隔离级别名称不代表两者的锁与快照实现完全相同 | [PostgreSQL 13.2](https://www.postgresql.org/docs/18/transaction-iso.html)、[MySQL 17.7.2.1](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html) |
| 索引与存储 | PostgreSQL 常规堆表与索引分开理解；InnoDB 用聚簇索引组织行，二级索引包含主键值。不要把所有数据库的主键都理解成同一种物理布局 | [PostgreSQL Database Page Layout](https://www.postgresql.org/docs/18/storage-page-layout.html)、[MySQL Clustered and Secondary Indexes](https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html) |
| 范围查询与锁 | 本模块在 PostgreSQL 复现行锁；额外认识 InnoDB 的 record/gap/next-key locks，以及隔离级别和查询条件如何影响加锁范围，不照搬“RR 解决全部幻读”的口诀 | [PostgreSQL Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html)、[MySQL InnoDB Locking](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html) |
| 迁移的事务边界 | 在 PostgreSQL 对选定的 ALTER TABLE 亲测回滚；MySQL 的多种 DDL 会隐式提交，不能假定其原子 DDL 等于可由用户事务回滚。两边都不能用“DDL 全能回滚”概括 | [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html)、[MySQL Statements That Cause an Implicit Commit](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html) |

产出一页自己的差异笔记，说明 ResearchDesk 若迁到 MySQL，哪些并发测试和迁移假设必须重验。安装 MySQL 做一个对照实验是选做；主项目不维护两套数据库。

<a id="docs-learning-03-data-and-concurrency-w31w32迁移恢复安全与必要的缓存1216-小时"></a>

#### W31–W32：迁移、恢复、安全与必要的缓存（12–16 小时）

**指定资料**：中文版“修改表”“权限”“SQL 转储”的导出/恢复部分，对照官方 [5.7 Modifying Tables](https://www.postgresql.org/docs/18/ddl-alter.html)、[5.8 Privileges](https://www.postgresql.org/docs/18/ddl-priv.html)、[25.1 SQL Dump](https://www.postgresql.org/docs/18/backup-dump.html)；先用 Redis 中文页理解过期/淘汰，再读官方缓存教程的 cache-aside、TTL、实现部分及 Node.js 客户端连接入门。RLS 是加固选项，参考 [Row Security Policies](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)，不是用开关取代应用授权。

**独立实验 B：可恢复的改表**。给测试数据新增一个字段，演练“新增兼容字段→回填→验证→收紧约束”；模拟中途失败并记录恢复步骤。将测试库导出后恢复到另一个新建数据库，对比行数、关联关系和代表性查询。备份文件存在不算恢复验收；恢复目标不能覆盖用户原有数据库。

**ResearchDesk 增量**：对一个重复读取的授权文档详情做 cache-aside，缓存完整有界DTO（含最多8000字符正文），PostgreSQL 仍为事实来源。缓存键包含授权范围、对象/版本及表示格式版本；先做授权再读缓存。定义30秒TTL、版本化逻辑失效，说明额外PG授权查询、传输/内存成本和读开始时的并发可见性；没有测量不宣称更快。不缓存鉴权结论或把 Redis 当作唯一笔记存储。

**验收**：同一请求的缓存命中与未命中返回相同业务结果；修改后数据按约定更新；用户 A 的缓存不能被用户 B 读取；停止本地缓存连接时在有限超时内回退至数据库。迁移、恢复和缓存失效各有一项测试或复现记录。迁移账号与应用运行账号分离，应用账号不使用超级用户且无任意改表权限；凭证和私有文档不进入 Git、缓存调试截图或日志。

缓存预算有限：本模块完成 TTL、失效与故障回退即可。缓存击穿、雪崩、热点合并请求可做一次现象实验，不在此阶段构建复杂分布式锁系统。演示缓存失败时，还需注意后面的队列不能采用同样的“丢掉就降级”策略。

<a id="docs-learning-03-data-and-concurrency-w33w34后台任务幂等与故障窗口1216-小时"></a>

#### W33–W34：后台任务、幂等与故障窗口（12–16 小时）

**指定资料**：BullMQ Quick Start；Connections 的生产者/Worker 连接差异；Retrying failing jobs 的 attempts/backoff；Stalled Jobs；Job Ids；Idempotent jobs。完成后再限时读 `worker.ts` 的一条调用链。不要默认教程的快速启动示例已经具备生产级一致性和恢复策略。

**独立实验 C：重复消费与 worker 中断**。

1. 用不调用模型的假任务：读取一份测试文档，生成确定性的统计/分段结果。先去掉业务防重，重复投递同一操作，观察重复写入。
2. 加入稳定业务幂等键、数据库唯一约束和完成结果检查。分别以并发投递、自动重试、两个 Worker 验证；不能只依赖 queue jobId。已移除的队列任务 ID 可能再次入队，队列去重不等于永久业务幂等。
3. 在“数据库结果已提交、Worker 尚未正常返回”的受控检查点终止实验 Worker，再启动，观察重新处理是否产生第二份结果。所有停止、清理均限定到自己的测试进程与测试数据。
4. 模拟“数据库任务已提交，但 Redis 暂时不可用或尚未入队”。用数据库中待派发记录加一个小型 dispatcher 补发；入队后未标记派发成功也可能重复，仍由消费端幂等兜底。可用已有任务表承载这段 outbox 式流程，不需要另做通用框架。

**ResearchDesk 增量**：文档导入返回可查询的任务 ID，状态持久化；Node Worker 调用确定性的 fake 处理器，有限并发、有限重试、退避，最终失败可定位并人工重跑。保留清晰的调用契约，04 模块再将处理器替换为 Python AI 服务。消息只携带任务/文档版本标识，不把大文件或敏感全文塞进队列。数据库里保存业务状态，区分队列状态和业务状态。

**验收**：重复投递至少 10 次、一次中断恢复、一次提交后入队失败都能留下可解释日志；同一业务幂等键最终只有一份完成结果，失败任务不会无限重试或永久无声悬挂；可看到尝试次数、最近错误、任务 ID 与关联文档版本。保存队列堆积和处理时长的小规模观测，说明增加并发后对数据库、下游处理器和事件循环的影响。

边界必须说清：本练习保证的是所定义数据库副作用的幂等，不是跨 LLM 供应商的“全链路 exactly-once”。外部调用可能发生后响应丢失，重试仍可能重复计费；本模块先用 fake 服务复现这个窗口，真实模型调用的成本预算和恢复策略在 04 模块处理。缓存实例可以允许淘汰，队列实例不能随意淘汰任务键；本地默认采用独立原生 Redis 进程隔离两种用途，并分开 dev/test，不需要 Docker。配置仍以所装 BullMQ 版本的 Connections 文档为准。

<a id="docs-learning-03-data-and-concurrency-按需补基础不扩成从零-cs-课程"></a>

#### 按需补基础，不扩成从零 CS 课程

| 遇到的问题 | 补什么，限时后返回实验 | 用什么证明学会 |
| --- | --- | --- |
| 联合索引没有改善查询 | B-Tree、选择性、最左列与范围条件、排序；先看指定索引章节，不学习整套存储引擎实现 | 对自己的执行计划说明原因，而不是背口诀 |
| 两个请求各自正确，合起来丢数据 | 临界区、快照、原子条件更新、事务隔离、锁和死锁 | 两会话操作顺序＋稳定的并发回归测试 |
| `Promise.all` 太多导致服务变慢 | 有限并发、连接池、排队与背压；CPU 工作和 I/O 等待的区别 | 记录并发数、队列等待、处理时长和错误率，不盲目加 Worker |
| worker 重启后出现重复结果 | 至少一次处理、确认窗口、业务幂等、最终一致性 | 中断与重放实验仍满足数据库不变量 |
| 数据库和 Redis 状态不一致 | 两套存储之间的故障窗口、持久化派发记录、补偿 | 注入“提交后未入队”故障并展示恢复，而非声称普通事务跨库生效 |

每次补基础约 1–2 小时，计入双周预算；若问题仍未弄清，减少选做内容或使用总览弹性周，不把“微模块”误解成浅尝辄止。

<a id="docs-learning-03-data-and-concurrency-离开模块前的验收清单"></a>

#### 离开模块前的验收清单

- [ ] PostgreSQL 迁移、合成数据和关键 SQL 可复现，核心数据关系有约束。
- [ ] 有两个查询的 EXPLAIN 前后对比，并能讲清索引选择及分页边界。
- [ ] 有笔记竞争修改和任务防重测试，以及一页 MySQL/InnoDB 差异笔记。
- [ ] 在另一测试数据库验证过备份恢复；最低权限账号、跨用户访问及缓存键都有检查。
- [ ] 任务重复、中断、未入队三个故障窗口有记录与恢复；明确外部副作用的保证边界。
- [ ] ResearchDesk 的文档导入、进度查询和结果读取形成闭环；04 模块能在不改掉数据可靠性基础的前提下替换 fake AI 服务。

建议把证据放在仓库中的学习记录或实验目录：数据模型与设计取舍、SQL/计划、并发操作序列、恢复报告、任务故障报告各一份。记录实际依赖版本和如何复现，不提交真实私人资料、数据库密码或完整模型凭证。

忙碌时优先保住：关系约束、两个执行计划、一个并发修复、一次恢复、一条可恢复且幂等的任务；削减窗口函数扩展、MySQL 实装、RLS、源码扩展和额外性能实验，不省略故障复现。超过 80 小时时使用全程弹性周，顺延日历日期，不改变本模块的有效周编号。

<a id="docs-learning-03-data-and-concurrency-进阶选修已有实际需求或明确目标岗位后再做"></a>

#### 进阶选修：已有实际需求或明确目标岗位后再做

只挑一项：PG 行级安全加固；读一次 WAL/MVCC/VACUUM 与长事务案例；更完整的 outbox/任务对账与监控；Redis 持久化和故障恢复实验。跨地域复制、分库分表、Kafka/RabbitMQ/RocketMQ、分布式一致性协议不属于本模块必修；先证明单机应用的数据与任务闭环可靠，再决定是否扩展。


## 环境与运行

- [数据章节环境：原生Redis与精确恢复](#environments-data-readme)

<a id="environments-data-readme"></a>

<a id="environments-data-readme-数据章节环境原生redis与精确恢复"></a>

### 数据章节环境：原生Redis与精确恢复

本章沿用Node24.21.0/npm11.19.0和项目PostgreSQL18.6；Redis7.2.14源码编译到`.local/data/`。不需要Docker、sudo、apt、系统服务，也不改Conda。固定来源、摘要与许可见[SOURCES](sources.md#environments-data-sources)。

<a id="environments-data-readme-安装初始化检查"></a>

#### 安装、初始化、检查

在仓库根目录：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/install-data-redis.sh
bash scripts/data-redis.sh init dev cache
bash scripts/data-redis.sh init dev queue
bash scripts/data-redis.sh init test cache
bash scripts/data-redis.sh init test queue
bash scripts/data-redis.sh start dev cache
bash scripts/data-redis.sh start dev queue
bash scripts/data-redis.sh start test cache
bash scripts/data-redis.sh start test queue
bash scripts/check-data-env.sh --target test
node environments/data/native-redis-control.test.mjs
node environments/data/backup-restore.test.mjs
```

检查只读取明确目标，不自动启动、清理或改配置。PG状态检查不要求PG已运行；Redis认证/ACL检查要求指定的两个实例已启动。缺编译工具时报错，不安装系统依赖。`DATA_BUILD_JOBS=1`可降低编译负载；详细编译日志在私有`.local/data/logs/`。未执行上游完整测试。

| 实例 | 端口 | 持久化 | ACL key/channel前缀 |
| --- | --- | --- | --- |
| dev-cache | 16379 | 无，allkeys-lru | `rd:dev:cache:` |
| dev-queue | 16380 | AOF everysec，noeviction | `rd:dev:queue:` |
| test-cache | 16381 | 无，allkeys-lru | `rd:test:cache:` |
| test-queue | 16382 | AOF everysec，noeviction | `rd:test:queue:` |

四个独立进程共享二进制，不用Redis DB编号充当隔离。所有地址为127.0.0.1，DB固定0。实例目录`.local/data/instances/<环境>-<用途>`权限700；配置、ACL、标记与`.env.dev/.env.test`权限600。`.env.example`只是字段说明，不能作为真实配置。

应用读取合同：`readDataConfig(target)`从本目录显式读取对应私有文件，返回`DATA_ENV`、`DATA_REDIS_PROJECT`、`CACHE_URL`、`QUEUE_URL`。项目字段为`fullstack-ai/researchdesk/data/v1`，地址角色/端口/DB固定，禁止query/hash与回退环境变量。不要输出整个返回对象或连接串。

`redisIdentity(target,kind)`给出固定目录、端口、ACL账号和marker：key为`rd:<环境>:<用途>:environment`，value为`fullstack-ai/researchdesk/data/v1/<环境>/<用途>`。启动以SET NX建立并核对，cache重启可重建；连接后也应读GET校验。缓存账号仅允许有限缓存操作；队列账号供锁定BullMQ的Lua/阻塞/流操作，明确禁止FLUSH/CONFIG/ACL/SHUTDOWN等管理命令。

<a id="environments-data-readme-状态和正常停止"></a>

#### 状态和正常停止

```bash
bash scripts/data-redis.sh status dev cache
bash scripts/data-redis.sh status dev queue
bash scripts/data-redis.sh stop test cache
bash scripts/data-redis.sh stop test queue
```

先关闭自己启动的API、dispatcher、worker，再停止Redis/PG。控制器核对目录标记、私有配置、实际PID、可执行文件、工作目录和端口；拒绝未知PID、符号链接和冲突端口。只发送SIGTERM到核验后的本项目进程，等待5秒，超时不强杀、不删AOF/数据。没有clear/flush命令；停止保留数据与凭据，cache本身按设计可丢弃。

受限执行环境可能不能探测PID/loopback，脚本会明确失败，不误判为服务已停止，也不要求重建实例。缺标记或配置丢失时检查准确目标，不通过删除`.local`重试。

<a id="environments-data-readme-备份恢复练习"></a>

#### 备份恢复练习

先启动test PG并应用最新迁移。确认没有其他测试正在reset test，再执行：

```bash
node scripts/data-backup-restore.mjs --help
node scripts/data-backup-restore.mjs --source test --target researchdesk_restore_my_first
```

目标每次必须新命名；再次使用`researchdesk_restore_my_first`会拒绝，不能当作重跑覆盖。只接受显式test来源与全新的`researchdesk_restore_...`目标；不放宽原后端数据库工具的目标校验，不给app/migrator CREATEDB。使用本项目test私有Unix socket和当前OS管理员peer认证创建新目标、独立NOLOGIN owner角色和`data_restore_meta.environment`标记。

工具从test导出public完整结构（无压缩custom archive，包括索引/约束/触发器）；临时创建本次唯一UUID的合成用户、资料、笔记、任务、结果与幂等记录，只导出这些行，用户密码列写固定不可登录sentinel。恢复时先pre-data、再合成行、最后post-data；比较完整行、版本、FK、代表JOIN、触发器递增/回滚。结束只按本次UUID删除源夹具，保留新恢复目标，不reset test。API不使用恢复数据库，不能拿它替代test环境连接。

归档/合成数据/验证记录放在私有`.local/data/backups/`，不导出会话、密码哈希或私人dev资料。恢复数据库有独立marker，不冒充researchdesk_test。保留恢复目标供学习查询，不提供dev清理入口。


## 本地资料导航

- [数据库、缓存与并发：本地中文资料](#resources-data-readme)

<a id="resources-data-readme"></a>

<a id="resources-data-readme-数据库缓存与并发本地中文资料"></a>

### 数据库、缓存与并发：本地中文资料

这五份讲义是针对 ResearchDesk 编写的原创中文教材，不是外链目录，也不是整站文档搬运。先阅读对应讲义，再做 `labs/data/` 同编号实验，最后查看后端 `src/data/learner/` 作业。参考实现只用于核对机制。

| 学习顺序 | 主讲义 | 核心问题 |
| --- | --- | --- |
| D1 | [关系与SQL](03-data-and-concurrency.md#resources-data-reading-01-model-and-sql) | 哪些错误必须由数据库拒绝？ |
| D2 | [索引与分页](03-data-and-concurrency.md#resources-data-reading-02-indexes-and-cursors) | 顺序、选择性、游标边界分别解决什么？ |
| D3 | [事务与竞争](03-data-and-concurrency.md#resources-data-reading-03-transactions-and-concurrency) | 读到同一版本的两个请求如何安全提交？ |
| D4 | [恢复与缓存](03-data-and-concurrency.md#resources-data-reading-04-recovery-and-cache) | 怎样证明可恢复，怎样让缓存可以丢弃？ |
| D5 | [队列与失败窗口](03-data-and-concurrency.md#resources-data-reading-05-jobs-and-failure-windows) | Redis丢消息、worker退出后谁保存业务事实？ |

每份包含原创例子、反例、实验步骤和验收问题。SQL夹具只有虚构数据；不要把私人简历、备份、会话或密钥复制进去。运行环境仍采用本地 PostgreSQL、独立 Redis、Node，无 Docker、无真实模型调用。

来源、中文版本和许可界限见 [SOURCES](sources.md#resources-data-sources)。另有 [两个固定commit的13行源码观察片段](../resources/data/upstream/README.md)，保留MIT许可、署名、行范围与SHA-256，仅用于比较连接机制，不是可执行配置。运行命令集中在本章 [环境与运行](#环境与运行)和 [项目运行说明](#projects-researchdesk-backend-src-data-readme)，无需查找制作台账。


## 中文机制讲义

- [01：从资料与笔记预测SQL结果](#resources-data-reading-01-model-and-sql)
- [02：索引解决访问路径，游标解决遍历边界](#resources-data-reading-02-indexes-and-cursors)
- [03：让冲突可复现，再用版本条件修复](#resources-data-reading-03-transactions-and-concurrency)
- [04：备份要能恢复，缓存要能丢弃](#resources-data-reading-04-recovery-and-cache)
- [05：把业务事实放PG，而不是放队列日志](#resources-data-reading-05-jobs-and-failure-windows)

<a id="resources-data-reading-01-model-and-sql"></a>

<a id="resources-data-reading-01-model-and-sql-01从资料与笔记预测sql结果"></a>

### 01：从资料与笔记预测SQL结果

<a id="resources-data-reading-01-model-and-sql-机制关系约束不只为了表结构好看"></a>

#### 机制：关系约束不只为了“表结构好看”

ResearchDesk有用户、资料、笔记、处理任务、处理结果和轻量请求防重记录。用户身份由服务器会话推导；请求中的`ownerId`即使合法UUID也不能作为授权依据。每一条查询都要把归属条件带入SQL，结果 DTO 中的 owner 仅用于展示。

以资料D属于alice、笔记N属于D为例：笔记的外键禁止N指向不存在的资料；任务的归属关系禁止bob的任务引用alice资料。`CHECK(version>0)`不能替代`NOT NULL`。业务键`(owner,document,documentVersion,operation,processorVersion)`表达同一次固定输入处理只有一个任务；请求防重还要记录幂等键与载荷摘要，解决网络重发。

删除有笔记或任务的资料采用限制删除，HTTP映射409；不悄悄CASCADE。结果的输入版本是历史快照标识，不应持续外键引用可变`documents.version`，否则修改正文会被历史任务阻止。

<a id="resources-data-reading-01-model-and-sql-小例子为什么left-join结果变少"></a>

#### 小例子：为什么LEFT JOIN结果变少

```sql
SELECT d.id, count(n.id)::int AS note_count
FROM lab_documents d LEFT JOIN lab_notes n ON n.document_id=d.id
WHERE d.owner_id=1
GROUP BY d.id ORDER BY d.id;
```

alice三条资料中只有一条有笔记，仍应返回三行，其中两行计数0。`count(*)`会把无笔记的补NULL行计为1；在WHERE中加入`n.text <> ''`又会去掉没有笔记的资料。先预测行数比抄JOIN语法更重要。

<a id="resources-data-reading-01-model-and-sql-反例查询成功不代表权限正确"></a>

#### 反例：查询成功不代表权限正确

仅按资料ID查到结果再在浏览器隐藏bob资料，不是授权。先查“键不存在”再INSERT也挡不住两个请求同时插入；唯一约束才是最终防线。`source_url = NULL`不是判断缺失值，要用`IS NULL`。

<a id="resources-data-reading-01-model-and-sql-本地实验"></a>

#### 本地实验

1. 阅读本章 [D1：八条 SQL 与关系约束](#labs-data-01-sql-and-constraints-task)，先不看 solution。
2. 根据fixture写下八条查询的预期行、顺序和类型，再修改starter。
3. 用专用test运行SQL合同；确认不是SQLite或JS数组模拟。
4. 改一条LEFT JOIN为INNER JOIN，观察哪两行丢失；将`count(n.id)`改为`count(*)`，解释差异。
5. 在回滚事务/保存点中尝试重复键、不存在父记录、非法状态，记录SQLSTATE和业务HTTP差异。

<a id="resources-data-reading-01-model-and-sql-验收与复盘"></a>

#### 验收与复盘

八条结果与expected逐项一致；owner过滤不泄漏bob笔记。能区分：400请求格式、404不可见/不存在、409关系或版本冲突、503依赖失败。约束由PG拒绝，失败事务必须rollback并归还client；不能只通过“应用判断”为约束测试涂绿。

限定阅读：[PG中文18.3教程与约束](https://github.com/postgres-cn/pgdoc-cn/releases/tag/v18.3v1.0)、[PG18约束](https://www.postgresql.org/docs/18/ddl-constraints.html)。本文例子、关系取舍和实验均为本仓库原创。


<a id="resources-data-reading-02-indexes-and-cursors"></a>

<a id="resources-data-reading-02-indexes-and-cursors-02索引解决访问路径游标解决遍历边界"></a>

### 02：索引解决访问路径，游标解决遍历边界

<a id="resources-data-reading-02-indexes-and-cursors-机制两种查询需要不同索引"></a>

#### 机制：两种查询需要不同索引

本人最近资料固定为`WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2`。联合索引的候选顺序是`(owner_id,created_at DESC,id DESC)`：先定位用户，再沿排序取有限行。到期待派发查询按状态、到期时间排序；只索引owner对dispatcher无益。索引不是免费缓存，会占空间并增加写入维护成本。

实验生成50,000条虚构记录。没有索引时与有索引时都运行`ANALYZE`和安全SELECT的`EXPLAIN (ANALYZE,BUFFERS)`；记录扫描方式、排序、估计/实际行数、命中/读取，而不是只抄一条耗时。小表顺扫可能是合理计划，不能把“没有走索引”自动判为失败。

<a id="resources-data-reading-02-indexes-and-cursors-小例子时间戳平局"></a>

#### 小例子：时间戳平局

资料a、b的created_at相同。只用时间作游标，下一页可能漏掉b。按唯一组合降序排列，下一页边界用：

```sql
WHERE owner_id=$1 AND (created_at,id) < ($2,$3)
ORDER BY created_at DESC,id DESC LIMIT $4;
```

UUID同样可以参与固定排序，不要求ID数值递增。应用返回的不透明cursor要携带归属与排序边界并校验，不能接受客户端改owner生成别人的下一页。limit有界，非法或跨用户cursor返回明确错误。

<a id="resources-data-reading-02-indexes-and-cursors-反例游标不是数据库快照"></a>

#### 反例：游标不是数据库快照

页1读取后插入一条时间更新的资料，它位于边界之前，因此页2不会看到它；重新读取首批可以看见。页1之后删除未读取的资料，后续页面可以缺少它。这是遍历协议的允许可见性，不是漏页缺陷。若业务要求“某一瞬间完整全集”，需要另行设计快照/导出任务，不能用游标名义作承诺。

禁止对私人正文、dev写语句运行EXPLAIN ANALYZE；ANALYZE会真正执行语句。实验只用test自造SELECT。不用强制关闭顺扫来掩盖索引选择性问题。

<a id="resources-data-reading-02-indexes-and-cursors-本地实验"></a>

#### 本地实验

1. 阅读本章 [D2：两种访问路径与游标协议](#labs-data-02-indexes-and-pagination-task)，先执行无索引 fixture 查询。
2. 保存两份before计划；实现starter中的两个索引，再保存after计划。
3. 逐页遍历平局fixture，记录ID集合；在两页之间插入更晚一条与边界之后一条。
4. 测试空页、limit=0/51、坏cursor、bob使用alice的cursor。
5. 删除索引后重做一次，写“查询收益、写入代价、数据规模依赖”三行解释。

<a id="resources-data-reading-02-indexes-and-cursors-验收与复盘"></a>

#### 验收与复盘

两类查询都有真实前后计划，规模和机器条件有记录；固定原记录不重复，新增的可见性符合协议。不以绝对毫秒阈值作不同机器通关标准。能解释为什么offset与cursor仍都存在：旧B章节保留原合同，新D章节单独命名空间。

限定阅读：[PG中文索引与EXPLAIN](https://github.com/postgres-cn/pgdoc-cn/releases/tag/v18.3v1.0)、[PG18 EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)。示例SQL、数据分布与协议取舍为原创。


<a id="resources-data-reading-03-transactions-and-concurrency"></a>

<a id="resources-data-reading-03-transactions-and-concurrency-03让冲突可复现再用版本条件修复"></a>

### 03：让冲突可复现，再用版本条件修复

<a id="resources-data-reading-03-transactions-and-concurrency-机制短事务和版本cas分别保护什么"></a>

#### 机制：短事务和版本CAS分别保护什么

两位编辑者都读到资料v1，各自修改后无条件UPDATE，后写者覆盖先写者，这是丢失更新。新接口必须提交`expectedVersion`，SQL同时检查id、owner与version：只允许仍处于旧版本的行更新。统一数据库机制推进version，应用不能再`version+1`一次。旧无版本PATCH仍推进版本，但不提供D章节的冲突保护。

更新0行要区别“不可见/不存在”404与“本人可见但版本旧”409。前端保留409时的输入，先重新读取比较，不自动覆盖或重放。手工重新采用服务器基线是用户决策，不是重试策略。

```sql
UPDATE documents SET title=$4
WHERE id=$1 AND owner_id=$2 AND version=$3
RETURNING *;
```

人工导入还要求资料、任务输入快照、待派发状态和幂等登记一起提交。所有SQL必须由同一个借出的client执行BEGIN/COMMIT/ROLLBACK；每次调用`pool.query`可能换连接，不能组成事务。

<a id="resources-data-reading-03-transactions-and-concurrency-反例事务里调用redis提高原子性"></a>

#### 反例：事务里调用Redis“提高原子性”

PG事务不能回滚已发送的Redis命令。持有数据库行锁等待网络，还会拖住别的请求。做法是PG短事务持久保存任务，提交后由dispatcher入队；202只承诺数据库已受理。两个同键请求并发时，唯一约束和摘要核对共同参与，而不是仅先SELECT。

<a id="resources-data-reading-03-transactions-and-concurrency-本地实验"></a>

#### 本地实验

1. 使用两个独立PG client，barrier确认双方读取同一版本再允许更新。不要用随机sleep赌顺序。
2. 先无版本更新复现一次覆盖；再运行CAS至少20轮，每轮预期一成功一冲突。
3. 把owner换为bob，确认是不可见404而非暴露alice版本。
4. 在导入中每一步后注入抛错，确认资料、任务、幂等记录均回滚。
5. 每次错误后再次查询，证明rollback/release后连接池仍可用。
6. 浏览器两窗口编辑同笔记；同浏览器标签共享Cookie，这个实验使用同账号，同账号并发不等于双账号隔离。

<a id="resources-data-reading-03-transactions-and-concurrency-验收与复盘"></a>

#### 验收与复盘

SQL条件、版本推进、业务错误映射各有断言；旧DTO严格不增加version，新DTO单独验证。不能用JS互斥锁替代真实PG竞争，因为多进程不共享该锁。隔离级别并非越高越好；即使serializable也要准备整个事务有限重试、释放连接和外部副作用边界。

限定阅读：[PG18事务隔离](https://www.postgresql.org/docs/18/transaction-iso.html)、[node-postgres事务](https://node-postgres.com/features/transactions)，补充1–2小时[MySQL差异任务](03-data-and-concurrency.md#labs-data-03-transactions-and-concurrency-mysql-differences)。机制与HTTP取舍为本仓库原创。


<a id="resources-data-reading-04-recovery-and-cache"></a>

<a id="resources-data-reading-04-recovery-and-cache-04备份要能恢复缓存要能丢弃"></a>

### 04：备份要能恢复，缓存要能丢弃

<a id="resources-data-reading-04-recovery-and-cache-机制恢复证明的是新目标可用"></a>

#### 机制：恢复证明的是新目标可用

创建dump文件只证明导出命令完成。实际验收必须从专用test自造数据导出，在同一已核验test集群的新恢复数据库导入，再比较关系、行数、版本与代表查询。恢复目标与源test不能共享同一个marker身份；已有未知目标和dev一律拒绝。

当前原生PG编译未启zlib时，使用明确无压缩归档或SQL转储；不能因为压缩默认失败就换SQLite假验收。会话与密钥不是公开教材数据，备份目录私有。迁移先兼容增加，再回填与检查；不要直接重建dev丢掉用户练习。

<a id="resources-data-reading-04-recovery-and-cache-小例子旧值迟到填充"></a>

#### 小例子：旧值迟到填充

读者A从PG读到资料v1，等待Redis；写者B提交v2；A此时才把v1写入缓存。如果只有`doc:id`键，未来读者可能命中旧内容。本章key包括项目/环境、owner、documentId、version、表示格式版本：A只能写v1键；新读取先由PG授权并得知当前v2，再读v2键。

这意味着命中也有一次PG归属/版本查询，不是“有Redis就不访问数据库”。缓存值必须严格解码；坏JSON、错误DTO、超时都回退PG。TTL限制旧键存活；失效失败不能撤销已提交业务。

<a id="resources-data-reading-04-recovery-and-cache-反例缓存中有数据就跳过pg"></a>

#### 反例：缓存中有数据就跳过PG

PG失效时用缓存回答，会把旧owner授权当作当前许可。即使Redis key包含owner，权限/删除仍可能变化。本章PG不可用就503，不用缓存绕过授权。缓存只覆盖授权文档详情（含最多8000字符的正文），不缓存鉴权结论、会话、笔记和列表。

缓存保存的是完整、有界DataDocument，不是只含标题/版本的头部：正文也占Redis内存与网络传输，DTO校验和序列化都有成本；同文档多个版本键在TTL期间可能并存。每次读取仍向PG核对owner/currentVersion，所以不能宣称省掉授权查询，或未经测量就认定缓存更快。

cache与queue用独立Redis进程：缓存可丢且有内存上限，队列需要AOF与noeviction。队列账号也不应允许FLUSHALL/FLUSHDB或CONFIG；key前缀规则不是禁管理命令的替代品。

<a id="resources-data-reading-04-recovery-and-cache-本地实验"></a>

#### 本地实验

1. 阅读恢复脚本help/明确目标参数，以test源恢复到新标记目标，不对dev运行。
2. 核对行数、版本与固定查询，不只是看dump存在。
3. 读取同一资料两次，确认命中和未命中DTO一致。
4. 用受控barrier复现v1读、v2写、v1迟到填充；后续返回v2。
5. 注入坏缓存值、停止自己管理的test-cache、使用bob访问alice资料；都不得漏权限或无限积压命令。

<a id="resources-data-reading-04-recovery-and-cache-验收与复盘"></a>

#### 验收与复盘

恢复目标真实可查询；缓存丢弃后功能仍由PG正确回答；PG断开不能读取缓存成功。记录额外授权查询成本，不预设更快。运行账号越权管理操作被ACL拒绝，停止服务只针对已核验实例PID，不结束未知进程。

限定阅读：[PG18备份恢复](https://www.postgresql.org/docs/18/backup-dump.html)、[Redis持久化](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)、[Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)。版本key与授权协议、实验均为原创。


<a id="resources-data-reading-05-jobs-and-failure-windows"></a>

<a id="resources-data-reading-05-jobs-and-failure-windows-05把业务事实放pg而不是放队列日志"></a>

### 05：把业务事实放PG，而不是放队列日志

<a id="resources-data-reading-05-jobs-and-failure-windows-机制受理派发执行是三个阶段"></a>

#### 机制：受理、派发、执行是三个阶段

API短事务保存资料/任务快照/待派发状态，返回202。dispatcher先短事务领取派发租约，事务外调用BullMQ，再按派发token和generation确认。worker收到消息后由PG原子条件领取任务：检查代次、可执行时间、状态、租约与attempt预算；计算在事务外；最后用fencing token、状态、租约保护结果和success同事务提交。

结果唯一键保护同task只产生一份有效数据库结果。派发token与worker执行fencing是不同锁。旧worker失去租约后晚到的结果必须被拒绝，不能因为计算正确就覆盖新执行。

本地固定BullMQ6.3.11、ioredis6.0.0；队列attempts设为1，持久业务maxAttempts默认3，由PG控制恢复。不要照抄旧版本的字段名、QueueScheduler或`ioredis keyPrefix`。队列jobId采用同派发代次稳定ID，恢复条件CAS确认后才增加generation，不每次扫描都制造新ID。

<a id="resources-data-reading-05-jobs-and-failure-windows-小例子成功发送后立刻退出"></a>

#### 小例子：成功发送后立刻退出

dispatcher入队成功，却在写PG“dispatched”前退出。恢复后可能再次发送同代次消息，这是允许的重投；PG业务领取、fencing和唯一结果负责防重。jobId只对仍保留的队列job去重，不等于永久业务幂等。队列记录删除后相同ID可以再进入。

<a id="resources-data-reading-05-jobs-and-failure-windows-反例running永久不恢复"></a>

#### 反例：running永久不恢复

只记录running没有租约，进程退出后任务永远悬挂。只相信dispatched也不安全：Redis重启丢消息后不会再执行。恢复扫描需要区分未派发、入队失败、running租约过期、已派发无进展，并按当前条件CAS推进一次代次与退避。Redis离线不重置PG尝试预算。

<a id="resources-data-reading-05-jobs-and-failure-windows-本地实验"></a>

#### 本地实验

1. 同键同载荷并发提交至少10次，核对返回同taskId；同键不同载荷409。
2. fake-v1仅处理保存的输入快照，产出字符/词/行/段落数和输入SHA-256。修改正文后旧任务仍是旧输入版本。
3. 受控checkpoint分别在PG提交后、入队确认前、领取后、结果提交后暂停/退出自建进程。
4. 双worker与迟到旧token验证只保留一份有效结果。
5. 持续失败耗尽预算后failed；显式retry携带expectedRun和新幂等键开启新run，fencing不回退。
6. 前端手动查询pending/running/succeeded/failed，区分dispatchState；旧版本结果明确标示。

<a id="resources-data-reading-05-jobs-and-failure-windows-验收与复盘"></a>

#### 验收与复盘

PG状态恢复是真实执行，不用fake Redis冒充队列集成。AOF每秒同步减少风险但不是任何中断零丢失；PG仍为业务恢复依据。保障限于数据库内有效结果，不承诺将来模型调用、网络副作用或计费exactly-once。模型、SSE、业务取消与费用预算留给04章节。

限定阅读：[BullMQ幂等任务](https://docs.bullmq.io/patterns/idempotent-jobs)、[stalled](https://docs.bullmq.io/guide/jobs/stalled)、[Job IDs](https://docs.bullmq.io/guide/jobs/job-ids)。流程、不变量、故障实验与fake契约为本仓库原创。


## 练习与验收

- [D0：确认目标，再启动服务](#labs-data-00-environment-smoke-task)
- [D1：八条SQL与关系约束](#labs-data-01-sql-and-constraints-task)
- [D2：两种访问路径与游标协议](#labs-data-02-indexes-and-pagination-task)
- [限时差异笔记：不要把PG结论直接套到InnoDB](#labs-data-03-transactions-and-concurrency-mysql-differences)
- [D3：版本CAS、同client事务与请求防重](#labs-data-03-transactions-and-concurrency-task)
- [D4：实际恢复与授权缓存](#labs-data-04-recovery-and-cache-task)
- [D5：fake任务与受控中断](#labs-data-05-jobs-and-failure-windows-task)
- [D0–D5：本地数据机制实验](#labs-data-readme)

<a id="labs-data-00-environment-smoke-task"></a>

<a id="labs-data-00-environment-smoke-task-d0确认目标再启动服务"></a>

### D0：确认目标，再启动服务

学习预算计入 D1；本阶段不是另加一周。先读本章 [环境与运行](#环境与运行)，核对自己的版本、现有实例状态和命令，不重复安装或 sudo 升级。

1. 根目录执行Node选择命令，确认仓库固定版本；不修改Conda，本章没有Python。
2. 运行只读目标检查，确认PG dev/test分别15432/15433。
3. 逐实例检查Redis：dev-cache16379、dev-queue16380、test-cache16381、test-queue16382；四个独立进程，不只是不同DB号。
4. 解释cache无持久化/内存上限与queue AOF/noeviction的不同；启动和停止只使用控制脚本的明确env/purpose。
5. 运行环境安全测试，确认错误路径/无marker/错误PID/dev清理被拒绝；仅输出脱敏状态，不cat私有.env。

预期：停止保留AOF和PG数据，启动不使用Docker、不创建系统服务。运行账号的flush/config越权命令被ACL拒绝，不给账号临时管理员权限“修测试”。编译smoke通过不等于执行过Redis上游完整test。

交付自己的复盘：四实例列表、当前工具版本、启动/停止过程和未执行项。不要保存密码、SID、CSRF token或完整DSN。端口未知占用时报告，不killall/pkill。


<a id="labs-data-01-sql-and-constraints-task"></a>

<a id="labs-data-01-sql-and-constraints-task-d1八条sql与关系约束"></a>

### D1：八条SQL与关系约束

主阅读：[关系与SQL](03-data-and-concurrency.md#resources-data-reading-01-model-and-sql)。fixture使用TEMP表和虚构数据，但必须连接已核验专用PG test；不是持久dev表，也不是JS数组。所有查询在同一client装载fixture后运行。

实现 `starter/queries.mjs` 的八个SQL，不从solution导入。值使用 `$1` 参数，结构固定；所有结果必须显式排序，聚合count返回int，避免driver把int8返回字符串。

| 编号 | 需求 | 关键观察 |
| --- | --- | --- |
| Q1 | alice资料id/title升序 | 3行，bob不出现 |
| Q2 | 每用户资料总数 | 包含无笔记资料 |
| Q3 | alice资料笔记数 | LEFT JOIN，0仍保留 |
| Q4 | alice去重标签 | 同标签跨资料只出现一次 |
| Q5 | alice来源缺失资料 | IS NULL，不是= NULL |
| Q6 | alice可见的笔记 | 由资料归属过滤，不接受客户端owner |
| Q7 | alice最近两条资料 | created_at平局用id固定排序 |
| Q8 | alice有至少一条笔记的资料 | HAVING与WHERE职责不同 |

预期结果见 `expected.json`；先写自己的预测再对照。根目录显式运行：

```bash
node scripts/data-sql-labs.mjs --target test --mode learner --lab sql
# 仅核对答案时显式选择，不能代替学员通关：
node scripts/data-sql-labs.mjs --target test --mode reference --lab sql
```

参考实现 `solution/queries.mjs` 仅在显式reference入口使用；初始learner抛TODO是预期失败。若环境尚未准备，明确报告，不换内存结果。`--help`只说明参数，不启动服务。

约束实验：在fixture连接建立SAVEPOINT，逐项尝试重复资料键、不存在的document_id、version=0、非法任务状态；每项都须出现对应SQLSTATE（23505/23503/23514），随后ROLLBACK TO SAVEPOINT并继续查询。试`source_url=NULL`得到0行，再改为IS NULL。TEMP表只活到自己的client关闭，不清理dev或未知持久表。

验收：八条结果与expected一致；失败约束真实由PG产生；每项失败后连接仍可查询。截图不是必需，保存行数、差异解释和源版本即可。


<a id="labs-data-02-indexes-and-pagination-task"></a>

<a id="labs-data-02-indexes-and-pagination-task-d2两种访问路径与游标协议"></a>

### D2：两种访问路径与游标协议

主阅读：[索引与游标](03-data-and-concurrency.md#resources-data-reading-02-indexes-and-cursors)。TEMP实验与主项目分页合同分开：TEMP fixture用于计划观察；后端真实测试负责owner/游标安全。

同一个已核验test client依次执行fixture、两个安全SELECT的before EXPLAIN、自己的starter/indexes.sql、ANALYZE和after EXPLAIN。只对合成数据操作，不drop公共表或dev索引。根目录显式运行：

```bash
node scripts/data-sql-labs.mjs --target test --mode learner --lab indexes
# 仅核对参考，不代替学员通关：
node scripts/data-sql-labs.mjs --target test --mode reference --lab indexes
```

初始starter未建索引，因此明确失败；名称存在却字段顺序/DESC/部分条件错误也不能通关。工具将本次真实计划保存到私有 `.local/data/sql-labs/<runUUID>/query-plans.md` 与 `query-plans.json`，记录实际 TEMP schema/client PID/runUUID；连接关闭即移除 TEMP 夹具。自己的测量不覆盖公共参考摘要，公开前审查生成报告。

默认50,000行，100个owner，有同时间戳和少量到期pending记录。若小机器调整规模，在证据写实际规模，不能沿用“5万行通过”标题。两个SELECT：本人最近20条；到期待派发20条。解释索引前缀、排序、部分索引的过滤范围，比较estimated/actual rows、扫描/排序与BUFFERS。

starter中两个CREATE INDEX需学员自行实现，solution显式答案。后端学员分页还须实现：`(created_at,id)`降序；limit1..50；cursor有界并绑定owner；非法或跨owner拒绝。页间插入一条位于已读边界之前的记录不会出现在下一页，回首批可见；边界之后则可以被随后读到。

验收：两类查询真实前后计划；固定原记录无重复、平局无漏项、空页正常；页间插入的结果符合协议；不能以机器毫秒阈值或强制index scan判定通关。额外写三句：读收益、写维护成本、空间成本。


<a id="labs-data-03-transactions-and-concurrency-mysql-differences"></a>

<a id="labs-data-03-transactions-and-concurrency-mysql-differences-限时差异笔记不要把pg结论直接套到innodb"></a>

### 限时差异笔记：不要把PG结论直接套到InnoDB

用1–2小时填写下表，不安装MySQL、不展开CS基础课程。主实验仍是PostgreSQL真实合同。

| 比较问题 | PG本章实际行为 | MySQL8.4/InnoDB资料核对与自己的结论 |
| --- | --- | --- |
| 默认隔离级别 | Read Committed（仍核对当前连接配置） | TODO：RR默认；它不代表无条件UPDATE自动防止应用丢失更新 |
| 查询快照建立时机 | Read Committed通常每语句新快照 | TODO：区分consistent read与locking read |
| 索引/范围锁 | 不机械套用gap lock结论 | TODO：查next-key、gap、具体查询与隔离级别 |
| 并发冲突处理 | id/owner/version CAS，0行映射404/409 | TODO：CAS为何仍有价值？死锁/序列化失败如何有限重试？ |
| 错误与连接 | rollback/release，同一client事务 | TODO：驱动错误码不同，不能原样复制SQLSTATE映射 |

限定来源：[MySQL8.4事务模型](https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-model.html)、[一致性非锁定读](https://dev.mysql.com/doc/refman/8.4/en/innodb-consistent-read.html)、[锁](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html)。明确自己未运行MySQL实验，资料推断不当实测。


<a id="labs-data-03-transactions-and-concurrency-task"></a>

<a id="labs-data-03-transactions-and-concurrency-task-d3版本cas同client事务与请求防重"></a>

### D3：版本CAS、同client事务与请求防重

主阅读：[事务与竞争](03-data-and-concurrency.md#resources-data-reading-03-transactions-and-concurrency)。独立 `starter/version-update.mjs` 练习写SQL构造，`solution`为显式参考；主项目 `src/data/learner/` 才负责真实映射/事务。

步骤：先用双独立client和barrier读同版，再无版本UPDATE复现覆盖；随后加id/owner/version条件，至少20轮一成功一冲突。不要拿JS互斥锁模拟跨进程原子性，也不要随机sleep决定胜者。统一数据库机制推进version，SQL不额外再加一次。

导入必须把资料、固定输入快照任务、待派发字段和请求防重记录放一个PG事务。为每个中间步骤注入抛错：全部回滚、没有幽灵任务、唯一键冲突不泄漏对方信息、release后下一请求可用。Redis入队与fake计算不放行锁内。

学员需要能解释：更新0行何时404/409；同键同payload为何返回原taskId，同键异payload为何409；旧B PATCH没有expectedVersion但仍推进版本，新DTO不混进旧合同。

前端手测同账号双窗口编辑同笔记；一个保存后另一个409，输入仍在，读取服务器新版本不自动采用。显式手动比较再采用基线，不自动覆写。两账号隔离用不同浏览器配置/无痕窗口，不把共享Cookie的双标签当双身份。

验收：真实竞争20轮、无脏owner更新、回滚与池可用、冲突草稿保留；完成1–2小时 [MySQL差异笔记](03-data-and-concurrency.md#labs-data-03-transactions-and-concurrency-mysql-differences)。不安装第二套DB。


<a id="labs-data-04-recovery-and-cache-task"></a>

<a id="labs-data-04-recovery-and-cache-task-d4实际恢复与授权缓存"></a>

### D4：实际恢复与授权缓存

主阅读：[恢复与缓存](03-data-and-concurrency.md#resources-data-reading-04-recovery-and-cache)。恢复脚本、target保护、Redis权限支架由制作方提供；学员实现缓存策略与读路径，不自研通用备份平台。

1. 先用test合成资料/版本/任务演练兼容迁移和回填。历史0001/0002不改；迁移重跑无变化，历史摘要篡改会拒绝。
2. 阅读`node scripts/data-backup-restore.mjs --help`，显式test源、新专用restore目标；已有未知数据库、dev、无marker目标必须被拒绝。
3. 真正恢复后比较行数、关系、版本和固定查询；dump存在不算完成。将SQL/证据放私有目录，只公开自造数据摘要，不带会话或密钥。
4. 后端learner只缓存授权文档详情（含最多8000字符的正文）：先PG核对owner/currentVersion，再访问versioned key，严格完整DataDocument DTO解码，有限等待失败回退。不缓存鉴权结论，PG不可用不能仅凭缓存给出成功响应。记录正文序列化、Redis内存/网络成本与TTL期间多版本键并存的开销，不预设缓存更快。
5. 用barrier：读v1→写v2→迟到填充v1；下一请求仍返回v2。测试坏JSON、越权、TTL、cache断开；PG不可用必须失败，不能由缓存绕过授权。

验收：新恢复目标能执行代表查询，restore身份不冒充源test；cache命中/未命中一致，A/B隔离，写成功不因Redis失效失败撤销。stop仅自己的已核验实例；不执行FLUSHALL/FLUSHDB、不删除.local。记录额外PG授权查询成本，不预设更快。


<a id="labs-data-05-jobs-and-failure-windows-task"></a>

<a id="labs-data-05-jobs-and-failure-windows-task-d5fake任务与受控中断"></a>

### D5：fake任务与受控中断

主阅读：[队列与失败窗口](03-data-and-concurrency.md#resources-data-reading-05-jobs-and-failure-windows)。只处理人工文本，不调用模型/网页/任意文件，无SSE。fake输入/输出有界且有schema，输入来自PG持久快照，不从当前正文“重建历史”。

学习顺序：PG持久状态/派发标记→dispatcher→worker原子领取→事务外计算→fenced提交→恢复扫描→有限前端。制作方提供checkpoint/IPC进程控制；学员实现 `src/data/learner/` 原子业务，不读reference兜底。

必须实验：

1. 同键同payload重复/并发10次，同taskId、同有效结果；异payload409；跨用户不命中。
2. PG提交后Redis离线：返回受理，任务pending；恢复后补发。
3. 入队成功确认前退出：允许重投，不重复数据库结果。
4. worker领取后退出：租约过期可接管；旧token迟到提交被拒绝。
5. 结果提交后队列确认前退出：再次投递读取已完成事实。
6. 持续失败/非法输出耗尽PG预算failed；显式带expectedRun与新幂等键重跑开启新run，不自动无限循环。
7. Redis重启/专用test队列受控丢失：PG对账恢复任务；恢复CAS只推进一次generation，不每扫描制造新job。

有限UI参考 `data-reference.html`：游标资料、资料/笔记CAS、幂等导入、查task/result、旧版本提示、failed显式重跑。默认 `data.html` 是禁用TODO壳；HTML名字不会切后台模式。前端自动合同测试提供迟到响应、401、草稿冲突和未知写结果反例，不等同Edge真实验收。

人工验收只需双窗口冲突、重复导入、复制ID后刷新查询、旧版本结果、依赖停止降级、账号任务隔离。租约竞争和崩溃窗口交给受控自动测试，不猜PID或清库。关闭自己启动的API/worker/dispatcher再停依赖，保留AOF/业务资料。

验收：PG同task至多一有效结果、状态/尝试/dispatch区分、有限业务重试与脱敏错误；旧P/B回归仍通过；学员TODO仍初始红。04将替换fake为Python AI时继续保留授权、快照、任务事实与fencing边界。


<a id="labs-data-readme"></a>

<a id="labs-data-readme-d0d5本地数据机制实验"></a>

### D0–D5：本地数据机制实验

每周6–8小时，总10周60–80小时。先预测结果，再实现starter，再执行合同，最后复盘；solution是显式答案，不由默认命令加载。参考测试通过不等于学员作业完成。

| 阶段 | 阅读／作业 | 产出 |
| --- | --- | --- |
| D0 | [环境检查](03-data-and-concurrency.md#labs-data-00-environment-smoke-task) | 四Redis/PG精确目标、无Docker、日志脱敏 |
| D1 W25–26 | [SQL与约束](03-data-and-concurrency.md#labs-data-01-sql-and-constraints-task) | 八条真实PG查询与关系反例 |
| D2 W27–28 | [索引与分页](03-data-and-concurrency.md#labs-data-02-indexes-and-pagination-task) | 5万行、两类前后计划、平局cursor |
| D3 W29–30 | [事务与竞争](03-data-and-concurrency.md#labs-data-03-transactions-and-concurrency-task) | 双client CAS、回滚、防重和差异笔记 |
| D4 W31–32 | [恢复与缓存](03-data-and-concurrency.md#labs-data-04-recovery-and-cache-task) | 真恢复、授权缓存、迟到旧填充 |
| D5 W33–34 | [可靠任务](03-data-and-concurrency.md#labs-data-05-jobs-and-failure-windows-task) | 受控故障、唯一有效结果、有限前端 |

环境启动与精确运行命令见本章 [环境与运行](#环境与运行)和 [项目运行说明](#projects-researchdesk-backend-src-data-readme)。需要PG/Redis的合同缺依赖必须明确失败，不能skip后把纯逻辑绿色当真实依赖通过。所有夹具均为自造内容，test串行运行，不reset dev、不全库flush、不结束未知进程。

学员实现边界：独立SQL starter、索引starter、CAS语句练习、后端 `src/data/learner/` 和前端 `src/data/learner/`；既有B/P章节TODO不自动填。安全设施、事务/故障控制器是制作方提供的训练支架，不要求学员自研通用队列框架。


## 项目实现与联调

- [迁移约定](#projects-researchdesk-backend-migrations-readme)
- [03 数据章节：运行、练习与验证](#projects-researchdesk-backend-src-data-readme)
- [有限数据联调页](#projects-researchdesk-frontend-src-data-readme)

<a id="projects-researchdesk-backend-migrations-readme"></a>

<a id="projects-researchdesk-backend-migrations-readme-迁移约定"></a>

### 迁移约定

两份 SQL 为本项目独立编写：业务表与 connect-pg-simple 兼容的 session 字段。数据库使用真实 PostgreSQL 18，UUID 由 JavaScript 生成。资料与笔记删除采用 RESTRICT，业务 API 仍需校验用户归属；外键不代替授权。

迁移按文件名顺序，以 SHA-256 记录在只供迁移角色写入的 `backend_meta.migrations`。已应用文件被修改、删除或库内出现未知迁移时拒绝继续；每份迁移和其记录在同一 client 的同一事务提交。

会话表参考字段合同见 [connect-pg-simple 10](https://github.com/voxpelli/node-connect-pg-simple/tree/v10.0.0)，本文件不是上游 table.sql 的原件，不带旧 `WITH(OIDS=FALSE)`。store 配置必须 `createTableIfMissing:false`。

不要把迁移文件中的表清理当作开发重置命令。测试清理需先核验地址、当前数据库/角色与 `backend_meta.environment`，只能清理明确列举的本项目测试表。


<a id="projects-researchdesk-backend-src-data-readme"></a>

<a id="projects-researchdesk-backend-src-data-readme-03-数据章节运行练习与验证"></a>

### 03 数据章节：运行、练习与验证

[D0–D5 任务](03-data-and-concurrency.md#labs-data-readme) · [五份中文讲义](03-data-and-concurrency.md#resources-data-readme) · [原生环境](03-data-and-concurrency.md#environments-data-readme) · [实际验收](verification.md) · [API 契约](../projects/researchdesk/backend/openapi-data.json)

这是同一 ResearchDesk 的可选数据扩展，不是第二套项目。新增严格 `/api/data/v1`，旧 `/api/documents` 与原四个前端入口不变。学员 `learner/` 保留明确 TODO，参考必须显式选择。仅本地、合成文本、确定性 fake；没有真实模型、Python AI 服务或 Docker。

<a id="projects-researchdesk-backend-src-data-readme-1-首次准备与日常启动"></a>

#### 1. 首次准备与日常启动

从仓库根目录加载固定 Node。PG 安装/初始化沿用 [后端环境](02-backend.md#environments-backend-readme)，Redis 首次安装/初始化按 [数据环境](03-data-and-concurrency.md#environments-data-readme)。已经初始化的本机不重复安装，不删除 `.local`。干净复现后端用 `npm --prefix projects/researchdesk/backend ci --ignore-scripts`，前端沿用自己的锁文件。

日常启动开发依赖：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
bash scripts/backend-db.sh start dev
bash scripts/data-redis.sh start dev cache
bash scripts/data-redis.sh start dev queue
npm --prefix projects/researchdesk/backend run db:migrate -- --target dev
bash scripts/check-data-env.sh --target dev
```

当前 dev 已应用 0003，已有两账号、两份资料保持原样；没有为演示向 dev 导入任务。迁移不填学员代码，也不自动 seed 覆盖记录。需要验证追加迁移保护时，先构建，再显式 `node scripts/data-dev-migrate.mjs --target dev`：有新迁移时先保存私有结构归档，对比旧资料/笔记/账号摘要与会话数，绝不 reset。

所有服务器只绑定 127.0.0.1。各终端均先加载 nvm；不要混用 localhost。下面每块在独立终端运行，默认 dev 环境。

终端 A，API（参考）：

```bash
npm --prefix projects/researchdesk/backend run dev:data:reference
```

终端 B，dispatcher（参考）：

```bash
npm --prefix projects/researchdesk/backend run data:dispatcher:reference
```

终端 C，worker（参考）：

```bash
npm --prefix projects/researchdesk/backend run data:worker:reference
```

终端 D，前端（参考）：

```bash
VITE_BACKEND_MODE=reference npm --prefix projects/researchdesk/frontend run dev
```

打开 `http://127.0.0.1:5173/data-reference.html`，本地教学 alice/bob，默认教学密码 `LearningOnly-2026!`，若私有配置另设密码则使用该值。不要使用真实工作账号密码。

学员模式：将 A/B/C 命令的 `:reference` 去掉；前端去掉 `VITE_BACKEND_MODE=reference`，打开 `/data.html`，API 默认 3000。新章节的共同 PG 身份读取只保证安全登录接线，不补完 B4 作业；学员业务仍 501/TODO，页面禁用壳也仍待实现。页面名不会改变代理或后台实现；不要用参考页面掩盖学员 TODO。

4173 预览：先关闭 A、D，再用 `APP_ORIGIN=http://127.0.0.1:4173 npm --prefix projects/researchdesk/backend run dev:data:reference`；前端先 build，再运行 `VITE_BACKEND_MODE=reference npm --prefix projects/researchdesk/frontend run preview`。打开 `http://127.0.0.1:4173/data-reference.html`。B/C 不必因浏览器来源重启。旧 `/integration-reference.html` 可使用同一个参考 API，但旧 PATCH 没有 CAS；它会推进统一版本，不应作为新并发安全编辑入口。

<a id="projects-researchdesk-backend-src-data-readme-2-界面能验证什么"></a>

#### 2. 界面能验证什么

参考页提供登录、游标资料列表、资料/笔记版本编辑、幂等导入、提交统计任务、手动查询任务/结果、failed 显式重跑。普通 fake 很快完成，不能保证手动刷新恰好看到 running。教学页不自动无限轮询，不提供任意 shell/文件读取、真实 Agent 或 SSE。

导入返回 202 只表示 PG 已受理，不是队列或处理成功。保留 taskId 再查询；结果带 documentVersion，修改资料后旧结果仍属于旧快照。重试同一未知写结果保留同一请求 key 和原载荷，不能换 key 自动再导入。409 版本冲突保留输入，先重新读取/比较；abort 或 8 秒前端超时不承诺服务端回滚。

参考页可通过旧笔记创建接口添加练习笔记，再由新接口读到 version 做 CAS；它不开放企业组织/注册。另一账号读取资料、笔记、任务或结果应 404，不泄露是否存在。

<a id="projects-researchdesk-backend-src-data-readme-3-单元真实依赖与进程验收"></a>

#### 3. 单元、真实依赖与进程验收

测试前显式启动专用 test 依赖，先停止其他会 reset test 的测试：

```bash
bash scripts/backend-db.sh start test
bash scripts/data-redis.sh start test cache
bash scripts/data-redis.sh start test queue
npm --prefix projects/researchdesk/backend run db:migrate -- --target test
bash scripts/check-data-env.sh --target test
```

`tests/data` 与 `tests/integration` 使用随机 owner/用户名、显式会话 SID、owner 业务数据精确清理；只使用已迁移的专用 test，不自动迁移/reset。串行运行，并保留已有 test 记录。随机队列进程需成对设置 `DATA_TEST_QUEUE_NAME=test-<本批随机UUID>` 与 `DATA_TEST_SCOPE_OWNER=<本批owner UUID>`，仅限 test；所有领取、派发、恢复和 token 提交均限定该 owner。learner 的业务 TODO 保留。

`check:reference` 包括需要教学账号 seed 的 `tests/contracts/check.ts`；`data-http-smoke.mjs` 会 reset 专用 test，并启停自己的进程/Redis。运行前确认 test 中没有要保留的记录，且当前没有共享测试运行；不要将二者直接拼入后续不 reset 的 scoped 门禁。按需要选择以下参考检查，而非每次学习全部执行：

```bash
npm --prefix projects/researchdesk/backend run check:data:reference
npm --prefix projects/researchdesk/backend run check:reference
npm --prefix projects/researchdesk/frontend run typecheck
npm --prefix projects/researchdesk/frontend run test:data:reference
npm --prefix projects/researchdesk/frontend run test:integration
npm --prefix projects/researchdesk/frontend run test:reference
npm --prefix projects/researchdesk/frontend run build
node scripts/data-http-smoke.mjs
```

上述参考检查不替代自己的 learner 测试或真实浏览器验收。进程 smoke 启动自己的 API/Vite/worker/dispatcher，临时 stop/start **test** Redis，在精确 IPC 故障点 SIGKILL 自有子进程，并验证冻结 worker 的正常 SIGTERM 退出/补发；最后仅恢复和清理自有 UUID、随机队列与进程，不停止其他 Node。真实端口权限受限时明确报错，不能 fake/skip 声称通过。这是 Node HTTP 与进程验证，不是真实 Edge；公共参考结果另见 [验证范围](verification.md)。

SQL 与索引独立实验不 reset public：

```bash
node scripts/data-sql-labs.mjs --target test --mode reference --lab sql
node scripts/data-sql-labs.mjs --target test --mode reference --lab indexes
node scripts/data-package.test.mjs
node --test environments/data/native-redis-control.test.mjs environments/data/backup-restore.test.mjs environments/data/sql-labs.test.mjs
node resources/data/upstream/verify.mjs
node scripts/data-queue-observation.mjs --target test
```

SQL 用同一个 dedicated client 的 TEMP 表，八条预期与四约束反例；索引两表各 50,000 行，保存两个 SELECT 的真实 JSON EXPLAIN。learner/reference 必须显式传入，缺实现不兜底；查询计划见 [记录](verification.md)。备份演练使用新命名的恢复目标，不覆盖已有目标，详见环境说明。

学员合同：

```bash
npm --prefix projects/researchdesk/backend run test:data:learner
npm --prefix projects/researchdesk/frontend run test:data
node scripts/data-sql-labs.mjs --target test --mode learner --lab sql
node scripts/data-sql-labs.mjs --target test --mode learner --lab indexes
```

初始后端30个核心TODO失败、10个公共基础设施通过；前端两项TODO失败；SQL八题失败、四共享约束通过，索引缺失明确exit1。这些失败是作业边界，不是要删测试或切参考来修。根级结构检查通过也不证明学员通关。

<a id="projects-researchdesk-backend-src-data-readme-4-实现机制和已知边界"></a>

#### 4. 实现机制和已知边界

- Document/Note 数据库触发器统一推进 version，包括旧 API 同值更新；新编辑必须 owner/id/expectedVersion CAS，旧 DTO 不加字段。
- 新表 `processing_tasks` / `processing_results` 加小型 `data_requests` 请求账本。任务业务唯一性和请求 key 的永久映射不是同一件事；输入快照与版本不可变，结果唯一并与 succeeded 同事务。
- PG 任务行承载小型 outbox；每批派发最多 4 条，租约 15 秒，同代次稳定 jobId；失去执行租约后代次/fencing 递增，旧结果无法迟到覆盖。
- 业务每 run 最多 3 次 attempt，手动 failed 重跑最多 100 run，token 不回退；BullMQ attempts=1、并发=2、锁15秒，调度重投不重置 PG 预算。保留最近 100 条成功/失败队列记录，字段按 BullMQ 6 使用 `removeOnFail`。
- fake 按 Unicode code point 计字符、空白分隔计词（不是中文分词）、换行计行、空行分段，另存 UTF-8 SHA-256；空文本均为 0。任务输入最多 8000 个 JS UTF-16 code units，结果严格 DTO，不发送正文到队列。
- 缓存完整、有界的授权文档详情（含正文），30 秒 TTL；先 PG 查 owner/currentVersion，再读 owner/id/version key，不缓存鉴权结论。迟到 v1 只写 v1 key；Redis 失败回退 PG，PG 授权不可用不信缓存。额外 PG 查询与 DTO 开销意味着未证明更快。
- SIGTERM先暂停本地领取、取消checkpoint/心跳，再最多3.5秒等待活跃业务Promise的PG取消收尾，最后首次force有界关闭队列/PG；不让pool.end抢在failTask之前，不依赖第二次close(true)升级旧Promise。依赖永久离线超预算仍靠租约恢复；取消不是用户任务取消API，SIGKILL同样靠持久租约。

0001/0002 摘要保持原样，0003 是追加迁移。关系中的历史 documentVersion 不持续外键到可变 Document.version；任务引用 owner/document，结果引用固定任务版本。含任务资料删除按 RESTRICT 拒绝，不后台级联删研究结果。

本章只保证定义范围内的一份有效 PG 结果；不保证任意外部副作用 exactly-once。04 继续接入 Python/Conda fake AI 服务与 SSE/取消/评测，真实 provider 仍需另行实现与验证；05 负责 E2E 与交付运行。本章不要求生产部署、HTTPS、容量压测、队列监控产品或用户注册。

<a id="projects-researchdesk-backend-src-data-readme-5-停止与用户验收"></a>

#### 5. 停止与用户验收

先在自己启动的 A/B/C/D 终端 Ctrl+C，关闭 API/dispatcher/worker/Vite，再按需要停止依赖：

```bash
bash scripts/data-redis.sh stop dev cache
bash scripts/data-redis.sh stop dev queue
bash scripts/data-redis.sh stop test cache
bash scripts/data-redis.sh stop test queue
bash scripts/backend-db.sh stop dev
bash scripts/backend-db.sh stop test
```

数据、AOF、凭据和恢复目标保留；不 rm、不 FLUSH、不 killall。每次练习结束准确停止自己启动的服务，不接管他人的实例。使用自造资料，在自己的实现上完成以下浏览器清单，并记录日期、浏览器版本、URL 和模式：

- [ ] 导入资料并保存 taskId，确认统计结果；刷新后可手工读取同一任务，不重建任务代替恢复。
- [ ] 同账号两标签读取同一资料/笔记：A 保存后 B 的旧版本收到 409，B 草稿保留；重新读取与采用基线是明确操作。
- [ ] 修改资料后，旧任务结果仍展示原输入版本，不冒充新正文。
- [ ] Bob 不能读取 Alice 的资料、任务或结果；退出与切换身份后没有旧草稿或迟到响应。
- [ ] 检查窄屏、键盘、错误提示及 Network，无正文/密码/token 泄漏；4173 预览使用对应 `APP_ORIGIN`。

危险中断和重复投递使用受保护自动实验，不要求手工 kill/reset/FLUSH。未执行项不勾选；参考成绩或他人的浏览器反馈不能替代个人验收。


<a id="projects-researchdesk-frontend-src-data-readme"></a>

<a id="projects-researchdesk-frontend-src-data-readme-有限数据联调页"></a>

### 有限数据联调页

新增入口互不替换：`data.html`默认禁用学员壳；`data-reference.html`显式有限参考。旧四入口与旧严格DTO不改变。data请求固定同源`/api/data/v1`，Vite仍需`VITE_BACKEND_MODE=reference`才能代理3001；APP_ORIGIN必须对应5173，preview时为4173。

`client.ts`复用旧公开auth协议，登录后重新读取当前CSRF；独立data DTO严格验证version、task状态与结果schema。所有公开请求有8秒有限等待，写入不自动重放；timeout/abort/网络断开和写5xx明确结果未确认。取消浏览器等待不取消持久任务。

reference UI只做人工文本、版本CAS、Idempotency-Key导入/提交/failed重跑、手动查询。没有AI、SSE、自动poll、自动换键重试或完整学习产品答案。幂等键8–80位`[A-Za-z0-9_-]`：同操作同载荷沿用，载荷变更或新操作生成新键。

409保留草稿和基线；“读取服务器版本”只用于比较，采用新基线必须显式点击。结果绑定输入documentVersion；显示旧版本，不冒充当前正文完成。每次退出/重读身份/401/取消清草稿、task和CSRF并推进代次，迟到旧响应不得污染下一身份。

旧笔记POST仅供参考页准备冲突夹具，按钮明确旧CRUD，随后GET新DTO读取真实version；不填B章节learner仓储。页面不持久保存密码/正文草稿；任务保存在PG，刷新前复制taskId，刷新后粘贴读取。双账号用不同浏览器配置/无痕，而同账号版本竞争可用两标签。

验证命令：`npm run test:data`默认学员，与`test:data:learner`同义（初始两TODO失败）；显式`npm run test:data:reference`执行31项适配/参考UI合同；另有`typecheck`/`build`六入口检查。SQL/PG/Redis真实合同在后端执行，前端可控fake不能替代依赖验收。
