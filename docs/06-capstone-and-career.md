# 综合项目与求职

[学习入口](../README.md) · [验证范围](verification.md) · [资料许可](sources.md)

本手册将学习安排、中文讲义、练习要求与运行命令集中在一处。先做学员练习，再对照参考实现；参考测试通过不代表个人已掌握。

## 目录

- [学习路线](#学习路线)
- [本地资料导航](#本地资料导航)
- [中文机制讲义](#中文机制讲义)
- [练习与验收](#练习与验收)

## 学习路线

- [06｜综合项目、源码进阶与岗位准备](#docs-learning-06-capstone-and-career)

<a id="docs-learning-06-capstone-and-career"></a>

<a id="docs-learning-06-capstone-and-career-06综合项目源码进阶与岗位准备"></a>

### 06｜综合项目、源码进阶与岗位准备




<a id="docs-learning-06-capstone-and-career-1-进入条件与目标"></a>

#### 1. 进入条件与目标

进入本章的学习目标是已完成前端、业务 API、持久数据/任务、受限 AI 能力及测试/交付。当前01–05制作方参考已交付，05 v2本地完整验收通过；学员TODO与04/05人工抽查仍分别记录，不能自动视作本人通关。同workspace新fixture不等于新环境安装，本章分别记录R1新版本与R2同机新安装；都不冒充R3全新机器。如果核心安全/功能项尚未通过，先使用弹性周修复；不能用精美演示跳过权限、数据或恢复问题。

最终交付一款研究与知识工作台的发布候选版，以及可重复启动、测试、评测、运行和讲解的证据包。是否实际公开、购买云主机、邀请外部用户，由自己确认；没有真实模型资源可以完成工程样机，但 AI 效果项必须保持待验证。

<a id="docs-learning-06-capstone-and-career-2-主资料不再增加一套大课"></a>

#### 2. 主资料：不再增加一套大课

| 资料 | 类型、费用与先修 | 使用边界 |
| --- | --- | --- |
| [RAGFlow：v0.27.2官方中文README](https://github.com/infiniflow/ragflow/blob/a024bea0cd93f39e6652a42bf84dd20c55bc560b/README_zh.md) 与固定源码 | 提供中文介绍的开源 AI 产品，不是全栈课程；需要已有 TS 前端、HTTP、Python 接口、数据与检索基础。读源码免费，完整运行仍有硬件、模型等成本 | **只选这一份主源码参考，限 3–4h 追一条检索响应链路**。从中文「主要功能」「系统架构」理解职责，再读对应前端服务与 Python API；不强制部署整套 RAGFlow，不把它的数据库、框架或 Agent 功能搬成必修 |
| [本地十道原创算法/SQL练习](06-capstone-and-career.md#labs-capstone-exercises-task)；[力扣官方入口](https://leetcode.cn/studyplan/top-100-liked/)可选替换 | 本地题面、starter、reference、边界测试和合成SQL数据已落盘；不复制外部题解。力扣具体权限以页面为准，Premium非必需 | 从十题选8–10题，总计8–10h且已计入章节预算；外部题只按缺口替换，不额外增加必修题量。解释复杂度和边界，真实招聘时另按考试规则准备 |
| [总览中的招聘与原帖样本](verification.md) | 官方岗位说明与候选人个人记录，非统一题库 | W55 重新抽样当时 JD；旧样本仅帮助提出问题，不能据一个人的经历断言公司全部面试流程 |

源码阅读固定 tag/commit，先看运行配置与测试，不只看 README。中文 README 是阅读入口，不代表每段代码、API 文档都已中文化；函数名、鉴权、取消与持久化行为必须以选定版本实际源码/测试为准。RAGFlow 是依赖较多的完整产品，阅读不会要求开通云产品、调用真实模型或部署整套服务；继续维护已有 ResearchDesk 技术栈。复用代码前读实际许可证，不假设所有依赖和数据具有相同许可。

<a id="docs-learning-06-capstone-and-career-3-w5556产品范围与独立交付审计1216h"></a>

#### 3. W55–56｜产品范围与独立交付审计（12–16h）

阅读/准备约 2h：回看 01–05 验收、自己的失败记录；选取 5 条当前目标岗位 JD，标注公司、岗位簇、年限、必须/优先、来源和日期。不将社招年限要求伪装成当前资历。

实践：列出“必须稳定的三个用户旅程”，例如资料/笔记、授权问答与引用、异步摘要/审批。做一次从浏览器开始的完整审计，删除不稳定或无证据的花哨功能；明确模拟、真实、选修和已知限制。

独立项目：**项目交付体检脚本/清单**。在专用测试环境检查版本与配置、服务健康、迁移、种子、关键 smoke test、内部端点未公开、敏感配置未进入前端。可以复用已有脚本，不新写通用运维平台。

验收：一页产品范围；按优先级排序的缺陷；一个可复现且信息脱敏的安装/测试流程；重新核对部署与模型预算。不因想展示“全栈”而增加支付、移动端、复杂协作和新数据库。

<a id="docs-learning-06-capstone-and-career-4-w5758选择一个方向加深而不是全面扩张1216h"></a>

#### 4. W57–58｜选择一个方向加深，而不是全面扩张（12–16h）

在本模块预算内，只选下面一个**已有系统的难点**，总学习/实现约 8–10h，其余时间留给测试、复盘和算法练习：

- 前端深度：大文档/长对话下的状态与渲染瓶颈、交互取消与恢复、可访问性。先测再改，不一定要上虚拟列表或读完整 Fiber。
- 后端/数据深度：并发修改、任务派发/对账、重复处理、缓存失效或连接池问题。用已定义不变量与故障实验验证，不换语言重新做 CRUD。
- AI 系统深度：检索 bad case、引用支持、评测漂移、审批恢复、成本/延迟取舍。一次只改变一个变量，保留未用于调参的案例。
- 交付/运行深度：失败发布恢复、慢请求诊断、备份验证或有意义的告警。先把已知故障处理好，不以安装监控面板代替排障。

验收：一份“问题→证据→方案比较→实现→同条件验证→限制”报告；至少一个修复前会失败的测试或可重现测量。能解释相对简单方案的收益与成本，未改善也可报告实测原因。

<a id="docs-learning-06-capstone-and-career-5-w5960限时源码比较与一次迁移式思考1216h"></a>

#### 5. W59–60｜限时源码比较与一次迁移式思考（12–16h）

阅读只选一个仓库，总计约 3–4h。先选问题，再从该版本的组件/入口、服务端处理、数据或测试中追对应路径，不通读整个仓库。

选择RAGFlow **v0.27.2 / `a024bea0cd93f39e6652a42bf84dd20c55bc560b`** 的检索请求与结果映射链：从 [knowledge-service.ts](https://github.com/infiniflow/ragflow/blob/a024bea0cd93f39e6652a42bf84dd20c55bc560b/web/src/services/knowledge-service.ts#L184) 的`retrievalTest`，沿`/api/v1/datasets/search`到 [chunk_api.py](https://github.com/infiniflow/ragflow/blob/a024bea0cd93f39e6652a42bf84dd20c55bc560b/api/apps/restful_apis/chunk_api.py#L333)，再到 [Dealer.retrieval](https://github.com/infiniflow/ragflow/blob/a024bea0cd93f39e6652a42bf84dd20c55bc560b/rag/nlp/search.py#L593)及结果字段映射；读相关归属、分页、删除块测试。**这不是完整生成/引用插入链**，不能因存在`insert_citations`就推断此检索端点调用了它。[九份固定原件与许可](06-capstone-and-career.md#resources-capstone-readme)已落盘，校验不代表执行过上游测试。2026-10-04可见的 [v1.0.0-rc1](https://github.com/infiniflow/ragflow/releases/tag/v1.0.0-rc1)仍是preview且包含Go重写，不用可变main替换固定阅读入口。

只追这一条，不增加工作流编排、文档解析全流程或另一完整项目。把找到的机制与自己的接口、`ownerId` 权限和引用校验作中文对照；若看到别的流式客户端/鉴权方式，也不能直接替换 ResearchDesk 已验证的同源 cookie EventSource 契约。某处权限、取消或失败处理找不到时如实记录，不凭 README 推断实现完整。源码版本不同可以调整入口，但阅读总计仍不超过 4h。

实践：写一张自己实现与源码的机制比较表；选择一个可以独立移植的设计或测试改进到 ResearchDesk。若没有合适改进，写明不采用的原因，不能为交作业强行接入依赖。

验收：源码版本和阅读入口；一条可解释调用链；一项有回归验证的改进或有依据的不采用决定。再口头说明若将 Node 业务 API 换成 Go/Java，哪些契约/数据约束可以保留，哪些运行机制和测试需要重验；本阶段不实施整套重写。

<a id="docs-learning-06-capstone-and-career-6-w6162发布候选与真实验证1216h"></a>

#### 6. W61–62｜发布候选与真实验证（12–16h）

阅读限于需要修复的问题；实际完成发布门禁：组件/接口/E2E、权限、幂等/恢复、确定性 AI 回归与依赖检查。真实模型验证应与 mock 明确区分。

ResearchDesk 收尾：打一个明确版本，记录依赖与配置；完成安装/升级/回滚/恢复说明、产品截图/演示、测试和评测报告。冻结功能范围，不在最后两周加入未测试的新工具。

有条件时，请 1–3 名自愿测试者按说明体验，或用独立干净测试环境扮演首次使用者；试用反馈是小样本，不外推增长/留存或商业效果。外部试用前通过 05 的安全检查，并说明数据与模型调用范围，不上传他人的私密资料。

验收：别人或独立环境可以重建并完成核心旅程；实际经历一次失败与恢复。同workspace新run是R1；新源码/Conda/数据/凭据副本是同机隔离R2，共享OS/Node/下载缓存需披露，不称全新机器；独立机器重建是选修R3，公网发布另计，不能互相替代。真实模型分支需另行确认provider、费用和数据条款并实现适配器，**当前不是只填key就能开启**。该分支完成后至少10个真实回答做人工引用检查，保留成功/失败案例及模型、提示、语料版本；未实现时显著标记“AI效果待验证”，不以mock得分代替。“可部署的本地发布候选”与“已经公开运行”分开记录。

<a id="docs-learning-06-capstone-and-career-7-w6364技术表达与岗位适配1216h"></a>

#### 7. W63–64｜技术表达与岗位适配（12–16h）

把项目整理成 5 分钟与 15 分钟两种讲解：背景与用户、系统与数据流、个人贡献、三个真实难点、效果证据、失败边界和下一步。准备现场打开代码、测试与 trace，而不是只背架构图。

做两次 45–60 分钟模拟技术面，覆盖项目追问、一个场景设计、手写代码/SQL和一次故障诊断；记录答不清的原因后回到对应模块修正。默认不进行外部投递、联系招聘者或修改真实简历；这些由自己决定。

本地十道原创算法/SQL练习从 W55 起分散安排，选8–10题，总计约8–10h，已计入本模块预算。覆盖哈希计数、二分、有界堆、BFS/环检测、基本动态规划、SQL连接/分组/窗口与递归；可按岗位缺口用外部练习替换。重点是输入输出、空/边界、复杂度与可修改性，不按题号背答案，不保证面试命中。

验收：能独立修改一处前端状态、一段 API/授权、一条 SQL、一段任务/AI流程，并解释自己的测试；能回答“为什么不做多 Agent/微服务”“断开与取消是否相同”“重复投递与费用如何处理”“模型变强后哪部分软件仍需要维护”。

<a id="docs-learning-06-capstone-and-career-8-最终交付证据包"></a>

#### 8. 最终交付证据包

以下产物已有[参考作品与运行说明](researchdesk.md#docs-capstone-readme)及[制作方证据](verification.md)供对照；自己的独立修改、理解、人工抽查与讲解仍需完成并提交，不能复制参考结果当成个人成果：

| 证据 | 应包含什么 | 防止哪种误判 |
| --- | --- | --- |
| 产品与范围说明 | 核心旅程、运行模式、费用/隐私边界、已知限制 | 不把 mock 或演示称为已验证产品 |
| 架构/接口/数据设计 | 组件职责、OpenAPI、ER 图、状态转换、授权与副作用边界 | 不把框架名堆叠当系统设计 |
| 测试与故障记录 | 重建方式、关键断言、取消/重复/中断/越权、一次修复 | 不用“测试全绿”掩盖未测场景 |
| AI 评测报告 | 固定案例、数据/模型/prompt版本、人工引用检查、成本/延迟、失败 | 不把模型裁判分或少量样本当客观业务收益 |
| 性能与运行手册 | 环境/负载、前后对比、日志与排障、回滚、恢复 | 不虚报生产 QPS/可用性 |
| 技术讲解 | 实际贡献、取舍、验证和仍缺的能力 | 不声称整套项目所有内容都精通 |

<a id="docs-learning-06-capstone-and-career-9-必修结束后的岗位分支"></a>

#### 9. 必修结束后的岗位分支

先依据实际 JD 和自己的兴趣选一条，不用同时学全部。以下延伸**不包含在 64 周必修预算**；建议额外一期 12–16 个有效周、72–128h 开始深入一个专题，但不是社招全部要求的速成保证。

| 目标分支 | 延伸资料 | 第一个实践项目 | 验收重点 |
| --- | --- | --- | --- |
| Go 业务/Agent 后端 | [Go by Example 中文版](https://gobyexample-cn.github.io/) 是原示例项目的社区中文翻译，按缺口选接口、错误、goroutine/channel、工作池、HTTP 服务端与 Context；[Gin 项目官方中文快速入门](https://gin-gonic.com/zh-cn/docs/quickstart/) 用于一个小型 HTTP API。保留 Go 官方 [数据库查询](https://go.dev/doc/database/querying) 等英文行为参考，代码按安装版本验证；先修为已有 API/SQL/并发理解，公开资料免费 | 仅将一个文档/任务 API 改成 Go，保留 OpenAPI、PG 数据与测试；加 context 超时/取消及有界并发 | 契约兼容、连接/并发资源可解释、取消/权限/失败测试仍通过；不立即上完整云原生平台，也不把中文示例站称为官方完整教材 |
| Java 企业业务后端 | [廖雪峰 Java 中文教程：Spring Boot 开发](https://liaoxuefeng.com/books/java/springboot/index.html)、[第一个 Spring Boot 应用](https://liaoxuefeng.com/books/java/springboot/first-webapp/index.html)，补概念、目录/分层与运行；[Spring 官方 REST 指南](https://spring.io/guides/gs/rest-service/) 核对选定版本行为。原作者免费教程使用 3.x，示例含 3.0.0，不把旧 pom 当最新版模板；需另补 Java 语言、集合/并发与 JVM | 用 Spring Boot 重做同一小型 API，验证 SQL/事务/授权；不同时搭 Spring Cloud 全家桶 | 原理与线程/事务边界、诊断与测试；完成入门应用不等于掌握大厂 Java 后端 |
| TS 产品全栈 | [NestJS 中文社区文档](https://docs.nestjs.cn/) 与 [中文介绍](https://docs.nestjs.cn/introduction/) 作为入口，按选定版本再从目录选控制器、提供者、模块与测试；[官方英文文档](https://docs.nestjs.com/) 核对 API/版本行为。本次核验的是中文入口/介绍与章节目录，不宣称所有章节逐页核验；已有 RAGFlow 的定向源码阅读可复用，公开文档/源码可读 | 对现有 API 做一次小规模分层重构，或实现文档/引用编辑器；Next.js 按实际 SSR 需求选学 | 改造前后行为兼容、状态与权限清晰、有测量或维护收益；社区译文不等于 Nest 官方完整中文版 |
| 平台/交付方向 | [Kubernetes 官方中文：学习基础知识](https://kubernetes.io/zh-cn/docs/tutorials/kubernetes-basics/)；只选创建集群、部署/查看应用、扩缩容、更新，接口差异按实际版本核对；先修为 Docker、网络、发布/恢复，公开教程免费 | 只把无状态 API/worker 放入本地学习集群；数据库先保留外部已有方案 | readiness/配置/滚动更新/回滚与故障可解释；不把本地演示称为生产集群经验 |

如果仍偏 AI 应用工程，不必为了增加语言数量转向 Java/Go；可以继续深化检索/评测/安全/运行。反之，明确目标岗位要求某栈时，不能只用框架概念或跨语言类比代替实际语言与运行时练习。

<a id="docs-learning-06-capstone-and-career-10-完成检查"></a>

#### 10. 完成检查

- [ ] ResearchDesk 的核心旅程与边界明确，前后端/数据/AI/交付各有实际实现证据。
- [ ] 可重复启动、测试、构建和部署发布候选；公开运行与本地交付分别记录。
- [ ] 权限、任务取消、幂等、中断恢复、安全审批和资料引用有测试/证据。
- [ ] 有真实模型验证或显著待办标识；成本、延迟、质量限制如实报告。
- [ ] 一次性能/可靠性加深、一条源码调用链、一项设计取舍可现场说明。
- [ ] 产品、架构、测试/评测、运行和讲解资料齐全且脱敏。
- [ ] 与当前目标 JD 作过匹配，未冒充工作年限、大规模生产或公司项目经验。
- [ ] 选择下一条具体深化方向，不把所有选修同时列为下一轮必修。

[返回总览](verification.md)


## 本地资料导航

- [第六章本地资料：把可运行的练习变成可解释的作品](#resources-capstone-readme)

<a id="resources-capstone-readme"></a>

<a id="resources-capstone-readme-第六章本地资料把可运行的练习变成可解释的作品"></a>

### 第六章本地资料：把可运行的练习变成可解释的作品

先读本章[学习路线](#学习路线)。这是原创中文材料和精选上游文本，不是新技术栈或完整RAGFlow发行包；软件课程的完成、实际验收与个人能力分开记录。

<a id="resources-capstone-readme-怎么使用"></a>

#### 怎么使用

| 阶段 | 本地必读 | 边读边做 |
| --- | --- | --- |
| C1 | [产品范围与证据审计](06-capstone-and-career.md#resources-capstone-reading-01-product-and-evidence) | [产品审计任务](06-capstone-and-career.md#labs-capstone-01-product-audit-task) |
| C2 | [可靠交互、实验和ADR](06-capstone-and-career.md#resources-capstone-reading-02-reliable-interaction-and-decisions) | [默认单项改进](06-capstone-and-career.md#labs-capstone-02-engineering-improvement-task) |
| C3 | [固定源码调用链与许可](06-capstone-and-career.md#resources-capstone-reading-03-pinned-source-and-license) | [源码阅读任务](06-capstone-and-career.md#labs-capstone-03-source-reading-task) |
| C4 | [可重建交付与公开边界](06-capstone-and-career.md#resources-capstone-reading-04-rebuild-and-public-boundaries) | [运行手册参考](researchdesk.md#docs-capstone-runbook) |
| C5 | [技术表达与岗位差距](06-capstone-and-career.md#resources-capstone-reading-05-engineering-talk-and-career) | [表达及模拟任务](06-capstone-and-career.md#labs-capstone-05-career-and-interview-task) |

五篇讲义都包含机制、反例、仓库代码入口、实践和验收。算法/SQL另用`labs/capstone/exercises`的原创题面和合成数据，不复制力扣或Hello算法的题解。中文外链是补充，不要求学习整站内容。

<a id="resources-capstone-readme-上游文本边界"></a>

#### 上游文本边界

RAGFlow固定`v0.27.2`、commit`a024bea0cd93f39e6652a42bf84dd20c55bc560b`，仅九个文本文件、233855字节。原始版权头和LICENSE保留，未下载README图片、模型、依赖、整仓或Docker镜像，未执行任何上游测试。

查看[来源说明](sources.md#resources-capstone-sources)和[逐文件manifest](../resources/capstone/upstream/manifest.json)。在仓库根执行：

```bash
node resources/capstone/verify.mjs
```

该命令只验证当前九个文件与本次获取时二次读取官方raw得到的SHA一致，不访问网络、不运行上游代码；不能证明检索效果或任意未来网站内容未改变。导读属于本仓库原创内容，不篡改上游原件。

<a id="resources-capstone-readme-参考不是个人经历"></a>

#### 参考不是个人经历

[产品手册](researchdesk.md)是AI协作制作的参考作品说明；[提交模板](templates.md)应由学习者自己填写，代码练习保存在 `labs/capstone`。未做的讲解、练习、面试、真实模型、远程CI、干净机器重建和公开发布都不能由“资料检查通过”替代。私人简历、公司资料、旧trace和凭据不得复制进来。


## 中文机制讲义

- [01｜产品范围与证据审计：先证明一条链，再增加一个按钮](#resources-capstone-reading-01-product-and-evidence)
- [02｜可靠交互、实验与ADR：恢复的是句柄，不是动作](#resources-capstone-reading-02-reliable-interaction-and-decisions)
- [03｜固定源码调用链与许可：读到调用，不从函数名猜效果](#resources-capstone-reading-03-pinned-source-and-license)
- [04｜可重建交付与公开边界：一份bundle不是一个干净环境](#resources-capstone-reading-04-rebuild-and-public-boundaries)
- [05｜工程表达与岗位差距：把框架名变成能被追问的证据](#resources-capstone-reading-05-engineering-talk-and-career)

<a id="resources-capstone-reading-01-product-and-evidence"></a>

<a id="resources-capstone-reading-01-product-and-evidence-01产品范围与证据审计先证明一条链再增加一个按钮"></a>

### 01｜产品范围与证据审计：先证明一条链，再增加一个按钮

预计阅读40–50分钟，审计实践约3小时。目标不是写营销介绍，而是回答：谁做什么、有什么边界、哪个实现支持它、哪次实际记录证明它。

<a id="resources-capstone-reading-01-product-and-evidence-1-为什么一个ai产品必须同时写范围和证据"></a>

#### 1. 为什么一个AI产品必须同时写范围和证据

ResearchDesk处理自己授权的合成纯文本资料、笔记和后台任务。系统既有浏览器交互，也有会话、SQL、队列、Python工作流与原文引用。只展示一个生成结果会掩盖两个独立问题：结果有没有依据，结果是否来自当前用户可读的数据。

把承诺拆为四列：**行为合同 → 执行入口 → 实际观察 → 未覆盖项**。例如“Bob不能读Alice资料”需Alice/Bob两套有效会话、真实服务端请求和拒绝断言；页面不显示Alice列表只是UI行为，不能证明接口授权。“刷新找回任务”是读取已有任务，不能把后台新建同内容任务称为恢复。

定义三条核心旅程，不以页面数作为复杂度：

| 旅程 | 前置 | 必须观察 | 失败时不能发生 |
| --- | --- | --- | --- |
| 资料与笔记 | 合成fixture、Alice和Bob | 创建、版本冲突、游标续页、越权拒绝 | 跨owner返回正文或覆盖他人修改 |
| 授权问答 | 当前用户选择固定版本资料 | 202任务ID、状态、结果、code-point原文引用 | 刷新重复POST；引用悄悄跟随新原文 |
| 整理建议 | 任务等待审批 | 明确approve/reject、动作hash/版本、取消状态 | 自动审批、重复执行、迟到写入越过fence |

“fake模型生成符合合同”只证明工程协议；不是语义质量或招聘意义上的生产实践。真实供应商适配器尚不存在，`fake-v1`和`mock-v1`不能通过改展示名变为真实AI。

<a id="resources-capstone-reading-01-product-and-evidence-2-缺陷优先级不是我觉得这个很酷"></a>

#### 2. 缺陷优先级不是“我觉得这个很酷”

把缺陷写成可复现条件。例如：身份尚未确认时恢复了旧owner任务，说明权限/UI隔离边界失效，是P0；刷新后需要手动粘贴任务ID、后端仍正常，通常是P1体验缺口；边距不理想是P2。最终优先级仍按实际影响决定，不凭模板自动定性。

每条缺陷至少有：模式/target、合成输入、步骤、预期/实际、证据、复现概率或次数、影响、是否阻断。不要让“待验证的风险”直接变成“已发现的漏洞”，也不要因没有截图将严重服务端问题降级。

反例：写“系统支持10万用户、99.99%可用”但只有一次67请求本地负载。这是证据跳跃。正确表述是：在记录的平台、并发和固定输入下运行了某次有界验证，不外推生产容量或SLA。又如预期输出是通过，却没有启动服务或断言，应写not-run，而不是“理论可用”。

<a id="resources-capstone-reading-01-product-and-evidence-3-版本目标和环境必须一起绑定"></a>

#### 3. 版本、目标和环境必须一起绑定

一条证据至少记录release/sourceHash、模式、target、平台、时间、命令、实际断言和限制。05的`release-ops-reference-v2`是历史参考，应用改动后不能把它的18条浏览器旅程直接挂到新版本上。

当前`sourceTreeHash`覆盖应用、根scripts、部分environments和labs/ops；README变动只要落入覆盖范围也改变身份。本章资料位于覆盖范围外，所以另做capstonePackageHash。**“应用hash没变”不等于资料被05验过；“资料hash通过”也不等于应用门禁通过。**

状态拆开记录：package材料、reference制作方、learner独立作业、manual人工抽查、real-ai、remote-ci、publication。纯检查器能发现字段和hash不一致，不能证明你写在表里的命令真的执行，也不能从Markdown推断你会写代码。

<a id="resources-capstone-reading-01-product-and-evidence-4-当前代码与历史证据入口"></a>

#### 4. 当前代码与历史证据入口

- [后端基础OpenAPI](../projects/researchdesk/backend/openapi.json)、[数据合同](../projects/researchdesk/backend/openapi-data.json)、[AI合同](../projects/researchdesk/backend/openapi-ai.json)：检查请求/状态/错误边界，而不是先读所有函数。
- [AI前端类型](../projects/researchdesk/frontend/src/ai/contracts.ts)：queued/running/waiting_approval等状态、取消与引用数据结构。
- [Node AI参考目录](../projects/researchdesk/backend/src/ai/reference)：资料授权、幂等与工作流业务侧入口；角色和数据库约束不能靠Python提示词替代。
- [Python检索](../projects/researchdesk/ai-service/src/researchdesk_ai/reference/retrieval.py)：只接收Node已授权候选；当前mock embedding与词法门限不是模型质量证明。
- [05验收](verification.md)：包含真实通过及早期失败，不删除失败来美化作品。
- [sourceTreeHash实现](../environments/ops/lib.mjs)：确定代码身份范围，不凭“我只改了文档”跳过检查。

<a id="resources-capstone-reading-01-product-and-evidence-5-实践完成一页范围和一次审计"></a>

#### 5. 实践：完成一页范围和一次审计

使用[C1任务](06-capstone-and-career.md#labs-capstone-01-product-audit-task)及模板。先在纸面列三旅程，再从合同找断言；需要运行时只使用受保护的test/reference控制器和新合成fixture，不直接启动未知旧栈或reset业务库。

学员开始学习时采样五条自己有资格考虑的当前官方JD。校招、社招和2年以上要求分开，必须/优先分开，正文可读/仅官方索引/页面壳分开。采样不足如实保留，不拿聚合转载补成官方核验。岗位样本用于选下一步，不生成“匹配率93%”。

<a id="resources-capstone-reading-01-product-and-evidence-6-验收与追问"></a>

#### 6. 验收与追问

- 能说清三旅程中的授权、版本和副作用边界，列出一条实际发现或not-run待验证问题。
- 每个passed都有可定位的实际记录；历史成绩与本章候选分开。
- 一页范围明确不做什么、资料和费用边界；没有编造用户规模、反馈、JD资格和个人年限。
- 自问：如果数据库请求绕过UI，哪一层仍会拒绝Bob？如果文档更新，旧引用为什么不能变？如果无法定位证据，应该改承诺还是补实验？

补充阅读：[GitHub中文README指南](https://docs.github.com/zh/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)。只读说明对象/用途/上手/维护的部分，不要求完整Git入门课。


<a id="resources-capstone-reading-02-reliable-interaction-and-decisions"></a>

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-02可靠交互实验与adr恢复的是句柄不是动作"></a>

### 02｜可靠交互、实验与ADR：恢复的是句柄，不是动作

预计阅读45分钟。实践集中于同tab任务找回，不增加任务历史列表、API、数据库迁移或供应商SDK。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-1-把浏览器状态服务器状态和副作用分开"></a>

#### 1. 把浏览器状态、服务器状态和副作用分开

任务创建成功后，服务器拥有taskId和权威状态。页面只拥有一个查看句柄。刷新导致React内存状态丢失，不表示服务器任务消失，更不意味着可以重新POST。同样，停止SSE订阅只停止观察，后台取消需要独立请求和确认；看到cancel_requested不能提前标cancelled。

因此恢复路径应为：**重验身份 → 校验本tab句柄及scope → GET任务 → 按服务端状态读取结果/审批或订阅**。GET不能触发审批、重新生成、重试写入或再次取消。

```text
身份未知 ——不恢复——> /api/auth/me
身份有效 + 合法句柄 ——GET——> queued/running：可观察
                                succeeded：读结果/原文
                                waiting_approval：显示审批，不自动批准
                                failed/cancelled：显示终态，不自动重提
```

sessionStorage不是授权机制：另一个tab可能切换共享cookie，opener复制的新tab也可能带初始存储。每个服务端接口仍需owner验证。`ownerId`来自已验证`SafeUser.id`，username只用于显示。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-2-设计最小句柄"></a>

#### 2. 设计最小句柄

句柄只包括固定版本、入口/模式、ownerId、taskId和有界创建/过期时间。校验UUID、固定枚举、字段集合、最大长度、24h有效期与异常未来时间；这些是体验及输入限制，不是后台任务deadlineAt或权限令牌。

禁止存问题、原文、结果、审批内容、token、cookie、CSRF、密码和key。不要把整页状态JSON化写入localStorage。“只保留taskId”仍可能成为资料访问线索，退出或确认身份失效时应精确清理该功能scope，不用`sessionStorage.clear()`清掉其他应用数据。

对存储属性访问、get/set/remove都可能抛错作降级：页面仍能手动查询，后台任务不受影响。临时503/网络断开不等于登出；保留恢复失败提示与手工入口，不循环自动写入。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-3-最容易错的地方是异步代次"></a>

#### 3. 最容易错的地方是异步代次

假设Alice请求me尚未完成，用户又退出并登录Bob，Alice旧GET随后回来。如果只用“当前taskId等于请求ID”判定，仍可能把Alice结果写入Bob页面。安全的更新应同时绑定**当前owner、入口/模式、任务、代次**；关闭流、卸载/StrictMode和主动重验不能混为真正退出。

反例代码（故意错误，不可直接采用）：

```ts
setUser(await api.me());
restore(user.id); // user仍可能是旧render闭包；setState不立即刷新该变量。
```

应将验证得到的身份显式传给当前代次恢复逻辑，并在每次异步返回后重新确认代次仍有效；旧回调不得写UI，也不得把旧句柄重新持久化。任务GET的403/404使这个句柄失效，无关接口404不应清全部句柄。401与用户确认logout处理身份边界，临时错误只处理可用性。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-4-用红测试建立改变了什么"></a>

#### 4. 用红测试建立“改变了什么”

先留下旧行为的红证据：成功创建任务，刷新后句柄不能找回；测试期望恢复同ID所以失败。然后改reference、更新已有旅程的“刷新为空”预期为“同ID只读恢复、额外POST为0”，不是删除断言或跳过旅程。

边界矩阵覆盖：未确认身份、owner切换、退出、损坏/过期/未来句柄、模式不符、storage拒绝、临时网络错、任务403/404、旧回调、运行/成功/待审批/取消状态。jsdom证明组件协议，真实Edge证明平台路径；二者不能互相替代。每次测试精确清本功能key，DOM清理不会自动清sessionStorage。

没有测到性能收益就别写性能优化。这次增加的是可靠交互和可证伪的副作用边界，既不证明AI更聪明，也不证明跨设备恢复或关闭tab后持久化。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-5-adr不是事后赞美选定方案"></a>

#### 5. ADR不是事后赞美选定方案

ADR应包含问题、约束、三个备选、选择、后果、验证和重访条件。比较：继续手工输入最简单但体验差；sessionStorage不加API但只保证同tab且存储可拒绝；服务端历史支持多设备但需要新API/分页/权限/保留策略，超过本章单项增量预算。

当前推荐sessionStorage是范围取舍，不是普遍最好方案。若以后明确有多设备找回需求、需要历史检索或审计保留，应重访服务端方案，而不是无限增加浏览器缓存。

<a id="resources-capstone-reading-02-reliable-interaction-and-decisions-6-代码入口实践与验收"></a>

#### 6. 代码入口、实践与验收

- [AiReference](../projects/researchdesk/frontend/src/ai/reference/AiReference.tsx)：登录/清身份、create/selectTask、订阅、手工查询。
- [AI合同](../projects/researchdesk/frontend/src/ai/contracts.ts)：AiStatus、AiTask、AiResult、AiApproval与终态判断。
- [frontend AI测试](../projects/researchdesk/frontend/tests/ai)：合成fixture和异步组件回归；代码列表随着本章更新。
- [C2任务](06-capstone-and-career.md#labs-capstone-02-engineering-improvement-task)：独立机制starter与reference分离，学员自己补边界而不是粘贴参考。

验收时现场解释：为什么只恢复GET；为什么24h不能当授权；Alice旧回调为何不能写入Bob；temporary clear UI为何不能删句柄；停止订阅为何不取消。再改一个变体，例如有效期降到1h，并运行对应边界测试，不替换题目为背诵。

补充：[微软中文ADR](https://learn.microsoft.com/zh-cn/azure/well-architected/architect-role/architecture-decision-record)。模板应记录不确定性和负面后果，而不是只写“选型先进、扩展性好”。


<a id="resources-capstone-reading-03-pinned-source-and-license"></a>

<a id="resources-capstone-reading-03-pinned-source-and-license-03固定源码调用链与许可读到调用不从函数名猜效果"></a>

### 03｜固定源码调用链与许可：读到调用，不从函数名猜效果

上游定向阅读控制在3–4小时；本篇约45分钟。固定`v0.27.2`、commit`a024bea0cd93f39e6652a42bf84dd20c55bc560b`，仅九个文件。先运行`node resources/capstone/verify.mjs`确认原件；未运行任何RAGFlow代码或测试。

<a id="resources-capstone-reading-03-pinned-source-and-license-1-为什么固定commit比star和main更适合做阅读证据"></a>

#### 1. 为什么固定commit比star和main更适合做阅读证据

main会变化，行号和API可能移动。记录仓库、完整commit、路径、符号、行范围和读取日期，别人才能对照你的结论。固定样本不代表它是最新最优：本章选择已可读的TS→Python检索链，不为阅读升级整个RAGFlow。

本地原件保留LICENSE和版权头，中文注释放在本文，不修改上游文件。Apache-2.0仅按实际纳入的源码/文本适用；README远程图片、商标、模型、依赖不在本包，不能因为根LICENSE就声称全部可任意复制。Hello算法默认外链，因为其资料是CC BY-NC-SA 4.0；不要把非商业材料静默混入商业作品。

<a id="resources-capstone-reading-03-pinned-source-and-license-2-先看测试再沿请求走一遍"></a>

#### 2. 先看测试再沿请求走一遍

本地相对入口均位于`../upstream/ragflow-v0.27.2`。阅读顺序：

| 步骤 | 原件/符号 | 实际可确认的机制 |
| --- | --- | --- |
| 测试 | [test_retrieval.py](../resources/capstone/upstream/ragflow-v0.27.2/test/testcases/restful_api/test_retrieval.py) | alias一致、401、参数、文档归属、metadata、删除chunk；这是读到的断言，未执行 |
| 浏览器调用 | [knowledge-service.ts](../resources/capstone/upstream/ragflow-v0.27.2/web/src/services/knowledge-service.ts) `retrievalTest`约184行 | dataset_id/kb_id/knowledge_id转数组；doc_ids/size兼容参数映射；POST后mapRetrievalResponse |
| 实际URL | [api.ts](../resources/capstone/upstream/ragflow-v0.27.2/web/src/utils/api.ts)约264行 | `/api/v1/datasets/search`；不是凭方法名猜`/retrieval` |
| 路由加载 | [apps/__init__.py](../resources/capstone/upstream/ragflow-v0.27.2/api/apps/__init__.py)约363行 | restful_apis前缀`/api/{API_VERSION}`；API_VERSION定义未纳入白名单，URL也由前端常量交叉确认 |
| 控制器 | [chunk_api.py](../resources/capstone/upstream/ragflow-v0.27.2/api/apps/restful_apis/chunk_api.py)约333–546行 | 三alias→login→tenant→数据集accessible→文档属于集合→参数→retriever→字段映射 |
| 依赖注入 | [settings.py](../resources/capstone/upstream/ragflow-v0.27.2/common/settings.py)约475行 | `retriever = search.Dealer(docStoreConn)`，不是直接生成LLM回答 |
| 检索实现 | [search.py](../resources/capstone/upstream/ragflow-v0.27.2/rag/nlp/search.py) `Dealer.retrieval`约593行 | 召回→清除已删文档chunk→模型或引擎相关排序→阈值→稳定排序/分页→结构响应 |

完整可确认链：

```text
retrievalTest
  └─ POST /api/v1/datasets/search
       └─ retrieval_test(tenant_id)
            ├─ 数据集可访问 + 文档归属检查
            ├─ settings.retriever = Dealer(docStoreConn)
            └─ await Dealer.retrieval(...)
                 └─ ranks/chunks → key_mapping → get_result(data=ranks)
```

控制器491行附近传递question、embd_mdl、tenant_ids、kb_ids、分页、doc_ids等；返回前移除vector并把chunk_id/content_with_weight/doc_id映射为id/content/document_id。这里只证明**检索响应结构**，不能凭存在`insert_citations`函数就画出生成引用链，因为该端点没有调用它。

<a id="resources-capstone-reading-03-pinned-source-and-license-3-找三处重要而不显眼的边界"></a>

#### 3. 找三处重要而不显眼的边界

第一处是资料范围。控制器先检查dataset的accessible，再检查document_ids属于已选dataset。真正accessible的内部策略和租户模型不在九文件闭包内，标为“需扩展阅读”，不要断言已经审计全部权限。ResearchDesk则由Node先筛用户资料，Python只收授权候选；两者的owner/tenant模型不一一同构。

第二处是空过滤。metadata条件无匹配时显式空响应或哨兵，不能因“没有doc_ids”落回全部资料。这与`None`表示未筛选不同；移植时最容易把安全筛选改成扩大范围。用空结果/不属于集合/删除chunk做负例，比复述RAG功能列表有价值。

第三处是排序与分页。Dealer限制page×page_size不超过rerank_candidates_count，模型rerank时page必须1。它根据引擎选择排序路径，随后稳定排序，再阈值和分页。不要只改page_size就宣称支持任意稳定分页，也不要把静态读到的性能注释当成自己的benchmark。

<a id="resources-capstone-reading-03-pinned-source-and-license-4-和researchdesk比较不搬一个框架进来"></a>

#### 4. 和ResearchDesk比较，不搬一个框架进来

ResearchDesk [retrieval.py](../projects/researchdesk/ai-service/src/researchdesk_ai/reference/retrieval.py)使用固定32维mock embedding、词法bigram门限、确定性RRF与chunkId tie-break；当前默认topK=5、chunkSize400或600、overlap80。RAGFlow支持真实模型/多引擎等，但本章没部署、没评测，无法根据功能多推断更适合或质量更高。

比较采用表：机制→本地合同→相同/不同→风险→采用/不采用。默认不引入新的检索引擎；可采用“空授权集合不能扩回全量”的测试思想，但不能伪称移植优化或扩大C2范围。若已有边界测试足够，写有依据的不采用也合格。

若未来Node换Go/Java，OpenAPI语义、授权规则、SQL约束和幂等合同可作为兼容基线；异步取消、资源回收、连接池、SSE背压和线程模型要重新测试，不能把语法翻译等同交付等价。

<a id="resources-capstone-reading-03-pinned-source-and-license-5-实践与验收"></a>

#### 5. 实践与验收

完成[C3任务](06-capstone-and-career.md#labs-capstone-03-source-reading-task)。对照模板写7步调用链及unknown清单，再写至少5行机制比较、一份采用/不采用ADR。只允许C2范围内新增一条测试或决定，不新增第二个产品功能。

验收：每个箭头有固定路径/符号支持；test的读取与实际运行分开；未将retrieval等同生成引用；原件SHA/许可通过；能用`document_ids=[]`和“metadata无匹配”的区别提出一条可验证风险，而不是只背术语。

官方来源：[固定commit](https://github.com/infiniflow/ragflow/commit/a024bea0cd93f39e6652a42bf84dd20c55bc560b)、[v0.27.2](https://github.com/infiniflow/ragflow/releases/tag/v0.27.2)，各文件来源和字节见[manifest](../resources/capstone/upstream/manifest.json)。


<a id="resources-capstone-reading-04-rebuild-and-public-boundaries"></a>

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-04可重建交付与公开边界一份bundle不是一个干净环境"></a>

### 04｜可重建交付与公开边界：一份bundle不是一个干净环境

预计阅读45分钟，C4按平台情况实践。目标是知道运行依赖闭包、失败时的恢复边界，以及什么材料可以作为公开候选；不要求Docker、云采购或全新机器。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-1-从产物反推运行依赖"></a>

#### 1. 从产物反推运行依赖

现有产物把前端、Node和Python应用字节冻结，但仍依赖workspace运行时、Conda、原生PG/Redis/Caddy、私有配置和凭据。把bundle复制到另一目录然后复用原env和数据库，只证明原环境还可运行；不能叫完整重建。

依赖闭包包括：公共源码及锁、运行时版本、Conda显式快照及pip hash锁、原生归档与可信校验、迁移0001–0004和checkpoint初始化、随机身份/目录/端口、浏览器客户端，以及实际验证命令。当前Conda native显式URL不全含逐包hash片段，不能把“地址固定”叫“所有native SHA锁定”。自己算下载后SHA是指纹，只有与可信预期值比较才是完整性核对。

重建等级：R1同workspace新产物/fixture；R2同机隔离源码、新env和原生数据/身份；R3另一机器。R2可以披露复用host OS、nvm Node和已核SHA归档缓存，不称全新机器。公网是否发布是另一个轴：R3私网可重建不等于公网；同机公网不自动成为R3。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-2-保护原环境比跑起来更重要"></a>

#### 2. 保护原环境比“跑起来”更重要

先检查资源、短路径/UNC和固定端口。创建带唯一marker的私有`/tmp/rd-capstone-XXXXXX`副本，白名单只导出公共源码，不带原`.local`、env/setup、temp、数据库文件、node_modules、trace或简历。

新prefix安装，不复制旧环境；新PG/Redis角色、数据、配置和随机秘密，不复用恢复库。固定端口需要原栈关闭，但控制器只能停自己创建的精确进程，不能因为端口占用就kill未知PID。库清理同理：只清自己的fixture/schema/keys，不能整库reset、整个sessionStore清空或递归删除workspace。

反例：预检发现Node3001被用户其他进程占用，先kill再继续。它破坏授权边界。正确处理是拒绝启动并报告占用/待办。另一个反例：原PG恢复库能读，就把它拿作新主库。该库是只读恢复证明，不是产品身份；应初始化新的测试数据。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-3-验收必须来自同一冻结源码"></a>

#### 3. 验收必须来自同一冻结源码

应用变化后产生新release和hash。三轮真实Edge、真断言负例、HTTP、观察/有界负载、另库恢复、full/release及坏候选回切都要绑定新候选。R2副本独立workspace/run，不能沿用原workspace的receipt。旧05通过与失败都保留；不要改旧记录的hash或让current.json表示“现在在线”。

冻结后评测用`ops-eval.mjs`私有输出。`ai-eval.mjs`会生成公共AI源码目录文件并改变hash；当前CPU benchmark输出限制也不能用任意私有绝对路径绕过，默认不运行。日志、trace和SQL备份包含业务数据与身份，公共evidence只写审查过的摘要。

新R2如果因资源、缓存或Windows路径失败，应保留失败步骤和复用边界，状态pending/failed。R1顺利并不允许把R2改passed，也不能伪造Ubuntu24 CI来绕过Ubuntu20的Linux浏览器限制。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-4-恢复演练是能说明边界的故障不是破坏性秀场"></a>

#### 4. 恢复演练是能说明边界的故障，不是破坏性秀场

实际坏候选回切需真实失败进程/断言和恢复后的业务HTTP，而非只改指针。另库恢复需完整行/读合同验证，且只读权限、审批checkpoint不自动resume。停启回切并非零停机，也不等于经承诺的生产RTO。

练习复盘模板：触发条件→实际失败→检测证据→恢复步骤→恢复后断言→未覆盖→下次改进。可以引用05历史真实失败，但必须标历史，不称本章新实验。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-5-候选公开包用正向白名单"></a>

#### 5. 候选公开包用正向白名单

`.gitignore`只能告诉工具忽略什么，不能证明其余内容安全。先选允许公开的源码/说明/已审查摘要，再查许可、个人资料、账号/凭据、截图DOM、接口请求、trace和日志；不要“压缩整个目录再排除几个.env”。没有Git仓库时不能声称已扫历史，扫描无命中也不能证明业务授权正确。

截图只用新合成fixture；遮了一张图不意味着同目录trace/HTML安全。原创内容已采用根目录 MIT 许可；发布仍涉及第三方材料与依赖的许可复核、Git/远程、云资源、域名/TLS与公开端口，这些需要按实际发布范围确认，不在本章默认实现内。真实模型亦需provider与预算另计划。

<a id="resources-capstone-reading-04-rebuild-and-public-boundaries-6-入口实践与验收"></a>

#### 6. 入口、实践与验收

- [ops运行手册](05-testing-delivery-operations.md#environments-ops-readme)：实际原生启动/状态/停止入口。
- [05验收](verification.md)：坏候选/恢复的真实历史及限制。
- [sourceTreeHash](../environments/ops/lib.mjs)与[构建入口](../scripts/ops-build-release.mjs)：理解字节身份和产物，不自行修改receipt。
- [本章runbook参考](researchdesk.md#docs-capstone-runbook)及[demo](researchdesk.md#docs-capstone-demo)：先核对运行状态再操作。

完成C4清单，逐项写原环境不变、新目录/身份、可信校验、实际状态和清退结果。验收须实际安装/运行/失败恢复证据；资料检查只验结构。现场解释为什么同hash不同workspace不能复用浏览器receipt，为什么restore库不能resume，为什么公网和R3不同。

补充：[GitHub中文依赖审查](https://docs.github.com/zh/code-security/concepts/supply-chain-security/dependency-review)、[秘密扫描](https://docs.github.com/zh/code-security/concepts/secret-security/secret-scanning)。默认只学习概念，不触发远程服务。


<a id="resources-capstone-reading-05-engineering-talk-and-career"></a>

<a id="resources-capstone-reading-05-engineering-talk-and-career-05工程表达与岗位差距把框架名变成能被追问的证据"></a>

### 05｜工程表达与岗位差距：把框架名变成能被追问的证据

预计阅读35–45分钟。实践是5/15分钟讲解、两场实际模拟和有限编码/SQL变体，不是背一份“高分回答”。

<a id="resources-capstone-reading-05-engineering-talk-and-career-1-先说能证明什么再说用了什么"></a>

#### 1. 先说能证明什么，再说用了什么

面试官需要知道你能解释、修改、验证哪段软件。五分钟讲解先用20秒定义产品范围，再沿一条请求讲前端→Node→SQL/队列→Python→引用/审批，最后挑一个真正困难的边界与证据。十五分钟增加备选方案、数据/状态、失败复盘和一条现场代码变体。

把“用了LangGraph、Redis、PostgreSQL”变成“取消确认前显示cancel_requested；迟到写入被generation/fence挡住；unknown费用不当0”。技术名可以说，但必须能定位合同、代码与实际断言。没有测试一个行为，不用“理论上都支持”回答追问。

反例：声称独立打造生产系统且用户增长50%，实际只是AI协作参考学习包。正确表达：仓库参考底座由AI协作制作；本人独立完成/修改的模块是__，看过但未独立实现的模块是__，线上部署/真实模型尚未验证。诚实分层通常比混淆贡献更可追问。

<a id="resources-capstone-reading-05-engineering-talk-and-career-2-一个难点用六句话讲完"></a>

#### 2. 一个难点用六句话讲完

1. 问题：刷新后内存taskId丢失，用户不知道后台还在跑。
2. 风险：自动重建可能重复费用/副作用，旧owner回调可能污染新页面。
3. 约束：本章只一个增量，不加API/schema，保留原授权和取消合同。
4. 选择：sessionStorage仅保存有界句柄，重验身份后GET，代次隔离。
5. 验证：纯/jsdom/真实Edge及额外POST=0，引用本次实际记录，不编测试数。
6. 限制：同tab、24h体验策略、storage可失败；不是跨设备历史或真实AI质量提升。

这是参考结构，不是用户已经完成的经历。讲自己的结果时填实际日期、commit/hash、测试命令和失败案例。没有独立完成就写“参考实现可演示，我正在独立练习此部分”。

<a id="resources-capstone-reading-05-engineering-talk-and-career-3-岗位差距不要变成不科学的百分比"></a>

#### 3. 岗位差距不要变成不科学的百分比

每行记录：要求→来源可见性/日期/校招或年限→代码与实测证据→独立/AI辅助/参考/未做→下一步。两个百度校招样本不代表你有2027资格，腾讯2年以上样本不能拿学习仓库替代工作年限；Node经验也不自动满足Go/Java。

从可见样本推断重视状态、权限、评测、成本和可靠性，是本路线判断，不是市场比例。官方页面壳没有技能正文，就标unverified，不从转载补成官方事实。不自动修改私人简历、投递或联系招聘者。

W64后选择一个分支：Go/Java业务后端、TS产品工程、AI系统可靠性或软件交付；再设12–16周目标，避免同时换三种语言。为具体缺口补基础，而不是从头重学全部CS。

<a id="resources-capstone-reading-05-engineering-talk-and-career-4-模拟面试必须有真实回答"></a>

#### 4. 模拟面试必须有真实回答

两套45–60分钟脚本在[C5目录](06-capstone-and-career.md#labs-capstone-05-career-and-interview-task)。可以自录或请AI扮演面试官，但脚本/参考答案存在不能算完成；记录实际回答、追问、卡顿、代码/SQL结果与下一次练习。

第一套问取消、断连、迟到结果、unknown费用和owner成功率；第二套问错误hash、门禁、坏候选回切和重建级别。不要在不安全环境现场跑故障：口头解释与真实演练记录分开，现场修改只用纯测试或本章专用SQLfixture。

评分按行为：能否给出合同/源码、识别未知、解释取舍、写边界代码、提出验证。0未展示，1复述术语，2能解释正常路径，3覆盖边界并有证据；没有模拟就留null，不输出“面试通过”。

<a id="resources-capstone-reading-05-engineering-talk-and-career-5-编码和sql训练重在变体"></a>

#### 5. 编码和SQL训练重在变体

选8–10道原创题，分散W55–64约8–10h。不刷完整Top100。常见变体：稳定去重保留首次；lower_bound处理同时间；top-k同分稳定；DFS不漏非连通环；LEFT JOIN不能因WHERE右表条件丢失零任务；成功率明确NULL/取消/空分母；窗口最新任务用id做tie-break；递归查询限深/挡环。

参考答案能运行只证明制作方解法；starter独立实现、边界测试与现场变体才证明你掌握。SQL字符串看起来对不能替代真实PG测试。本章实际SQL使用本连接TEMP教学关系、既有test非superuser迁移角色，不创建新独立role/schema、不reset业务库。正则guard是误操作防护，不是恶意SQL沙箱；READ ONLY阻断非TEMP写/DDL但仍允许TEMP写，且不限制该角色既有读权限，不能宣称数据库层只能读教学关系。

<a id="resources-capstone-reading-05-engineering-talk-and-career-6-入口实践和验收"></a>

#### 6. 入口、实践和验收

- [5分钟参考提纲](researchdesk.md#docs-capstone-talk-5min)、[15分钟参考提纲](researchdesk.md#docs-capstone-talk-15min)：内容可用，但贡献/未测项须自己改成事实。
- [状态合同](../projects/researchdesk/frontend/src/ai/contracts.ts)、[05验收](verification.md)、[AI限制](verification.md)：证据优先于框架堆叠。
- [C5任务与rubric](06-capstone-and-career.md#labs-capstone-05-career-and-interview-task)：有两场实际回答/复盘后才改learner状态。

验收：5/15分钟不超时；能现场定位和修改一段逻辑；练习选题/边界结果可追溯；两场模拟有实际记录；JD不混资格和能力；下一阶段只选一条分支。所有production、公网、真实AI和个人工作贡献只写已证实事实。

补充：[微软中文技术写作快速指南](https://learn.microsoft.com/zh-cn/contribute/content/style-quick-start)。面对读者先给结论和上下文，再给细节；少用“高可用、先进、可扩展”但没有约束的形容词。


## 练习与验收

- [C0｜先说明证据能证明什么](#labs-capstone-00-baseline-and-boundaries-task)
- [C1｜产品与交付审计](#labs-capstone-01-product-audit-task)
- [C2：刷新后只读恢复最近AI任务](#labs-capstone-02-engineering-improvement-task)
- [C3｜追一条固定源码检索链](#labs-capstone-03-source-reading-task)
- [C4：同版候选、受保护重建与公开边界](#labs-capstone-04-release-and-rebuild-task)
- [C5｜工程表达、两场模拟与下一步](#labs-capstone-05-career-and-interview-task)
- [十道原创编码 / SQL 练习](#labs-capstone-exercises-task)
- [06｜综合项目本地学习入口](#labs-capstone-readme)

<a id="labs-capstone-00-baseline-and-boundaries-task"></a>

<a id="labs-capstone-00-baseline-and-boundaries-task-c0先说明证据能证明什么"></a>

### C0｜先说明证据能证明什么

[本章入口](06-capstone-and-career.md#labs-capstone-readme) · [历史基线](verification.md)

4–6h，与C1共占W55–56的12–16h。读产品/证据讲义，打开05实际验收，不访问原始私有trace或个人简历。

<a id="labs-capstone-00-baseline-and-boundaries-task-任务"></a>

#### 任务

1. 将package/reference/learner/manual/real-ai/remote-ci/publication分别写入状态表。每个状态有原因；passed必须有真实对应证据，结构验证不能保证自填记录真实。
2. 从历史索引定位05 v2源码hash、平台、模式、run、真实断言和限制。解释为何v1失败不能被v2报告悄悄覆盖。
3. 在`starter/evidence.mjs`实现四个校验函数，合同参照 [测试](../labs/capstone/tests/evidence-contract.test.mjs)，不要导入参考答案充作自己的实现。
4. 用纯预检列出Node/Conda/native工具、磁盘和固定端口。ready不等于业务通过；新fixture不等于干净安装。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
node labs/capstone/check.mjs --group=evidence
node labs/capstone/check.mjs --reference --group=evidence
```

默认starter初始红是预期。运行检查不会启动数据库、访问真实模型或替你填写通过。验收时手写一个“旧hash＋新release”“同机fixture称全新机器”“页面壳填详细JD”的负例，并说明其危害。


<a id="labs-capstone-01-product-audit-task"></a>

<a id="labs-capstone-01-product-audit-task-c1产品与交付审计"></a>

### C1｜产品与交付审计

学时：与C0共享W55–56，本阶段8–10h；算法/SQL约1.5–2h已经含在双周12–16h内。材料/模板由AI协作制作，学员完成初始为pending。

<a id="labs-capstone-01-product-audit-task-输入与步骤"></a>

#### 输入与步骤

1. 阅读[讲义01](06-capstone-and-career.md#resources-capstone-reading-01-product-and-evidence)约40分钟；从三份OpenAPI和AI状态类型挑出三条旅程的授权/版本/副作用边界。
2. 用[范围模板](templates.md#labs-capstone-01-product-audit-scope-template)写一页产品说明，不增加PDF、多人协作或新SaaS；对照[参考审计](templates.md#labs-capstone-01-product-audit-reference-audit)，不能把其内容当你自己的实际测试结果。
3. 用[旅程与缺陷模板](templates.md#labs-capstone-01-product-audit-journey-and-defect-template)写合成前置、步骤、必须断言和风险。纸面审计不用启动服务；实际运行只走受保护test/reference新fixture，不能reset日常数据。
4. 用[JD差距模板](templates.md#labs-capstone-01-product-audit-jd-gap-template)重新采样五条适合自己的当前官方岗位；小样本[jd-samples.json](../labs/capstone/01-product-audit/jd-samples.json)只作2026-10-04起点，两个正文、一个索引、一个壳不能算五条完整JD。
5. 从审计选一项工程深化，默认同tab任务刷新找回；若选别项先说明范围/验收，不能同时做四方向。

<a id="labs-capstone-01-product-audit-task-提交"></a>

#### 提交

在`labs/capstone/submission/c1/`放自己的scope、journeys、defects、jd-gap。每条passed写版本/hash、mode、target、平台、时间和实际记录；只读源码结论标static-read，待运行标not-run/pending。

验收：范围不虚构生产成绩；三旅程能指出后端授权和引用版本；缺陷区分已复现/待验证；五JD目标不足如实保留；明确自己独立/AI辅助/参考部分。模板存在不等于学员通过。

现场追问：如果Bob直接调用Alice的taskId，拒绝在哪里发生？如果任务成功后原文修改，引用展示哪个版本？如果SSE断开，为什么不能再POST相同任务？


<a id="labs-capstone-02-engineering-improvement-task"></a>

<a id="labs-capstone-02-engineering-improvement-task-c2刷新后只读恢复最近ai任务"></a>

### C2：刷新后只读恢复最近AI任务

[第六章计划](06-capstone-and-career.md) · [应用参考入口](../projects/researchdesk/frontend/src/ai/reference/AiReference.tsx)

这是一个12–16小时的单项工程深化练习，不新增数据库/API，不保存结果，也不以浏览器存储授权。先画“未确认身份→确认owner→读句柄→GET服务端状态→按状态读取/订阅”的顺序，再做代码；`setUser`不等于旧闭包中的`user`已经更新。

<a id="labs-capstone-02-engineering-improvement-task-要完成什么"></a>

#### 要完成什么

实现 [starter/recent-task.mjs](../labs/capstone/02-engineering-improvement/starter/recent-task.mjs) 的两个真实TODO：严格解析有界句柄与容错存储。已有字段/常量属于接口，不是答案。只允许七个字段：`version / entry / mode / ownerId / taskId / savedAt / expiresAt`；最后两个是毫秒整数，24小时有效期由首次记住时确定，自动恢复不续期。

- UUID、版本、入口、模式、owner必须匹配；过期、未来时间、额外字段和过大原始字符串拒绝。
- owner来自验证过的`SafeUser.id`，不是username；taskId是不透明句柄，不是授权票据。
- 只清自己的命名key，不调用`clear()`。属性/get/set/remove分别可能抛异常，容错不能把失败改成成功。
- `forgetTask`只失效当前匹配task，不能让旧任务404删掉后来任务；网络/503不删句柄。
- 不存正文、问题、引用、结果、票据或秘密；后端仍在每次业务GET验证会话和owner。

<a id="labs-capstone-02-engineering-improvement-task-运行"></a>

#### 运行

从仓库根目录，先切换`.nvmrc`对应的Node24.21.0：

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use --silent
node --test --test-isolation=none labs/capstone/02-engineering-improvement/tests/recent-task.test.mjs
CAPSTONE_IMPLEMENTATION=reference node --test --test-isolation=none labs/capstone/02-engineering-improvement/tests/recent-task.test.mjs
```

第一条测试默认检查starter；初始失败是预期，不能为了交作业把默认入口切到reference。第二条只查看制作方机制参考，不证明自己完成。参考复用 [真正的纯模块](../projects/researchdesk/frontend/src/ai/reference/recent-task.ts)，无服务副作用、无新依赖。

应用回归在前端目录执行：

```bash
npm run typecheck
npm run test:ai:reference
npm run build
```

<a id="labs-capstone-02-engineering-improvement-task-独立验收与变体"></a>

#### 独立验收与变体

解释为什么“浏览器tab隔离”不等于授权，为什么任务`deadlineAt`不能作为终态保留期，为什么mount/unmount不删除句柄但logout要删除。选一个变体：改变owner、使存储拒绝、注入旧任务迟到404、或将有效期改为1小时；先写失败测试，再改实现。

提交自己的ADR与实测结论到学员submission；不要直接把 [参考ADR](templates.md#labs-capstone-02-engineering-improvement-reference-adr) 当成个人贡献。Edge/full/release/R2由受保护控制器另验收，纯测试和jsdom不能代替它们。


<a id="labs-capstone-03-source-reading-task"></a>

<a id="labs-capstone-03-source-reading-task-c3追一条固定源码检索链"></a>

### C3｜追一条固定源码检索链

双周12–16h内源码定向阅读3–4h，剩余用于比较、ADR、练习与表达；不部署完整RAGFlow，不新增第二个产品功能。学员完成初始pending。

<a id="labs-capstone-03-source-reading-task-阅读和实践"></a>

#### 阅读和实践

1. 阅读[讲义03](06-capstone-and-career.md#resources-capstone-reading-03-pinned-source-and-license)，在仓库根运行`node resources/capstone/verify.mjs`，记录九文件SHA检查结果；这不是上游运行通过。
2. 用[调用链模板](templates.md#labs-capstone-03-source-reading-chain-template)先写test断言，再追前端方法、URL、API前缀、鉴权/范围、Dealer、响应。对照[参考链与比较](templates.md#labs-capstone-03-source-reading-reference-chain-and-comparison)，每个箭头写固定路径/符号而非框架名。
3. 用[比较与ADR模板](templates.md#labs-capstone-03-source-reading-comparison-and-adr-template)比较授权、空过滤、检索输入、删除块、响应和失败；至少5行，无法确认写unknown。
4. 只作一个采用/不采用决定。默认不移植检索栈，可借鉴边界测试；新增测试须仍服务C2句柄改进，不能第二次扩大产品。明确不采用且有约束依据也是合格答案。
5. 用一段话说明Node换Go/Java时哪些合同保留、哪些取消/资源/并发机制须重验；不实际重写。

<a id="labs-capstone-03-source-reading-task-提交与验收"></a>

#### 提交与验收

自己的材料放`labs/capstone/submission/c3/`，不要改原件。至少：固定来源与检查记录、七步链、unknown列表、机制比较、ADR。不得把`insert_citations`画进当前retrieval请求，或把源码测试存在记为运行通过。

现场追问：这个前端方法请求哪个实际URL？文档ID为何在选定dataset范围内？metadata条件无匹配为何不应扩大成全量？分页在rerank时有什么约束？参考实现和上游租户模型为何不能直接互换？


<a id="labs-capstone-04-release-and-rebuild-task"></a>

<a id="labs-capstone-04-release-and-rebuild-task-c4同版候选受保护重建与公开边界"></a>

### C4：同版候选、受保护重建与公开边界

适用练习：W61–62，12–16小时，含本章分散编码/SQL练习；制作方安装器的编写成本不算学员重造底座任务。

<a id="labs-capstone-04-release-and-rebuild-task-机制"></a>

#### 机制

R1是在原workspace用已有运行时构建新产物和fixture；R2是在同机新源码副本安装依赖、新Conda prefix、新PG/Redis数据与配置并运行真实旅程；R3才是独立机器。三个等级不能互相改名。R2仍复用主机OS、nvm Node/已有Conda可执行文件、经可信预期SHA核验的官方归档和宿主Edge；它不是全新OS，也不是公网发布。

参考工具：`node labs/capstone/tools/rebuild.mjs preflight`仅检查公共闭包、工具、缓存SHA、资源及固定端口，不启动或安装服务。原站未知进程占端口时拒绝；本章协调锁只能串行化本章重建控制器，不声称阻止用户直接启动原workspace。

<a id="labs-capstone-04-release-and-rebuild-task-实验步骤"></a>

#### 实验步骤

先`source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use`。然后依次运行：

```bash
node labs/capstone/tools/rebuild.mjs preflight
node labs/capstone/tools/rebuild.mjs export
# 把上一条实际输出的 /tmp/rd-capstone-XXXXXX 填入；不使用别人的目录。
node labs/capstone/tools/rebuild.mjs bootstrap --workspace=/tmp/rd-capstone-XXXXXX
node labs/capstone/tools/rebuild.mjs verify --workspace=/tmp/rd-capstone-XXXXXX
node labs/capstone/tools/rebuild.mjs status --workspace=/tmp/rd-capstone-XXXXXX
```

export正向复制公共源码及ops全门禁需要的资源；源码hash必须与原副本一样，不复制`.local`运行状态/凭据/数据库/trace/个人资料。只对固定SHA官方归档缓存作单文件复制，便携Windows Node重新解包与校验`node.exe`，Windows客户端重新`npm ci`与短路径UNC/Edge探针。

bootstrap没有PG/Redis/API服务启动；Conda显式URL安装不会重新导出锁，pip执行hash锁和依赖一致性检查。PG/Redis从固定源码重新编译，并发2。native Conda显式快照没有独立逐包SHA，实际包元数据只能记录为有限完整性信息，不能冒充pip那样的完整hash锁。Windows npm的HTTPS证书失败不能禁TLS：C4按原e2e锁的全部26项检验resolved/SHA512 SRI，只下载Windows x64适用7包到新私有目录。UNC路径下npm cache add的绝对/相对file spec均可能重复共享名，故不使用这条链路：带独立CommonJS边界的私有生成器直接调用固定npm 11.19.0自带cacache 20.0.4，将再次核验URL/锁映射/SRI/SHA256/size的官方TGZ写入新cache的_cacache，然后按SRI非memoized读回校验；自有索引key不冒充HTTP响应元数据。同一私有PowerShell进程强制offline=true/prefer-online=false/strict-ssl=true，再调用未修改的原prepare脚本完成全新npm ci；offline miss仍失败，无镜像/联网fallback，不复制旧cache/node_modules。清单和私有import receipt保留每份TGZ实际SRI、SHA256和size，finally将新client/importer目录与文件收紧为700/600。缺少工具/资源/网络或短路径探针失败均保留pending/failed，不替换系统软件、不换Docker或Linux Chromium。4GiB是每份新副本上限，保留的失败重试副本额外容量另列，不能声称全部重试总计不超过4GiB。

verify串行初始化新test PG、0001–0004、pgvector/checkpoint、新Redis身份，然后副本独立构建、三轮Edge与真实负例、HTTP、观察、有界负载、另库恢复、full/release和实际坏候选回切。报告绑定副本root、sourceHash、新release和新run，不搬原05 receipt。finally收集本副本本次release下的所有browser轮次和main run，逐个验证私有marker、hash、模式、时间及合成fixture owner；坏候选还必须有精确syntheticBaseReleaseId/rollbackTarget绑定，只有bad前缀不授权清理。未知或验证前已有run不纳入。只精确清理本次全部fixture/应用，再停止自身原生进程；有未cleaned owned run时保留PG/Redis及协调锁，不因主运行receipt缺失就漏掉浏览器孤儿。部分启动未记录fixture/cleaned时保留待核验，不擅自补cleaned。保留所有副本、报告、数据库与坏候选。失败后用`stop`核对清理；一次副本验收只允许一次verify尝试，新尝试新export，旧失败不覆盖。

```bash
node labs/capstone/tools/rebuild.mjs stop --workspace=/tmp/rd-capstone-XXXXXX
node --test --test-isolation=none labs/capstone/tests/rebuild-safety.test.mjs
```

防护测试不安装或启动PG/Redis/应用，但会在新标记私有临时目录中创建短命Unix socket监听和FIFO等IPC夹具，socket测试结束会关闭监听；它们不是“纯计算、无服务副作用”。小型文件/目录夹具保留便于审查，不做递归删除。

Windows官方TGZ传输只对本次明确curl退出35、无取消/资源/TERM/清退异常的完整记录作最多3次尝试（短退避1秒、2秒）。curl内部retry=0，兼容7.68.0，不叠加隐藏重试；每次独立partial与私有日志，既有failed step保持failed，即使后续恢复也不改名为通过。退出60等其他错误、操作者取消、资源不足和随后SRI不符均不重试；传输成功仍须锁内摘要验证。TLS校验、官方源和新cache边界不变，旧失败副本及不成功的partial保留，4GiB仍只指每副本。

<a id="labs-capstone-04-release-and-rebuild-task-学员提交"></a>

#### 学员提交

制作自己的`submission/rebuild.md`：列出候选与source/coreHash、实际运行时间/平台、R1/R2/R3状态、每步结果和一条故障→证据→恢复→限制；不要只粘贴绿色截图。填[重建清单](templates.md#labs-capstone-04-release-and-rebuild-rebuild-checklist)，自己解释为什么fixture新账户不是新安装环境、源码相同为何旧运行receipt不能复用。参考工具通过不自动完成学员提交。

<a id="labs-capstone-04-release-and-rebuild-task-易错与验收"></a>

#### 易错与验收

Linux资源扫描以O_NOFOLLOW目录描述符短路径计量GNU configure主动创建的超PATH_MAX深树，不跳过长目录或放宽外链保护；生产者瞬时删除入口的ENOENT只留待下次/步尾扫描，其他文件系统或边界异常仍停止。resourceErrorEvidence区分真实预算不足与底层系统/输出安全错误，不把所有扫描错误改名为预算不足。

运行中的唯一特殊文件例外是本副本test PG的确切`.local/backend/clusters/test/socket/.s.PGSQL.15433`：每次采样按实体私有marker/目录、PIDfile与socket.lock、PG18.6进程UID/exe/同出生时间/数据目录及端口和socket启动参数联合验证，再绑定socket类型/700权限/UID/dev/inode，并在扫描后复核。PG启动时PIDfile的socket行尚空只在完整同PID的socket.lock已写好时允许；不依赖稍后才登记的services ledger。扫描中该叶节点刚出现最多重验重扫一次，其他socket、FIFO、设备或已声明socket被换成链接/另一inode仍拒绝；部分启动失败仍走原finally登记与精确stop，不要求数据库ready才能清退。

预留至少6GiB可用磁盘、2GiB可用内存；副本新增文件逻辑字节上限4GiB，每步前后及运行中约每5秒抽样，报告是抽样最大值/最小可用量，不是连续峰值测量；不自动删原备份腾空间。操作者SIGTERM/单次Ctrl-C先请求精确工具组停止，再走本轮清理。若原出生时间子进程/服务仍存活，协调锁保留且标cleanup-pending；`stop --workspace=本轮路径`只能收回本副本已退出协调者的锁并停止严格身份匹配的残留工具/服务，不能“解锁任意旧目录”。Windows自动化被外部强制中断时可能留下隔离测试上下文，不能凭Linux PID停止就声称宿主浏览器已清理；不自动杀日常Edge，需保持人工核查pending。失败日志可能含DSN或进程内容，只放私有目录，公共作品只写审查摘要。工具是防误操作合同，不是抵抗恶意仓库代码的安全沙箱；个人输入、模型key、真实工作资料不进入fixture。

参考验收：防护测试（含私有临时IPC夹具）、R1新版本门禁、R2真实安装/旅程/恢复及精确cleanup各有独立证据。没有执行R2时保持not-run/pending。公网、远程CI、真实模型、学员独立安装/讲解、外部试用分别记状态，不能被参考PASS带绿。

<a id="labs-capstone-04-release-and-rebuild-task-中文来源与本地入口"></a>

#### 中文来源与本地入口

[原生运行手册](05-testing-delivery-operations.md#environments-ops-readme)、[本章学习路线](#学习路线)、[GitHub中文依赖审查](https://docs.github.com/zh/code-security/concepts/supply-chain-security/dependency-review)。本页为本仓库原创中文实践说明，不复制外部全文。


<a id="labs-capstone-05-career-and-interview-task"></a>

<a id="labs-capstone-05-career-and-interview-task-c5工程表达两场模拟与下一步"></a>

### C5｜工程表达、两场模拟与下一步

W63–64共12–16h，十道练习的8–10h总量已分散在五个双周块内，不是本阶段再额外刷完整Top100。初始learner=pending；脚本存在或参考测试通过不等于模拟完成。

<a id="labs-capstone-05-career-and-interview-task-实践"></a>

#### 实践

1. 阅读[讲义05](06-capstone-and-career.md#resources-capstone-reading-05-engineering-talk-and-career)，根据真实贡献改写[5分钟](researchdesk.md#docs-capstone-talk-5min)和[15分钟](researchdesk.md#docs-capstone-talk-15min)提纲。标本人独立、AI辅助、参考和未做；不把参考包换成虚构工作经历。
2. 做[模拟A](templates.md#labs-capstone-05-career-and-interview-mock-a-reliability-and-sql)与[模拟B](templates.md#labs-capstone-05-career-and-interview-mock-b-release-and-rebuild)，每场45–60分钟，可自录或AI扮演面试官。现场代码只用纯练习/本章本连接TEMP SQL教学fixture，故障可口头解析实际历史，不现场破坏数据。SQL使用既有test非superuser迁移角色；READ ONLY与正则guard不是恶意SQL沙箱，也不撤销角色既有读权限。
3. 用[rubric](templates.md#labs-capstone-05-career-and-interview-rubric)及[复盘模板](templates.md#labs-capstone-05-career-and-interview-review-template)记录实际回答、追问、运行结果与下次练习；没做保持null/pending。
4. 选择8–10道原创算法/SQL及变体，提交自己starter和实际检查；参考通过不能作为本人完成。
5. 按[C1 JD差距模板](templates.md#labs-capstone-01-product-audit-jd-gap-template)更新实际岗位样本，结合[next-step模板](templates.md#labs-capstone-05-career-and-interview-next-step-template)只选一条W64后分支。

<a id="labs-capstone-05-career-and-interview-task-学员提交"></a>

#### 学员提交

`labs/capstone/submission/c5/`：talk-5min、talk-15min、mock-a-review、mock-b-review、selected-exercises、jd-gap、next-step。录音/个人回答含个人信息时私有保存，公共submission只放自己审查后的文字；本章不录制、不上传或修改简历。

验收：两次实际模拟有日期/时长/回答和复盘；能定位一条合同、现场修改变体并测试；岗位不足如实记；没有无依据匹配率/生产收益；下一分支有12–16周单一目标。不要将“AI模拟反馈”写成真实招聘结果。


<a id="labs-capstone-exercises-task"></a>

<a id="labs-capstone-exercises-task-十道原创编码--sql-练习"></a>

### 十道原创编码 / SQL 练习

[第六章入口](06-capstone-and-career.md#labs-capstone-readme) · [SQL合成fixture](../labs/capstone/exercises/fixture.sql)

总共8–10h，从W55起每双周约1.5–2h，选8–10题；E6是提升题，可用自己设计的变体替换。题面和代码为本仓库原创，不复制力扣或Hello算法；默认starter，不静默加载答案。

<a id="labs-capstone-exercises-task-输入输出与验收"></a>

#### 输入、输出与验收

| 题目 | 自己实现的合同 | 复杂度 / 追问 |
| --- | --- | --- |
| E1 | `stableFrequency(ids)`返回`[{id,count}]`，按首次出现顺序，空数组返回空，非法ID报错 | O(n)时间/O(u)空间；如何流式更新但保持顺序？ |
| E2 | `lowerBound(numbers,target)`返回首个≥target的索引或length；输入前置为有限、非递减数字，重复返回最左；不扫描校验排序 | O(log n)；若时间戳同值，如何定义分页游标？ |
| E3 | `stableTopK(items,k)`按score降序返回最多k个，同分按输入顺序；不修改输入，k=0为空；用有界堆 | O(n log k+k log k)、O(k)；排序oracle为何适合测试而非大输入？ |
| E4 | `breadthLevels(nodes,edges,start)`按BFS访问顺序返回id/depth；只报告可达点，重复边去重，缺点报错 | O(V+E)；依赖距离不等于所有前置都完成 |
| E5 | `dependencyCycle(nodes,edges)`返回一条首尾重复的环路径，或null；覆盖全部分量、自环，避免深递归栈 | O(V+E)；找到环与返回拓扑序是不同任务 |
| E6 | `selectEvidence(items,budget)`返回value/tokens/ids；每项最多一次，允许tokens=0，价值相等保留已有解；预算≤10000、项≤100 | DP数值转移O(nB)，当前参考保存路径数组有额外复制成本；不是语义检索质量优化 |
| E7 | 查询Alice每份文档的任务数，包含零任务，JOIN同时约束owner，按id排序 | owner来自参数而非硬编码；LEFT JOIN的过滤位置有何影响？ |
| E8 | 每owner成功率：仅succeeded/failed进分母，取消/queued排除；无完成任务为NULL，包含empty owner | 分母口径先定义；NULL不等于0% |
| E9 | 每owner最新任务；created_at同值取较大id；按owner排序 | row_number与rank为何不同？为什么还需索引/快照？ |
| E10 | 从a出发，最长4条边，返回每点最短depth并排序；记录path拒绝环，不无限递归 | 路径数量可能增长；深度上限与MAX_RECURSION不是一个概念 |

SQL参数和预测见 [参考合同](../labs/capstone/exercises/expected.json)，数据均为合成。练习只查询本连接TEMP教学关系，正则guard拒绝常见业务schema/写入/多语句误操作。实际连接是既有test迁移角色，非superuser且无createdb/createrole，但它仍有原业务迁移权限；**不是新建的仅教学表只读角色，也不是恶意SQL沙箱**。READ ONLY能阻断非TEMP写入/DDL，却不限制原有读取权限，PG还允许在该事务中写TEMP；真实负例验证的是非TEMP CREATE被25006拒绝。有statement timeout，TEMP数据随连接关闭消失，不调用reset。不要在此执行不可信SQL或把它作为安全隔离平台。

<a id="labs-capstone-exercises-task-运行"></a>

#### 运行

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
node labs/capstone/check.mjs --group=algorithms
node labs/capstone/check.mjs --reference --group=algorithms
```

SQL需要02–04已初始化并迁移的原生test环境。先结束C4的R2验证，避免固定端口冲突；不调用init/reset，也不用恢复库替代可登录的test库。先只读检查：

```bash
bash scripts/backend-db.sh status test
```

若输出`target="test"`且`running=false`，才由受保护控制器执行以下start；若`running=true`，核对它没有其他使用者，直接执行SQL，不能最后擅自停止别人正在用的服务。未知占用或身份检查失败时停止操作。

```bash
# 仅在上述状态确认为本项目test已停止时执行。
bash scripts/backend-db.sh start test
node labs/capstone/tools/sql-exercises.mjs --target=test --mode=learner
# starter初始exit1是TODO预期；下面的参考对照独立执行。
node labs/capstone/tools/sql-exercises.mjs --target=test --mode=reference
```

SQL工具只连接、不启动或停止PG；关闭连接即清除本次TEMP关系。若本次由自己启动了PG，且已关闭使用它的应用/连接，再精确停止：

```bash
bash scripts/backend-db.sh stop test
```

先做starter；参考只用于对照或制作方验收。过测后合上答案，改变同分排序、状态分母、遍历起点或预算之一，重写一条测试并解释复杂度。此处运行通过不自动代表模拟面试或独立能力通过。


<a id="labs-capstone-readme"></a>

<a id="labs-capstone-readme-06综合项目本地学习入口"></a>

### 06｜综合项目本地学习入口

[学习路线](#学习路线) · [中文资料](06-capstone-and-career.md#resources-capstone-readme) · [参考验证范围](verification.md)

W55–64，60–80h。不是新产品/新框架课程：在已有ResearchDesk收尾，独立解释并修改代码，形成诚实的工程证据。默认无Docker、无真实模型费用；使用Node24/nvm、独立Conda、原生PG/Redis和已授权Windows Edge客户端。

| 阶段 | 任务 | 主要本地产物 |
| --- | --- | --- |
| C0 | [基线与边界](06-capstone-and-career.md#labs-capstone-00-baseline-and-boundaries-task) | 状态/版本绑定练习、历史证据索引 |
| C1 | [产品审计](06-capstone-and-career.md#labs-capstone-01-product-audit-task) | 三旅程、范围、缺陷/JD差距模板 |
| C2 | [工程改进](06-capstone-and-career.md#labs-capstone-02-engineering-improvement-task) | 最近任务只读恢复、starter/reference、红绿测试 |
| C3 | [源码阅读](06-capstone-and-career.md#labs-capstone-03-source-reading-task) | 九文件固定RAGFlow链、比较与ADR |
| C4 | [发布与重建](06-capstone-and-career.md#labs-capstone-04-release-and-rebuild-task) | 新RC门禁、同机隔离副本、运行与演示说明 |
| C5 | [表达与岗位](06-capstone-and-career.md#labs-capstone-05-career-and-interview-task) | 讲解/两套模拟面试、能力差距、下一轮选择 |
| 每周 | [十道原创算法/SQL](06-capstone-and-career.md#labs-capstone-exercises-task) | 选8–10题，共8–10h，已计入上述预算 |

<a id="labs-capstone-readme-默认学员答案显式选择"></a>

#### 默认学员，答案显式选择

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
# 不安装或启动PG/Redis/应用；防护测试含自己的临时文件与Unix socket夹具。
node labs/capstone/check.mjs
node labs/capstone/check.mjs --reference
node labs/capstone/check.mjs --reference --group=materials
```

初始starter TODO导致红色是预期；reference通过不能视作本人通关。防护测试会关闭本次私有临时IPC夹具，不接触已有数据库/应用。[SQL练习](06-capstone-and-career.md#labs-capstone-exercises-task-运行)另需按前置步骤检查并启动test PG，先执行learner，再按需对照reference；不包含在纯检查成绩中。浏览器/发布门禁按C4运行手册单独实测，不能从纯测试推断。

自己的结果放 [submission](templates.md#labs-capstone-submission-readme)。不要粘贴env、简历、公司数据、原始trace、账号或key。参考作品见 [产品说明](researchdesk.md#docs-capstone-product)，它是AI协作制作的学习样机，不是你的真实简历或生产工作经历。

package/reference/learner/manual/real-ai/remote-ci/publication分开；真实AI适配器未实现，公网/远程CI/简历修改不自动启动。具体已做与未做见制作方验收，不把模板或历史记录当成新实验。
