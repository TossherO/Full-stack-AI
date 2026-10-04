# 学习与交付模板

[学习入口](../README.md) · [验证范围](verification.md) · [资料许可](sources.md)

按章节需要复制相应模板到自己的学习记录或 `labs/capstone/submission/`，填写实际结果，不直接修改参考模板。模板、参考答案和模拟面试脚本的存在不代表已经完成作业。

## 目录

- [练习与验收](#练习与验收)

## 练习与验收

- [当前JD与差距｜学员模板](#labs-capstone-01-product-audit-jd-gap-template)
- [旅程与缺陷｜学员模板](#labs-capstone-01-product-audit-journey-and-defect-template)
- [C1参考审计｜静态读码示例，不是学员实测](#labs-capstone-01-product-audit-reference-audit)
- [一页产品范围｜学员模板](#labs-capstone-01-product-audit-scope-template)
- [ADR C2-001：同tab最近任务的有界只读恢复（制作方参考）](#labs-capstone-02-engineering-improvement-reference-adr)
- [固定调用链｜学员模板](#labs-capstone-03-source-reading-chain-template)
- [机制比较与ADR｜学员模板](#labs-capstone-03-source-reading-comparison-and-adr-template)
- [C3参考：检索链、机制比较与不采用ADR](#labs-capstone-03-source-reading-reference-chain-and-comparison)
- [R2实际重建记录模板（初始pending）](#labs-capstone-04-release-and-rebuild-rebuild-checklist)
- [模拟A｜取消、断连、迟到结果与SQL](#labs-capstone-05-career-and-interview-mock-a-reliability-and-sql)
- [模拟B｜源码身份、门禁、回切与重建](#labs-capstone-05-career-and-interview-mock-b-release-and-rebuild)
- [W64后单一分支｜学员模板](#labs-capstone-05-career-and-interview-next-step-template)
- [一场模拟复盘｜学员模板](#labs-capstone-05-career-and-interview-review-template)
- [模拟复盘评分说明](#labs-capstone-05-career-and-interview-rubric)
- [学员提交区：初始pending](#labs-capstone-submission-readme)
- [人工演示清单（待执行）](#labs-frontend-07-performance-and-handoff-demo-checklist)
- [ResearchDesk 前端交接 README 模板](#labs-frontend-07-performance-and-handoff-handoff-template)
- [手工性能记录模板（未测量）](#labs-frontend-07-performance-and-handoff-performance-template)

<a id="labs-capstone-01-product-audit-jd-gap-template"></a>

<a id="labs-capstone-01-product-audit-jd-gap-template-当前jd与差距学员模板"></a>

### 当前JD与差距｜学员模板

状态：pending。采样目标5条适合自身资格的当前官方正文；实际完整正文数量 __，索引 __，未核验壳 __；原因 __。不凑数、不投递、不推定毕业资格或工作年限。

| 公司/岗位/职位ID | URL/实际获取日期 | 可见程度 | 校招/社招、年限与资格 | 必须/优先 | 原要求简述 | 代码/实测证据 | 独立/AI辅助/参考/未做 | 下一动作 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| __ | __ | __ | __ | __ | __ | __ | pending | __ |

腾讯等社招2年以上不能由课程时间替代；Node不会自动满足Go/Java。未知字段写unknown，官方索引写index-only，页面壳不计完整JD。结论是本人的下一步设计，不是市场统计、匹配百分比或录用保证。


<a id="labs-capstone-01-product-audit-journey-and-defect-template"></a>

<a id="labs-capstone-01-product-audit-journey-and-defect-template-旅程与缺陷学员模板"></a>

### 旅程与缺陷｜学员模板

状态：pending；填写日期：__；mode/target：__；release/sourceHash：__；实际平台：__。

| 旅程 | 合成前置/身份 | 步骤 | 必须断言 | 不能发生 | 实测记录/状态 |
| --- | --- | --- | --- | --- | --- |
| 资料/笔记 | __ | __ | owner与版本 __ | 跨owner/覆盖 __ | pending |
| 问答/引用 | __ | __ | 固定原文 __ | 重复POST/错引用 __ | pending |
| 审批/取消 | __ | __ | hash/版本/fence __ | 自动批准/迟到写入 __ | pending |

| 缺陷/风险ID | 优先级理由 | 可复现步骤 | 预期/实际 | actual或待验证 | 版本证据 | 修复/未解决 |
| --- | --- | --- | --- | --- | --- | --- |
| __ | __ | __ | __ | pending | __ | __ |

不可把纯阅读发现自动记为实测漏洞。P0优先考虑授权/错误副作用，P1体验与可恢复性，P2展示；要根据实际影响而非模板自动定级。不能为演示而删除失败记录。


<a id="labs-capstone-01-product-audit-reference-audit"></a>

<a id="labs-capstone-01-product-audit-reference-audit-c1参考审计静态读码示例不是学员实测"></a>

### C1参考审计｜静态读码示例，不是学员实测

来源：AI协作制作，2026-10-04；参考仓库公共合同及05历史验收。本表的static-read指代码审计，history-only指历史参考成绩；本章新候选需另执行。

| 项目 | 审计结论/依据 | 状态与下一步 |
| --- | --- | --- |
| 范围 | 合成纯文本资料、版本、后台任务、固定引用、人工整理审批；不做支付/OCR/多人协作 | static-read；与[参考范围](researchdesk.md#docs-capstone-product)一致 |
| 双用户越权 | 服务端owner范围是合同，UI隐藏不是授权 | history-only：看[05验收](verification.md)；新候选另验 |
| 引用 | AiCitation包含sourceVersionId/documentVersion/start/end/quote；code points与快照必须保持 | static-read：[AI类型](../projects/researchdesk/frontend/src/ai/contracts.ts) |
| 刷新找回 | 选定单项增量：同tab有界句柄，仅GET恢复，后端仍鉴权 | 新实现/实测以[本章验收](verification.md)为准，不预填passed |
| 整理建议 | waiting_approval不等于执行；不能自动批准或重放 | static-read；需状态/fence回归 |
| 模型 | fake-v1/mock-v1，真实provider适配器不存在 | real-ai=pending；不只填key启用 |
| 发布 | 05有实际本地门禁/恢复/坏候选回切；无公网/远程CI证据 | history-only；publication和remote-ci not-run |
| 重建 | 既有bundle不自包含；同机副本目标R2，跨机R3另选 | 本章实际级别按证据，不把新fixture当新环境 |

参考缺口优先级（不是新发现的漏洞）：权限/重复副作用风险先于找回体验；刷新手动输入为默认P1改进；真实AI、Go/Java、公开部署是明示未做的能力边界，不偷偷加入单项增量。

岗位起点为[jd-samples.json](../labs/capstone/01-product-audit/jd-samples.json)：2个完整官方正文+1官方索引+1未核验壳。不能说已完成5JD采样；不论原岗位星数或平台热度，训练重点是可追问的链路、状态和验证。该判断是学习设计，不是人才市场比例。


<a id="labs-capstone-01-product-audit-scope-template"></a>

<a id="labs-capstone-01-product-audit-scope-template-一页产品范围学员模板"></a>

### 一页产品范围｜学员模板

状态：pending；作者/实际填写日期：__。本模板不是已完成作业或个人经历。

用户和问题：__；这是一套本地学习产品/其他（据实际填）：__。

三条核心旅程：资料与笔记 __；授权问答与原文引用 __；人工审批整理 __。

输入/授权边界：资料类型 __；owner验证 __；版本固定 __；敏感资料禁止项 __。

费用/效果：当前模型 __；工程回归 __；真实语义质量 __；费用unknown口径 __。

明确不做：__。运行环境/发布级别：__（不得混R1/R2/R3或本地/公网）。

本人贡献：独立完成 __；AI协作 __；仅参考/静态阅读 __；尚未做 __。

| 承诺 | 合同/代码入口 | release/sourceHash与实际证据 | 限制/状态 |
| --- | --- | --- | --- |
| __ | __ | __ | pending |

下一项工程增量与选择依据：__；接受的负面后果：__；验收命令/人工动作：__。


<a id="labs-capstone-02-engineering-improvement-reference-adr"></a>

<a id="labs-capstone-02-engineering-improvement-reference-adr-adr-c2-001同tab最近任务的有界只读恢复制作方参考"></a>

### ADR C2-001：同tab最近任务的有界只读恢复（制作方参考）

日期：2026-10-04。状态：已实现；浏览器/新RC门禁另记，不能从本ADR推断已通过。

<a id="labs-capstone-02-engineering-improvement-reference-adr-问题与证据"></a>

#### 问题与证据

仅把任务ID放在组件内存中，刷新后就无法找回正在执行的任务。改进目标是在同tab中恢复同一个任务句柄，并证明恢复不会再次提交、取消或批准业务动作。

<a id="labs-capstone-02-engineering-improvement-reference-adr-方案比较"></a>

#### 方案比较

| 方案 | 优点 | 代价/边界 |
| --- | --- | --- |
| 保持手工粘贴 | 无存储、代码最少 | 丢失任务发现入口，易误以为要重新提交 |
| 有界sessionStorage句柄 | 无新API/schema，tab内可刷新找回 | 存储可能拒绝、opener可能复制、跨tab身份cookie会改变；必须重验授权 |
| 服务端任务历史 | 跨设备发现、多任务检索 | 新API/分页/权限/产品范围，不适合本次单项增量 |

选择第二项，只存格式版本、入口/模式、verified ownerId、taskId和24h时间界限。不是安全授权或任务执行截止策略，不延长TTL，不以结果正文填充缓存。

<a id="labs-capstone-02-engineering-improvement-reference-adr-顺序与失败语义"></a>

#### 顺序与失败语义

1. mount/刷新暂时清UI、关闭旧订阅、提升identity/choice代次，但不删除待恢复句柄。
2. CSRF和`me`成功后，显式传`SafeUser`给恢复流程，避免依赖setState后的旧closure。
3. owner/模式匹配且句柄合法才GET任务；再按服务端状态读结果/审批或订阅。没有create/cancel/approval POST。
4. logout/401清身份与句柄；任务GET403/404失效对应句柄；网络/503保留手工重试入口。无关结果接口404不清任务句柄。
5. identity与choice检查阻止迟到回调写页面/存储。StrictMode、卸载、刷新不续期、不隐式取消。

`sessionStorage`属性及get/set/remove任一拒绝均降级手工查询。remove拒绝时无法声称物理存储已清空，但UI清空、代次失效与后端授权仍有效；新登录必须重新`me`/服务端验证。其他功能key不动。

<a id="labs-capstone-02-engineering-improvement-reference-adr-结果与限制"></a>

#### 结果与限制

该方案不新增依赖、API或schema，也不改变CSRF/CORS策略。身份失效后显式登录必须重新获取当前CSRF，不能依赖旧token或自动重放写请求。

纯机制/jsdom测试证明合同与回归，不是实际Edge、生产SLA、性能改善或真实模型质量证据。默认入口仍为学员TODO；源码变化要求新release同版验收，不能套用旧receipt。参考结果与本次整理的检查范围统一见[验证说明](verification.md)，实现过程见[开发记录](development-history.md)。

更换Go/Java后句柄协议可保留，服务端会话、owner查询、状态机、SSE和取消/资源机制仍须逐项重新验证，不能仅因OpenAPI相同就宣称可靠性相同。


<a id="labs-capstone-03-source-reading-chain-template"></a>

<a id="labs-capstone-03-source-reading-chain-template-固定调用链学员模板"></a>

### 固定调用链｜学员模板

状态pending；实际作者/阅读日期 __；repository __；version __；完整commit __；本地verify实际结果 __。未运行上游测试：not-run。

| 步骤 | 固定路径/符号/行范围 | 输入 | 输出/异常 | 下一个实际调用 | 证据或unknown |
| --- | --- | --- | --- | --- | --- |
| 测试入口 | __ | __ | __ | __ | __ |
| 前端服务 | __ | __ | __ | __ | __ |
| URL/前缀 | __ | __ | __ | __ | __ |
| 鉴权 | __ | __ | __ | __ | __ |
| dataset/document范围 | __ | __ | __ | __ | __ |
| 检索执行 | __ | __ | __ | __ | __ |
| 响应映射 | __ | __ | __ | __ | __ |

unknown清单：白名单外的授权实现 __；数据库/引擎内部 __；模型真实表现 __；其他 __。

我读到的测试断言 __；我实际运行的上游测试 __（未做填not-run）；不能从retrieval推出的生成/引用行为 __。


<a id="labs-capstone-03-source-reading-comparison-and-adr-template"></a>

<a id="labs-capstone-03-source-reading-comparison-and-adr-template-机制比较与adr学员模板"></a>

### 机制比较与ADR｜学员模板

状态pending；实际作者/日期 __；本地candidate/hash __；RAGFlow固定commit __。

| RAGFlow机制/固定证据 | ResearchDesk合同/代码 | 相同/不同 | 移植风险 | 采用/不采用及范围 |
| --- | --- | --- | --- | --- |
| 授权/owner-tenant | __ | __ | __ | __ |
| 空集合/metadata | __ | __ | __ | __ |
| 删除范围 | __ | __ | __ | __ |
| 输入/排序/分页 | __ | __ | __ | __ |
| 响应/引用 | __ | __ | __ | __ |

<a id="labs-capstone-03-source-reading-comparison-and-adr-template-adr-c3-"></a>

#### ADR-C3-__

状态：proposed；问题 __；约束 __；已知 __；unknown __。

方案A __；方案B __；方案C __（可以包含不采用）。选择 __；原因与反对理由 __；负面后果 __。

只在C2范围内的变动/没有变动 __；实际验证 __（未跑填not-run）；重新考虑条件 __。

Node→Go/Java：可保留的OpenAPI/SQL/授权合同 __；须重验的线程/取消/连接池/SSE/资源边界 __；不实施重写。


<a id="labs-capstone-03-source-reading-reference-chain-and-comparison"></a>

<a id="labs-capstone-03-source-reading-reference-chain-and-comparison-c3参考检索链机制比较与不采用adr"></a>

### C3参考：检索链、机制比较与不采用ADR

AI协作制作的静态阅读参考，2026-10-04；不是学员独立成果。上游固定`a024bea0cd93f39e6652a42bf84dd20c55bc560b`，九文件233855字节，官方raw二次SHA一致；上游执行not-run。

<a id="labs-capstone-03-source-reading-reference-chain-and-comparison-一条实际检索响应链"></a>

#### 一条实际检索响应链

1. `test/testcases/restful_api/test_retrieval.py`：`test_dataset_search_rest_endpoint`比较dataset搜索和`/retrieval`；`test_retrieval_requires_auth_contract`断言401；读取但未执行。
2. `web/src/services/knowledge-service.ts:184`：`retrievalTest`归一化dataset/document/page_size等参数，约221行POST。
3. `web/src/utils/api.ts:264`：实际URL`/api/v1/datasets/search`。`api/apps/__init__.py:363`加载restful_apis前缀；API_VERSION定义未纳入包，前端路径和测试交叉支持当前v1。
4. `api/apps/restful_apis/chunk_api.py:333`：三alias和login/add_tenant_id装饰，dataset accessible检查在请求检索前；可选document_ids逐个检查属于选定dataset。
5. 同控制器处理metadata无匹配、参数类型/上限和模型配置；491–509行调用`settings.retriever.retrieval`。具体accessible内部和模型内部不在九文件，需要扩展阅读才可判断。
6. `common/settings.py:475`初始化`search.Dealer(docStoreConn)`；`rag/nlp/search.py:593`的Dealer.retrieval执行召回、删除文档chunk清除、排序、阈值和分页，模型rerank限制page=1。
7. 控制器528–538行移除vector，映射chunk_id→id/content_with_weight→content/doc_id→document_id后返回`get_result(data=ranks)`。

原件与完整导读：[讲义03](06-capstone-and-career.md#resources-capstone-reading-03-pinned-source-and-license)。这是retrieval响应，不是完整生成引用链；未发现当前端点调用`insert_citations`，不能画进去。

<a id="labs-capstone-03-source-reading-reference-chain-and-comparison-机制比较静态证据不宣称质量提升"></a>

#### 机制比较（静态证据，不宣称质量提升）

| 上游机制 | ResearchDesk合同 | 差异/风险 | 决定 |
| --- | --- | --- | --- |
| controller先dataset accessible，再document归属 | Node先按owner筛候选，Python只收授权源 | tenant和owner策略不完全等价；不能移植字段名就认为安全 | 保留本地授权边界，不搬授权实现 |
| metadata无匹配避免放开到全量 | 无授权资料应拒绝或空证据，不扩大候选 | 空列表和未限定`None`容易混淆 | 借鉴测试思路；不新增检索功能 |
| Dealer在rerank前prune已删文档chunk | 引用固定sourceVersion且必须绑定当前授权 | 检索删除和已有快照引用不是同一语义 | 不照抄删除策略，分别测当前权限和版本 |
| 不同引擎排序、rerank窗口/阈值/分页 | mock32维/RRF、topK5与确定性tie-break | 引入真实模型/引擎需预算和评测，静态读码无质量结论 | 不替换检索栈 |
| response id/content/document_id映射 | AiCitation包含sourceVersionId/documentVersion/code-point区间 | chunk命中不等于模型生成引用，字段不一一对应 | 保留严格引用合同 |
| 异常转统一server/data error | 前端区分401/403/404和暂时失败，恢复不得重复POST | 一律把错误当logout会丢句柄并误导用户 | 在C2错误分类测试中关注，不扩API |

<a id="labs-capstone-03-source-reading-reference-chain-and-comparison-adr-c3-001不移植ragflow检索栈"></a>

#### ADR-C3-001｜不移植RAGFlow检索栈

状态：reference decision，不代表学员已认可/完成；日期2026-10-04。

问题：读到上游多引擎、rerank和metadata后，是否替换当前检索或新增产品功能？

约束：本章只一个交互可靠性增量；真实provider尚不存在；无RAGFlow部署资源/测量；保留OpenAPI、版本引用和owner合同。备选：A完整引入上游（超范围/新增依赖）；B移植局部代码（需重新证明租户、模型和引用语义）；C仅用调用链帮助边界思考，不移植。

选择C。正面后果：学习源码但维持可重建与可验预算。负面后果：不获得上游真实模型或引擎能力，也无法宣称上游性能/质量。在C2保持“暂时网络错不使句柄失效；无关404不清句柄；任务403/404才失效”的范围测试思想即可，实际覆盖以本章测试记录为准。

重新考虑条件：明确真实检索需求、provider预算/数据条款、代表数据集和对照评测，另开计划，不从本参考直接升级生产。

语言迁移：OpenAPI语义、SQL约束、授权与幂等可保留为兼容合同；Go/Java的取消传播、线程/连接池/SSE回收与错误分类需重验。本章未做迁移。


<a id="labs-capstone-04-release-and-rebuild-rebuild-checklist"></a>

<a id="labs-capstone-04-release-and-rebuild-rebuild-checklist-r2实际重建记录模板初始pending"></a>

### R2实际重建记录模板（初始pending）

不要把此模板标为测试报告；仅在实际执行后填字段。运行日志/凭据/SQL备份和浏览器原始trace不得复制到这里。

| 核对项 | 实际记录 | 状态 |
| --- | --- | --- |
| 源码副本真实路径、marker、uid、唯一run | 待填写 | pending |
| 公共正向白名单、源/副本sourceHash一致 | 待填写 | pending |
| Node/npm、Conda/Python、PG/Redis/vector/Caddy实际版本 | 待填写 | pending |
| 复用主机OS/nvm/Conda工具/官方归档/Edge的边界 | 待填写 | pending |
| native Conda无逐包hash的不足、pip hash锁 | 待填写 | pending |
| 新prefix/配置/随机身份/PG数据/checkpoint/Redis数据 | 待填写 | pending |
| 真实Windows UNC/Edge探针与三轮旅程/负例 | 待填写 | pending |
| 新release/coreHash/run绑定、HTTP/full/release | 待填写 | pending |
| 实际坏候选退出42与回切、另库恢复 | 待填写 | pending |
| 逻辑新增字节/磁盘/内存检查、总耗时 | 待填写 | pending |
| 自身fixture清理、所有应用/原生服务停止、协调锁释放 | 待填写 | pending |
| 保留副本/失败报告/数据库/坏候选，无原环境删除 | 待填写 | pending |

R1：pending。R2：pending。R3：not-run。真实模型：not-run。远程CI：not-run。公网：not-run。学员独立讲解：pending。

至少回答：这次复用了哪些主机能力？哪个哈希只覆盖源码而不证明运行？真实失败是什么？清理是否依赖PID出生时间与可执行路径？为什么这不是全新机器或零停机生产发布？


<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql"></a>

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-模拟a取消断连迟到结果与sql"></a>

### 模拟A｜取消、断连、迟到结果与SQL

这是原创模拟脚本，不是真实公司面经或学员已完成记录。标准50分钟，答题和追问可调整为45–60分钟。面试官可由学习者自问或AI角色扮演；不要先读参考机制再把答案记作现场能力。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-05分钟项目摘要"></a>

#### 0–5分钟：项目摘要

候选人用5分钟描述范围、请求链、自己贡献、一个实际边界和未测项。追问：哪些部分由AI协作制作？哪条测试是你独立增加？真实模型适配器在哪里？

观察：是否把fake、参考底座、公网与个人生产经历混淆。未独立做可坦诚说明；没有证据的成绩不补写。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-517分钟取消与订阅"></a>

#### 5–17分钟：取消与订阅

题目：前端停止SSE，后台会自动停止吗？取消请求返回cancel_requested，此时能显示已取消吗？供应商调用已消耗但断连，为什么费用可能unknown？

追问：旧generation生成结果迟到，哪条约束阻止写入？worker失联后deadline_fenced和ack含义有什么区别？若用户重试同一写动作，何时返回幂等旧结果，何时必须新请求？

参考机制（答后看）：停止观察≠取消；cancel_requested尚未确认；generation/fence阻止迟到副作用；unknown不能记0或重置预算；幂等与业务动作键必须明确。来源：[AI合同](../projects/researchdesk/frontend/src/ai/contracts.ts)与[AI历史限制](verification.md)。不要声称当前fake已经验证真实provider扣费。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-1728分钟刷新句柄与身份竞态"></a>

#### 17–28分钟：刷新句柄与身份竞态

题目：Alice任务GET未返回，cookie被另tab切为Bob，再刷新，如何不显示Alice结果？sessionStorage是否就是权限隔离？临时503时为什么不能清身份？

现场变体：句柄TTL从24h改为1h；列出exact boundary、过期、未来时间、存储拒绝、旧回调的测试。不改真实系统时可只用本章纯starter写函数并执行。

参考机制：me得到明确owner，恢复绑定owner/入口/task/代次；后端每次GET仍鉴权；只GET不POST；真正logout/401或对应任务403/404才失效，临时错误显示失败并保留手工入口；不存正文/token。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-2840分钟owner成功率sql"></a>

#### 28–40分钟：owner成功率SQL

原创合成题：tasks(owner_id,status)包含succeeded、failed、cancelled、NULL；所有owner都要出现。给出成功率口径A“成功/已结束的成功失败”，口径B“成功/全部非NULL任务”，说明取消、NULL和零分母。不能跨owner；只查询本连接TEMP教学fixture，不碰业务表。使用既有test非superuser迁移角色；正则guard为误操作防护，READ ONLY阻断非TEMP写/DDL但允许TEMP写，不是恶意SQL沙箱或只允许读教学关系的新role。

追问：LEFT JOIN后将右表status放WHERE，为什么零任务owner会丢？COUNT(*)和COUNT(task.id)为何不同？空分母返回NULL还是0必须由产品决定，不能数据库偷偷定政策。

参考方向：先明确分母与排除口径，用条件聚合/FILTER、NULLIF并保留LEFT JOIN；需要展示SQL和边界结果，而非只背SQL术语。较熟者加同时间最新任务tie-break，不额外换语言。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-4047分钟故障复盘"></a>

#### 40–47分钟：故障复盘

给定场景：HTTP显示202但UI长时间queued。要求区分受理延迟、队列等待、工作流执行、SSE观察和引用校验；说出先查哪个有限标签/自有进程，不用FLUSHALL或reset解决。

参考：日志与task/run关联留私有；错误标签有限，核对runtime/owner/队列命名与deadline；提最小观测再假设，不以首页200代表业务成功。

<a id="labs-capstone-05-career-and-interview-mock-a-reliability-and-sql-4750分钟复盘"></a>

#### 47–50分钟：复盘

按[rubric](templates.md#labs-capstone-05-career-and-interview-rubric)填实际展示分数与证据；选一个“下次必须现场做”的变体。无实际回答时不计分，模板仍pending。


<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild"></a>

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-模拟b源码身份门禁回切与重建"></a>

### 模拟B｜源码身份、门禁、回切与重建

原创模拟脚本，不是公司题库或已完成面试。标准50分钟，可调整45–60分钟。所有成绩依据实际回答，不能直接复制参考机制给自己判通过。

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-05分钟15分钟提纲的压缩版"></a>

#### 0–5分钟：15分钟提纲的压缩版

用5分钟描述产品、架构、数据/状态和一次真实失败。追问：05历史证据与06新候选有什么区别？哪些是本人的独立实现？

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-516分钟错误sourcehash"></a>

#### 5–16分钟：错误sourceHash

题目：刚运行浏览器通过，又改了frontend README；能把旧receipt套到新bundle上吗？如果只改resources/capstone，应用hash不变是否等于资料被05验过？

追问：为何相同sourceHash、另workspace不允许复用浏览器run？为什么revision=null比编一个Git commit正确？

参考机制：[sourceTreeHash](../environments/ops/lib.mjs)有明确范围；覆盖范围内README仍改变应用身份；学习包另hash；receipt还绑定workspace/run/release/mode/target/平台和实际artifact。当前未初始化Git时不虚构revision。

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-1628分钟真实负例与坏候选回切"></a>

#### 16–28分钟：真实负例与坏候选回切

题目：浏览器因无法启动退出1，算“负例通过”吗？实际断言失败和环境失败怎么区分？只把current.json指回N−1，算回滚演练完成吗？

追问：PID退出时argv消失，为何不能去掉身份保护直接kill？用户其他服务占3001时该怎样？

参考机制：负例要真正跑到预期错误断言并验证report合同，启动错误不能冒充；坏候选需要实际不健康失败和恢复后的业务HTTP；精确startTicks/argv/cwd证据与stop receipt，未知PID/端口拒绝，不killall。实际验证层级与边界见[验证说明](verification.md)。

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-2839分钟重建等级与恢复"></a>

#### 28–39分钟：重建等级与恢复

题目：复制bundle、指向原Conda/PG并新建Alice账户，是R1、R2还是R3？同机新prefix与新数据目录用了已核SHA缓存，能叫什么？另一机私网验收等于公网吗？

追问：为什么只读restore库不能作为产品主库/自动resume审批？Conda explicit URL没有hash片段，下载后自己算SHA可称可信校验已锁吗？

参考机制：R1证明现环境跑产物；R2新源码副本+环境/身份/数据并披露OS/nvm/cache复用；R3另一机。公网独立状态。restore reader限制DML/DDL，审批不自动resume；自算SHA只有指纹，需可信预期值才是完整性核对。

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-3947分钟有限编码变体"></a>

#### 39–47分钟：有限编码变体

原创题：事件按createdAt升序且同时间按id升序，给定时间T返回第一个createdAt>=T的下标。输入空、同时间、全部早于T；说明为什么必须用lower_bound而非任意命中。较熟者再返回该时间第一事件之后的第一个不同时间，不换语言。

观察：边界条件、O(log n)推导、代码/测试；参考只能答后看，运行纯题不启动服务。若改问最新任务SQL，则createdAt同时间必须有id确定性tie-break。

<a id="labs-capstone-05-career-and-interview-mock-b-release-and-rebuild-4750分钟岗位与下一步"></a>

#### 47–50分钟：岗位与下一步

基于实际可见JD选一个下一分支。Node学习不满足Go/Java或2年工作年限；校招资格需核对。按[rubric](templates.md#labs-capstone-05-career-and-interview-rubric)和[复盘模板](templates.md#labs-capstone-05-career-and-interview-review-template)记录，未验证项坦诚标pending。


<a id="labs-capstone-05-career-and-interview-next-step-template"></a>

<a id="labs-capstone-05-career-and-interview-next-step-template-w64后单一分支学员模板"></a>

### W64后单一分支｜学员模板

状态pending；选择日期 __。只选一条：Go/Java业务后端、TS产品工程、AI系统可靠性、软件交付，或有依据的其他单一分支 __。

依据：可见JD/个人兴趣 __；当前代码/实测证据 __；独立/AI协作/仅参考部分 __；主要差距 __。

后续12–16周、每周6–8h，总72–128h另计：第1–4周 __；第5–8周 __；第9–12周 __；缓冲/深化 __。只保留一个主项目增量，不全部重学全栈。

阶段验收 __；中文主资料 __；按需补基础触发条件 __；真实AI/云资源/公开发布是否需要另确认 __。

不修改真实简历、不投递、不联系招聘者；若未来希望做这些请单独授权并校对个人事实。


<a id="labs-capstone-05-career-and-interview-review-template"></a>

<a id="labs-capstone-05-career-and-interview-review-template-一场模拟复盘学员模板"></a>

### 一场模拟复盘｜学员模板

sessionStatus: pending；模拟A/B __；实际日期 __；实际时长 __；面试官类型（自问/AI/同伴） __；录音/私有回答路径（不公开原件） __。

| 问题 | 我的实际回答/卡顿 | 追问 | 代码/SQL实际结果 | 更好的合同/证据 | 下一次变体 |
| --- | --- | --- | --- | --- | --- |
| __ | __ | __ | not-run | __ | __ |

| 评分维度 | 0–3或null | 展示证据/未展示说明 |
| --- | --- | --- |
| 项目与贡献 | null | pending |
| 状态与安全 | null | pending |
| 取舍与验证 | null | pending |
| 代码/SQL | null | pending |
| 故障/交付 | null | pending |
| 职业诚实/下一步 | null | pending |

最重要的一个纠正项 __；下一次练习日期/预算 __；已理解但未独立实现 __；参考答案使用时点 __。

没有实际完成不改passed；这不是招聘面试、外部反馈或个人工作经历证明。


<a id="labs-capstone-05-career-and-interview-rubric"></a>

<a id="labs-capstone-05-career-and-interview-rubric-模拟复盘评分说明"></a>

### 模拟复盘评分说明

仅用于学习反馈，不是招聘分数/匹配率/录用承诺。初始各项null，sessionStatus=pending；只有实际完成对应模拟后按展示行为记录0–3，并附回答或测试入口。

| 维度 | 0 | 1 | 2 | 3 |
| --- | --- | --- | --- | --- |
| 项目与贡献 | 未展示 | 堆术语 | 说清正常链与自己贡献 | 有范围/证据/AI辅助/未做区分 |
| 状态与安全 | 未展示/错误 | 背状态名 | 能解释正常状态和授权 | 处理取消/旧回调/版本/fence边界 |
| 取舍与验证 | 无验证 | 泛称高可用 | 能列备选与一条断言 | 负面后果/红证据/同版门禁/未知清晰 |
| 代码或SQL | 未运行/无法解释 | 抄参考 | 正常输入可写 | 边界/复杂度/变体/实际运行可解释 |
| 故障与交付 | 破坏性或未展示 | 重启一切 | 能限定组件与恢复 | 精确owner/PID/权限/重建等级与复盘 |
| 职业诚实与下一步 | 虚构经历/资格 | 不区分参考 | 坦诚边界 | 用可见JD定位证据并选单一下一步 |

有严重越权/自动副作用/虚构证据时优先列纠正项，不靠总分平均掩盖。不要自动汇总为“面试通过”；有实际模拟只是该活动完成，能力仍需具体展示。


<a id="labs-capstone-submission-readme"></a>

<a id="labs-capstone-submission-readme-学员提交区初始pending"></a>

### 学员提交区：初始pending

本目录默认不进入本章公开包hash；写作前仍应脱敏，不保存账户、env、简历或公司资料。学习包完成不等于你的练习完成。

建议每个双周块自行写一页：目标、实际修改、失败记录、测试入口与结果、AI提供了什么、自己能独立解释/重写什么、限制和下一步。C1产品、C2实验、C3调用链、C4独立启动、C5讲解与模拟分别提交，不代填通过。

独立验收应包含现场变体和说明，不能只复制reference文件。无真实模型保持real-ai=pending，未在远程执行保持remote-ci=not-run，未发布保持publication=not-run。


<a id="labs-frontend-07-performance-and-handoff-demo-checklist"></a>

<a id="labs-frontend-07-performance-and-handoff-demo-checklist-人工演示清单待执行"></a>

### 人工演示清单（待执行）

对象必须是自己的学员入口，不是三个参考机制页。使用原始三篇自造资料完成全流程；500 条列表性能另测。

<a id="labs-frontend-07-performance-and-handoff-demo-checklist-约三分钟演示顺序"></a>

#### 约三分钟演示顺序

1. 说明“本地前端原型，摘要是 Mock”；搜索/标签找到资料，打开详情。
2. 保存笔记、切换资料再返回；收藏与笔记不串文档。
3. 开始模拟摘要，看到逐段文本；点击停止，保留已有文本，后续不追加。
4. 再次生成并完成；注入失败显示明确错误，恢复正常条件后重试成功。
5. 简述一条测试回归和一次性能观察，不展示不存在的 AI 效果或提升比例。

<a id="labs-frontend-07-performance-and-handoff-demo-checklist-视频之外的边界检查"></a>

#### 视频之外的边界检查

- [ ] 无匹配搜索与空列表。
- [ ] 首片段前停止、生成中切换、快速 A→B 且 A 晚到。
- [ ] 约 360px 和 1280px 布局，无意外水平溢出。
- [ ] Tab/Shift+Tab/Enter 完成关键操作，焦点可见，标签和错误提示正确。
- [ ] Console 无未处理异常；没有远程字体/图片/CDN/API 依赖。
- [ ] 构建预览中的学员入口可运行；未把开发服务器称作生产服务。

日期、浏览器、版本、实际结果、失败项/未测项：待填写。视频/截图位置：待填写，未录则明确未录。


<a id="labs-frontend-07-performance-and-handoff-handoff-template"></a>

<a id="labs-frontend-07-performance-and-handoff-handoff-template-researchdesk-前端交接-readme-模板"></a>

### ResearchDesk 前端交接 README 模板

这是待改写模板，不是已经完成的作品说明。将“待填写”替换成自己的真实实现、命令结果与证据。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-范围与限制"></a>

#### 范围与限制

已实现：待填写列表、筛选、详情、笔记、收藏、模拟摘要与故障行为。

本阶段使用自造数据和浏览器 Mock；没有真实模型、后端、数据库或多用户授权。笔记/收藏存储方式与刷新行为：待填写。其他已知限制：待填写。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-运行与检查"></a>

#### 运行与检查

从仓库根目录加载 `.nvmrc` 对应 Node；项目命令如下，填写本机实际版本和结果。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
npm --prefix projects/researchdesk/frontend run dev
npm --prefix projects/researchdesk/frontend run check
npm --prefix projects/researchdesk/frontend run preview
```

依赖首次安装按项目锁文件执行 `npm ci`；日常启动不重复安装。`dev` 为 5173，构建 `preview` 为 4173；学员入口 `/` 与参考 `reference.html` 是不同验收对象。构建预览不是生产部署。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-数据与组件"></a>

#### 数据与组件

状态归属、组件边界：待填写。至少解释筛选条件、selectedId、笔记草稿/已保存值、收藏、加载/摘要状态分别属于哪里。

数据流：用户事件 → 自己的状态/操作 → `ResearchApi` → Mock → 结果有效性检查 → 渲染。实际路径与与未来 HTTP 替换点：待填写。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-验证证据"></a>

#### 验证证据

- 类型/学员测试/构建：待填写命令、日期、退出码。
- 六类组件行为与竞态回归：待填写自己的测试文件。
- 键盘、移动布局、Console：待填写实际人工结果。
- 500 条数据性能观察：待填写真实证据。
- 新环境复现/页面断网运行：待填写；未测不能写已验证。
- 演示视频或截图：待填写真实文件；未制作则写未制作。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-一次-bug-复盘"></a>

#### 一次 bug 复盘

现象与最小复现：待填写。根因：待填写。修复：待填写。修复前失败/修复后通过的测试：待填写。为何不会由下一次切换/取消再触发：待填写。

<a id="labs-frontend-07-performance-and-handoff-handoff-template-下一模块交接"></a>

#### 下一模块交接

保留前端数据访问接口；后端阶段待对齐字段、状态码、运行时校验、认证、超时与任务状态。真实 SSE 与服务端取消后续实现。本 README 不声称已完成这些能力。


<a id="labs-frontend-07-performance-and-handoff-performance-template"></a>

<a id="labs-frontend-07-performance-and-handoff-performance-template-手工性能记录模板未测量"></a>

### 手工性能记录模板（未测量）

复制必要字段到自己的笔记或 [前端性能证据](verification.md)，填写真实结果。这里没有预设毫秒数、提升比例或“通过”。

<a id="labs-frontend-07-performance-and-handoff-performance-template-条件"></a>

#### 条件

- 日期、测量人：待填写
- 对象：自己的学员组件 / 独立机制页（选一，不混用）
- 代码状态/版本标识：待填写
- Node/依赖锁文件：待填写
- 浏览器与版本、设备：待填写
- 运行入口与模式：Vite 开发 / 构建预览（选一）
- viewport、缩放、CPU 节流、扩展程序条件：待填写
- 数据：`generateDocuments(500)`，固定 500 条列表项
- 操作：清空 → `异步` → 清空 → `自造样本 50` → 清空；其他操作若采用则另写完整步骤
- 工具/证据文件：React Profiler / 浏览器 Performance，待填写真实位置

<a id="labs-frontend-07-performance-and-handoff-performance-template-结果每组至少三次"></a>

#### 结果（每组至少三次）

| 对象与指标 | 基线 1/2/3 | 修改后 1/2/3 | 说明 |
| --- | --- | --- | --- |
| 固定交互的 React 提交次数（开发观察） | 待测 | 待测或不适用 | 记录 StrictMode 与测量边界 |
| 对应提交的渲染耗时（Profiler） | 待测 | 待测或不适用 | 不当作端到端输入延迟 |
| 浏览器录制观察到的输入/长任务/布局 | 待测 | 待测或不适用 | 指明实际所选指标与时间区间 |

<a id="labs-frontend-07-performance-and-handoff-performance-template-解释"></a>

#### 解释

1. 原假设与证据：待填写；哪个子树/计算与问题相关？
2. 唯一改动：待填写；没有改动则说明为何暂不优化。
3. 结果、波动与局限：待填写；不从一次偶然更快推导百分比结论。
4. 正确性回归命令与实际结果：待填写。
5. 尚未验证：例如生产 profiling、多设备、多浏览器，按实际保留。
