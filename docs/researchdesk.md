# ResearchDesk 产品与运行手册

[学习入口](../README.md) · [验证范围](verification.md) · [资料许可](sources.md)

本手册集中说明参考产品的范围、架构、设计取舍、本地运行、演示与技术讲解。它是学习用的 fake 工程样机，不是已经公网运营的产品；学习者的独立作业仍需按章节完成。

<a id="run-ready-reference"></a>

快速运行见下方“本地运行与故障手册”：先检查已有环境，构建新唯一 release/run，再按 run ID 停用。默认只使用本地合成数据与 fake AI。

## 目录

- [产品、架构与演示](#产品架构与演示)

## 产品、架构与演示

- [ResearchDesk｜参考架构、数据和状态](#docs-capstone-architecture)
- [ResearchDesk｜参考架构决策](#docs-capstone-decisions)
- [ResearchDesk｜3–5分钟合成演示脚本](#docs-capstone-demo)
- [ResearchDesk｜参考产品范围](#docs-capstone-product)
- [ResearchDesk参考作品说明](#docs-capstone-readme)
- [ResearchDesk｜本地运行与故障手册（参考）](#docs-capstone-runbook)
- [15分钟工程讲解｜参考提纲](#docs-capstone-talk-15min)
- [5分钟工程讲解｜参考提纲](#docs-capstone-talk-5min)

<a id="docs-capstone-architecture"></a>

<a id="docs-capstone-architecture-researchdesk参考架构数据和状态"></a>

### ResearchDesk｜参考架构、数据和状态

AI协作参考说明；不是完整威胁建模/生产架构证明。代码和状态以当前合同及测试为准，新候选状态看[06验收](verification.md)。

<a id="docs-capstone-architecture-请求与授权边界"></a>

#### 请求与授权边界

```mermaid
flowchart LR
    Browser[React：会话/任务句柄/状态UI] --> Caddy[Caddy loopback4173：静态与同源/api]
    Caddy --> Node[Node业务API：cookie/CSRF/owner/版本/幂等]
    Node --> PG[(PG18：业务行/快照/审批/账本)]
    Node --> Cache[(Redis cache：会话/有限缓存)]
    Node --> Queue[(Redis queue：本轮任务队列)]
    Queue --> Worker[Node worker：generation/fence]
    Worker --> Python[Conda Python：授权候选检索/fake工作流]
    Python --> Checkpoints[(PG checkpoint：执行检查点)]
    Worker --> Node
    Node --> Browser
```

该图描述业务边界而非每一个函数/连接。Python内部接口、PG、Redis、env不由Caddy静态root公开；Node先授权资料，再提供候选给Python。浏览器句柄不是权限令牌，任何GET/写动作都由Node重新确认身份/owner。cache与queue隔离，不用FLUSHALL清理别人的数据。

<a id="docs-capstone-architecture-数据关系与固定引用"></a>

#### 数据关系与固定引用

资料的owner、业务版本与AI sourceVersion分别有合同；task关联run/result/usage/approval，审批动作绑定expectedRevision与actionHash。sourceVersion保存当时原文及chunk区间，AiCitation引用documentVersion、sourceVersionId、chunkId、start/end/quote；start/end以Unicode code points理解，不是JS UTF-16字符数或UTF-8字节。

```text
owner → document(version)
          └─ authorized sourceVersion(snapshot) → chunks → citation(start,end,quote)
owner → task(id,generation,cancelEpoch)
          ├─ run/result/usage（unknown费用不当0）
          └─ approval(expectedRevision,actionHash,targets) → 人工decision → 受fence的业务写入
```

“原文更新”与“读者仍有权查看快照”是不同问题，不能借固定快照绕过当前授权。恢复只读库保留检查点和账本用于证明，不自动resume待审批或拿作产品主库。

<a id="docs-capstone-architecture-状态与观察"></a>

#### 状态与观察

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> running
    running --> waiting_approval
    running --> succeeded
    running --> failed
    waiting_approval --> queued: approve后新generation恢复调度
    waiting_approval --> cancelled: reject或取消立即ack
    queued --> cancelled: 尚无run的取消立即ack
    queued --> cancel_requested: 有run待确认
    running --> cancel_requested
    cancel_requested --> cancelled: ack或deadline_fenced
```

这是教学摘要，**不是允许所有转移的完整形式规范**；实现的revision/generation/审批及deadline约束还须看Node合同与测试。停止SSE只停止观察，不改变以上业务状态；cancel_requested不提前显示cancelled；终态不通过刷新自动重建。

<a id="docs-capstone-architecture-第六章句柄边界"></a>

#### 第六章句柄边界

本tab`researchdesk.ai-reference.recent-task.v1`仅存固定七字段，大小≤512字节、24h；[recent-task.ts](../projects/researchdesk/frontend/src/ai/reference/recent-task.ts)负责纯校验/存储降级，[AiReference](../projects/researchdesk/frontend/src/ai/reference/AiReference.tsx)负责身份代次和只读恢复。owner取已验证SafeUser.id；mode/entry不符、过期/损坏、真正退出等使句柄失效。

me与任务GET的迟到回调要同时匹配当前owner/代次/选择，不能在`setUser`后依赖旧closure。sessionStorage tab隔离不是授权保证；opener复制/共享cookie也要服务端校验。storage不可用保留手工查询；remove被浏览器拒绝时不能保证物理句柄清空，但UI/代次失效和服务端授权仍有效，新登录重新验证身份；无关404不清所有句柄；不存正文/结果/token。

<a id="docs-capstone-architecture-交付与身份"></a>

#### 交付与身份

`.nvmrc`固定Node24.21.0，Python独立Conda3.12.14，原生PG/Redis/Caddy；应用bundle、source/core hash、mode/target、run/workspace和fixture必须一起绑定。旧05验收不能支持新应用字节；本章资料另package hash。Windows Edge为当前平台实际浏览器，未运行的Linux/远程CI不作替代。

源码入口：[AI前端类型](../projects/researchdesk/frontend/src/ai/contracts.ts)、[Node AI参考](../projects/researchdesk/backend/src/ai/reference)、[Python检索](../projects/researchdesk/ai-service/src/researchdesk_ai/reference/retrieval.py)、[ops身份实现](../environments/ops/lib.mjs)。


<a id="docs-capstone-decisions"></a>

<a id="docs-capstone-decisions-researchdesk参考架构决策"></a>

### ResearchDesk｜参考架构决策

AI协作制作，2026-10-04。参考决策不等于学员本人已经评估或实现；实际改动/验证看[06验收](verification.md)。ADR说明上下文、备选、后果和重访条件，不宣传普遍最优。

<a id="docs-capstone-decisions-adr-c2-001同tab句柄恢复不重建任务"></a>

#### ADR-C2-001｜同tab句柄恢复，不重建任务

状态：reference design；当前只在显式AI reference增量，不切换前五章学员入口。

问题：刷新丢内存taskId，后台任务可能仍运行；自动重提会产生重复成本/副作用。约束：一项工程深化，保留接口/授权/审批/fence，不增加schema0005或任务历史产品。

备选A手工输入：最少状态但体验差；B sessionStorage有限句柄：无API变化、可降级但只同tab；C服务端历史：可跨设备但需列表、分页、保留策略与新权限验证，超预算。选择B。

合同：七字段、≤512字节、24h体验TTL，owner来自me.id；身份重验后GET既有任务，再读结果/审批或订阅；不POST重建/批准/重试。真正logout/401、owner/mode不符、过期损坏、对应任务403/404失效；暂时503/网络错保留手工入口；旧owner/代次回调不写UI/存储。storage拒绝时退化但不影响后台。

后果：降低同tab找回摩擦，不支持跨设备/跨tab同步/关闭后保存；句柄不是授权。remove拒绝时无法保证物理存储清空，仍使UI/代次失效并依赖后端授权；新身份重新me与GET。验证需纯/jsdom及实际Edge同ID恢复、新增POST=0、Alice/Bob隔离。没有对应实际记录时不写通过；不声称AI质量或性能收益。

重访条件：明确跨设备历史需求、浏览器存储不可靠成为常见问题或任务搜索需求；另提服务端合同和预算，而非堆叠localStorage内容。

<a id="docs-capstone-decisions-adr-c3-001读ragflow边界不移植检索栈"></a>

#### ADR-C3-001｜读RAGFlow边界，不移植检索栈

状态：reference static-read；上游运行not-run。固定v0.27.2九文件，调用链和比较见[C3参考](templates.md#labs-capstone-03-source-reading-reference-chain-and-comparison)。选择不迁移模型/数据库/引擎，因为租户/owner、分页、引用和费用语义不同，当前也无真实评测依据。

收益是可解释调用和风险，不是性能优化。借鉴“范围/空集合/错误分类先明确”的测试思维，只在C2范围内；不新增第二项功能。重访需真实需求、provider预算/数据条款与对照数据集。

<a id="docs-capstone-decisions-adr-c4-001原生r2披露复用而不是假称新机器"></a>

#### ADR-C4-001｜原生R2，披露复用而不是假称新机器

状态：reference implementation；实际重建级别/步骤/失败见[重建证据](verification.md)。继续Conda与原生服务，Docker不是必修；新源码副本/env/数据/身份，允许核SHA只读缓存和host OS/nvm Node复用。实现存在不自动代表R2已通过。

负面后果：需处理固定端口/UNC/编译和磁盘资源，不是自包含安装器。未知服务占用、资源不足或校验缺失时保持待办；不能用R1替代R2。R3、公网和远程CI独立选择，未执行不写通过。


<a id="docs-capstone-demo"></a>

<a id="docs-capstone-demo-researchdesk35分钟合成演示脚本"></a>

### ResearchDesk｜3–5分钟合成演示脚本

这是参考脚本，不是已经录制/招募/收到反馈的记录。只用按[runbook](researchdesk.md#docs-capstone-runbook)新建的test/reference合成fixture；应用实际通过以[06验收](verification.md)为准。默认fake，不表示真实语义质量。

<a id="docs-capstone-demo-演示前"></a>

#### 演示前

私下确认明确run/release、服务status与本轮合成账号；不用私人简历、公司文档或日常用户数据。准备合成文本，例如“项目青禾：验收日期为十月十日，负责人为林杉”，另加含emoji文本用于解释code points。不要在画面显示`.local`路径下凭据JSON、env或旧trace。

<a id="docs-capstone-demo-000030-范围"></a>

#### 0:00–0:30 范围

说：“这是本地AI全栈工程样机，当前用确定性fake验证任务和引用合同；真实模型、公网和学员独立完成另验。资料只由已验证owner访问。”不说已服务多少用户、减少多少成本。

<a id="docs-capstone-demo-030140-授权问答"></a>

#### 0:30–1:40 授权问答

Alice登录，选自己本轮合成资料，提具体问题。展示202受理ID、queued/running和终态；打开引用说明sourceVersion、documentVersion、quote和Unicode区间。若没有证据，展示insufficientEvidence而不是改问题作弊并删失败记录。

<a id="docs-capstone-demo-140230-刷新恢复"></a>

#### 1:40–2:30 刷新恢复

在同tab刷新，确认身份重新验证后找回**同一个taskId**；运行状态继续观察或终态只读展示。说明“恢复句柄不是重提任务；测试还检查新增POST为0”。这句测试主张只在本次实际记录存在后使用，没有记录就只说设计合同待验。

<a id="docs-capstone-demo-230330-整理审批与身份"></a>

#### 2:30–3:30 整理审批与身份

展示整理建议waiting_approval：人工decision前无归档副作用，刷新不自动批准。若执行审批，仅操作本轮合成资料并记录实际状态。退出Alice，登录本轮Bob，确认无旧任务/结果；不要在公共截图贴两个账号密码或跨owner详情。

<a id="docs-capstone-demo-330430-工程证据与限制"></a>

#### 3:30–4:30 工程证据与限制

打开审查后的公共验收摘要，指出版本/hash、实际Edge、故障/恢复和未测项；05历史标为历史，06新RC不能套旧成绩。说明R1/R2/R3和公网分别是什么。没有R2实测时明确待办，不说干净重建通过。

<a id="docs-capstone-demo-截图录制与清退"></a>

#### 截图/录制与清退

本章不自动录制或公开上传。若自己制作候选截图，只取新合成fixture，审查DOM/URL/任务ID/账户等线索；截图遮挡不使HTML/trace自动安全。原始trace、录音、账号、日志和备份私有保存。完成后按明确runId精确stop，未知进程不动。

建议抽查仅三项：同tab刷新找回不重提；退出/换身份无旧内容且存储失败可手工查；按手册独立启动并解释一条故障/恢复。讲解/面试/独立练习是后续学习验收，不要求一次人工测所有底层故障。


<a id="docs-capstone-product"></a>

<a id="docs-capstone-product-researchdesk参考产品范围"></a>

### ResearchDesk｜参考产品范围

AI协作参考说明，2026-10-04；不是个人简历或生产用户故事。新候选的实测以[06验收](verification.md)为准；学员完成另记录。

<a id="docs-capstone-product-用户问题和定位"></a>

#### 用户、问题和定位

给知识工作者整理自己授权的纯文本资料、笔记和任务，观察资料问答的状态、原文依据及人工整理动作。当前定位是本地可部署的AI全栈工程样机，而不是已经公开运营的SaaS。默认fake-v1/mock-v1，**真实模型适配器尚不存在**。

<a id="docs-capstone-product-三条核心旅程"></a>

#### 三条核心旅程

| 旅程 | 可解释的合同 | 验收重点 |
| --- | --- | --- |
| 双用户资料/笔记 | owner范围、版本冲突、游标续页 | UI之外的真实接口仍拒绝越权 |
| 授权资料问答 | 202任务ID、状态、固定sourceVersion原文引用 | 恢复同ID只GET，不新增写请求；Unicode区间可验证 |
| 整理建议审批 | waiting_approval、actionHash/expectedRevision、明确decision | 取消/断连/重试不能自动批准或重复副作用 |

第六章默认增量是同tab刷新找回最近任务：sessionStorage仅有格式版本、入口/模式、ownerId、opaque taskId与24h体验有效期，不保存问题/结果/正文/token。身份重验后查服务端权威状态；退出、身份失效或任务403/404失效，临时网络失败显示提示并保留手工查询。具体[ADR与限制](researchdesk.md#docs-capstone-decisions)仍需实测支持。

<a id="docs-capstone-product-数据效果和费用边界"></a>

#### 数据、效果和费用边界

- 只用新的合成fixture演示；不读私人简历或公司资料，不上传真实原文给外部模型。
- 引用固定原文版本，不能随文档更新静默替换；每次访问仍需服务端owner验证。
- fake评测是工程回归，不是语义质量、真实供应商费用或生产性能证明。unknown费用不当0；真实AI需provider/数据条款/预算和适配器另确认。
- local loopback HTTP不是公网TLS；同机R2不是新机器R3；没有外部测试者反馈就不编反馈。

<a id="docs-capstone-product-不在当前范围"></a>

#### 不在当前范围

PDF/OCR、爬虫、支付、多人协作、跨设备任务历史、模型训练、供应商自动切换、Kubernetes、语言全栈重写、大规模压测、公网运营。范围增加必须说明预算和新增权限/验证，不作为“完善体验”附带加入。

<a id="docs-capstone-product-当前证据与贡献表达"></a>

#### 当前证据与贡献表达

01–05参考底座已有历史分层验证；05 v2包含实际Windows Edge、HTTP、同版full/release、另库恢复和真实坏候选回切。06应用变化后重新冻结并验证，不能沿用旧receipt。此说明只给工程结构，不宣称用户独立原创全部实现、工作年限、生产SLA/QPS、用户规模或收益。

学员可按事实填：本人独立模块 __；AI辅助模块 __；仅看参考 __；未验证 __。相关合同：[基础](../projects/researchdesk/backend/openapi.json)、[数据](../projects/researchdesk/backend/openapi-data.json)、[AI](../projects/researchdesk/backend/openapi-ai.json)。


<a id="docs-capstone-readme"></a>

<a id="docs-capstone-readme-researchdesk参考作品说明"></a>

### ResearchDesk参考作品说明

这是第六章AI协作制作的**参考文档**，不是用户的简历、个人独立经历或学员完成证明。学习者应在`labs/capstone/submission`写自己的结论；应用/重建的新实测状态以[06验收](verification.md)为准，不由本目录静态说明自动判通过。

- [产品范围](researchdesk.md#docs-capstone-product)、[架构/数据与状态](researchdesk.md#docs-capstone-architecture)、[决策](researchdesk.md#docs-capstone-decisions)
- [运行手册](researchdesk.md#docs-capstone-runbook)、[3–5分钟合成演示](researchdesk.md#docs-capstone-demo)
- [5分钟讲解](researchdesk.md#docs-capstone-talk-5min)、[15分钟讲解](researchdesk.md#docs-capstone-talk-15min)

默认是本地fake工程样机；真实provider适配器、远程CI、公网发布、跨机R3、个人简历修改与投递未默认执行。历史05成绩只作为[历史证据](verification.md)引用，不能当本章新RC或R2的receipt。


<a id="docs-capstone-runbook"></a>

<a id="docs-capstone-runbook-researchdesk本地运行与故障手册参考"></a>

### ResearchDesk｜本地运行与故障手册（参考）

范围：已有原生环境的test/reference合成演示与排障；无Docker、无公网发布。AI协作参考文档不是实际执行receipt。完整运行基线与本次文档整理的检查范围见[验证说明](verification.md)。

<a id="docs-capstone-runbook-1-先检查不自动安装或重置"></a>

#### 1. 先检查，不自动安装或重置

现有WSL Ubuntu20.04、nvm Node24.21.0/npm11.19.0、Conda Python3.12.14、原生PG18.6/pgvector0.8.7/Redis7.2.14/Caddy2.11.7。普通start不安装env、建库或迁移；需已有test marker/0001–0004/vector/checkpoint两mode。缺前置时按[ops手册](05-testing-delivery-operations.md#environments-ops-readme)和对应环境文档诊断，不临时reset/放宽权限。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
node --version
npm --version
node scripts/ops-preflight.mjs --runtime
node scripts/ops-check.mjs --reference --level=fast
```

preflight不启停服务；fast不跑PG/E2E，**不是完整发布通过**。未知端口/PID、source drift、低资源或错误marker保持失败。不能在本机执行CI-only Ubuntu24 bootstrap，不能把Linux不支持浏览器的平台问题改成HTTP绿灯。

<a id="docs-capstone-runbook-2-构建自己的唯一演示run"></a>

#### 2. 构建自己的唯一演示run

以下两个ID是示例，执行前更换为未使用的明确ID；重复ID拒绝时换新ID，不删旧artifact/run。这里创建本轮合成账号，只在私有描述里查看，不复制到公共报告。不能同时运行另一个preview4173或未知栈。

```bash
capstone_release_id=release-my-capstone-demo-001
capstone_run_id=run-my-capstone-demo-001
node scripts/ops-build-release.mjs --reference --release-id="$capstone_release_id"
node scripts/ops-stack.mjs start --reference --release-id="$capstone_release_id" --run-id="$capstone_run_id"
node scripts/ops-stack.mjs status --run-id="$capstone_run_id"
node scripts/ops-http-smoke.mjs --run-id="$capstone_run_id"
```

打开`http://127.0.0.1:4173/ai-reference.html`；基础/数据页分别为`integration-reference.html`、`data-reference.html`。不要把localhost和127.0.0.1混用。只从本轮`.local/ops/runs/<明确runId>/browser-public.json`私下读取合成账号；该文件含账户信息，不公开。

`current.json`是最后验收版本的历史指针，不证明现在服务在线；在线与否由当前run的精确liveEvidence/status确认。此演示构建和HTTP不能代替三轮浏览器与同版full/release。

文档整理也会改变受保护源码的字节身份。不要直接启动整理前的 v3 旧产物；按上面步骤创建自己的新 release/run，旧产物和验证记录仅用于历史追溯。

<a id="docs-capstone-runbook-3-日常抽查与精确停用"></a>

#### 3. 日常抽查与精确停用

参考[合成演示](researchdesk.md#docs-capstone-demo)：创建一个授权资料问答任务，保留同tab，刷新确认找回同ID；logout/换身份无旧内容。既有成功/待审批/取消状态只读显示，刷新不自动批准或重新POST。storage不可用仍能手工查询。

结束后：

```bash
node scripts/ops-stack.mjs stop --run-id="$capstone_run_id"
```

stop只停止本轮精确创建的应用/数据服务，精确清自有owner行/checkpoint/观察SID/随机队列并验证无关数据保留。启动失败时也先status，保留run.json诊断，再对明确runId调用stop；不要killall、FLUSHALL、整库reset、手删`.local`或改PID保护。

<a id="docs-capstone-runbook-4-升级完整验证和回切"></a>

#### 4. 升级、完整验证和回切

应用/测试改动后冻结源码，构建新唯一release，之后不再改覆盖范围内字节。制作方完整验证入口：

```bash
node scripts/ops-verify.mjs --reference --release-id="$capstone_release_id" --client=windows
```

这是重型有状态验证，不是每次学习必跑：三轮新fixture真实Edge/retries0、真断言负例、HTTP、观察/两档有界负载、冻结/另库恢复、同版full/release；本轮精确清退，恢复库/归档默认保留。实际数量以本次记录，不预填05旧数量。Windows客户端仅便携Node+既有Edge/临时context，不用日常profile。

坏候选回切仅使用已有完整通过的N−1和受保护`ops-drill.mjs`，先看该脚本`--run-id/--previous/--candidate-id`合同与[05验收](verification.md)。不能选任意探针作完整基线，不能只改指针冒充回切。故障会停启服务，**不是零停机**，不要在用户未知活跃run上执行。

<a id="docs-capstone-runbook-5-备份与恢复边界"></a>

#### 5. 备份与恢复边界

恢复需本轮合成owner、frozen证据、0001–0004/vector及完整schema，`ops-restore.mjs`只接受精确run manifest。其一致性snapshot恢复到新唯一数据库，密码hash替换NO_LOGIN占位、不导session，业务/检查点只读验证。角色/库/归档私有保留，不自动resume审批或作为新主库。

不要把`<owner>/<runId>`占位符原样输入shell；具体步骤和报告优先看[ops手册第4节](05-testing-delivery-operations.md#environments-ops-readme)。恢复失败保留failed与诊断，不通过宽泛chmod、复制迁移标志或降级schema骗过验证。

<a id="docs-capstone-runbook-6-故障定位表"></a>

#### 6. 故障定位表

| 现象 | 优先检查 | 禁止的捷径 |
| --- | --- | --- |
| 首页200但任务不动 | API ready、精确worker/queue、受理/等待/执行分别计时 | 用静态200宣称业务健康 |
| 刷新没找回 | me是否有效、owner/mode/TTL、storage异常、对应GET错误 | 自动POST重建/把临时503当logout |
| 引用失败 | sourceVersion/当前owner、code-point区间、原文快照 | 重新取最新版冒充原引用 |
| 取消后迟到 | generation/cancelEpoch/fence、ack/deadline | 停订阅当取消或重置账本 |
| 产物门禁拒绝 | manifest/source/core hash、锁、同版实际receipt | 手写passed或改旧hash |
| R2拒绝 | 公共白名单、资源/缓存可信SHA、UNC/端口、新prefix/marker | 拷旧env/restore库、杀未知服务或将R1改名R2 |

公开只写审查摘要；request/task关联、HTML/trace、凭据、SQL备份和重建私有目录不上传。R3、真实AI、云资源、Git/远程和公网发布另确认。


<a id="docs-capstone-talk-15min"></a>

<a id="docs-capstone-talk-15min-15分钟工程讲解参考提纲"></a>

### 15分钟工程讲解｜参考提纲

AI协作参考，不自动转为个人简历/经验。使用者填写实际贡献、运行日期与未验证项；所有新成绩来自[06验收](verification.md)，历史与本章分开。

<a id="docs-capstone-talk-15min-000200-产品和可信范围"></a>

#### 0:00–2:00 产品和可信范围

说明用户问题、三旅程及不做项；定位是本地fake工程样机，不是公开SaaS。列本人独立 __、AI协作 __、仅参考 __、尚未做 __。展示[一页范围](researchdesk.md#docs-capstone-product)，不要先堆所有框架名。

<a id="docs-capstone-talk-15min-200500-架构数据和状态"></a>

#### 2:00–5:00 架构、数据和状态

展示[架构](researchdesk.md#docs-capstone-architecture)的请求与owner边界：Caddy同源→Node业务→PG/Redis→worker→Conda Python。沿202任务解释revision/generation/cancelEpoch、状态与fence；停止SSE≠取消，cancel_requested需ack/deadline。审批approve重新queued恢复，真正业务写要再验证，而不是点击即可跳成功。

解释documentVersion/sourceVersion/chunk/citation固定原文，code-point区间为何不等于JS字符串length；当前授权与历史引用版本分别验证。账本unknown不能记0，fake不证明真实费用。

<a id="docs-capstone-talk-15min-500800-难点一刷新句柄"></a>

#### 5:00–8:00 难点一：刷新句柄

讲问题、约束、A手工/BsessionStorage/C服务端历史备选、选择B及负面后果。展示[recent-task.ts](../projects/researchdesk/frontend/src/ai/reference/recent-task.ts)和[AiReference](../projects/researchdesk/frontend/src/ai/reference/AiReference.tsx)：七字段/512bytes/24h，me身份代次，只有GET，storage拒绝可手工查，任务403/404与临时503分流。

追问准备：StrictMode/unmount为何不能删待恢复句柄；`setUser`旧closure陷阱；shared cookie/opener tab为何仍要服务端鉴权；迟到回调为何不能写存储。证明新增POST=0只引用实测，不从代码猜通过。

<a id="docs-capstone-talk-15min-8001000-难点二取消与人工副作用"></a>

#### 8:00–10:00 难点二：取消与人工副作用

状态观察、generation/fence、动作hash/expectedRevision、人工decision解释到具体合同。举自己真实运行或历史有标注的失败：迟到返回、审批资料版本变更、费用unknown等；没有真实provider不声称测过它的取消扣费。

明确取舍：不自动重放审批、不用提示词承担权限、不用整库reset作为恢复。合同/源码：[AI前端类型](../projects/researchdesk/frontend/src/ai/contracts.ts)、[Node参考](../projects/researchdesk/backend/src/ai/reference)。

<a id="docs-capstone-talk-15min-10001230-难点三发布和重建"></a>

#### 10:00–12:30 难点三：发布和重建

说明source/core/package hash区别，新候选同版门禁、三轮浏览器真负例、HTTP、恢复、full/release和坏候选回切。展示实际记录中的失败→修复→重验，旧05标历史；停启不是零停机，current是验收历史而非online。

R1原workspace新产物；R2同机新源码/env/数据/身份且披露OS/nvm/核SHA缓存；R3另一机器。bundle不是自包含，恢复库只读不resume，未知端口/PID拒绝。R2未实测就待办，公网与远程CI另轴。

<a id="docs-capstone-talk-15min-12301400-源码阅读与现场变体"></a>

#### 12:30–14:00 源码阅读与现场变体

RAGFlow固定v0.27.2九文件，TS retrievalTest→dataset/search→Python范围验证→Dealer→chunk映射；不是生成引用链，未跑上游。说明[不移植ADR](researchdesk.md#docs-capstone-decisions)：租户/owner、分页/引用不同，缺真实需求和评测，不为展示堆依赖。

现场改一个纯边界，例如TTL=1h、lower_bound同时间或SQL空分母，并运行自己选择的测试。不能用参考测试通过冒充本人独立题目完成；SQL只本连接TEMP fixture且guard不是真恶意SQL沙箱。

<a id="docs-capstone-talk-15min-14001500-岗位差距和下一阶段"></a>

#### 14:00–15:00 岗位差距和下一阶段

实际JD来源/可见性/校招年限分开。Node≠Go/Java，课程时间≠2年工作；校招资格不推定。用一条代码证据和一个缺口选单一后续12–16周分支 __，不报匹配百分比或录用承诺。

结尾陈述未测：真实AI __；学员独立 __；R3 __；remoteCI __；公网 __。至少留一条问题愿意现场说明代码和验证，而不是用框架名回避。


<a id="docs-capstone-talk-5min"></a>

<a id="docs-capstone-talk-5min-5分钟工程讲解参考提纲"></a>

### 5分钟工程讲解｜参考提纲

AI协作制作的参考，不是用户的独立经历。使用前按事实改“本人贡献”与当前验收；没有本人的练习/新RC/真实模型证据，不填虚构成绩。

<a id="docs-capstone-talk-5min-000040-用户范围和贡献"></a>

#### 0:00–0:40 用户、范围和贡献

ResearchDesk是自己授权的纯文本资料/笔记与后台AI任务工作台。三旅程是资料管理、带固定原文引用的问答、人工整理审批；不做支付/OCR/多人大SaaS。当前fake-v1/mock-v1，真实provider未实现。

本人独立完成 __；AI协作 __；只参考 __；未验证 __。不能把AI协作制作的底座说成独立生产系统。

<a id="docs-capstone-talk-5min-040140-一条请求链"></a>

#### 0:40–1:40 一条请求链

React通过同源Caddy到Node；Node验证cookie/CSRF/owner/版本和幂等，PG持久化任务，Redis隔离cache/queue，worker调用Conda Python授权候选工作流；结果回Node做状态/引用/审批合同，再由页面观察。Python不自己扩大资料范围，停止观察不取消任务。

<a id="docs-capstone-talk-5min-140250-一个可追问的难点"></a>

#### 1:40–2:50 一个可追问的难点

刷新会丢React内存但不丢后台任务；默认只在sessionStorage存有界句柄，不存问题/结果/token。先me重验owner，再GET同ID，按服务器状态读结果/审批或订阅；代次挡Alice旧回调写入Bob页面，临时503不当logout。

为什么不直接再POST？可能重复费用/副作用。为什么不服务端历史？它增加API/保留和权限策略，超本次一个增量。24h是体验TTL，不是权限和执行deadline。

<a id="docs-capstone-talk-5min-250400-实际验证与失败"></a>

#### 2:50–4:00 实际验证与失败

现场打开[06验收](verification.md)和一段[句柄代码](../projects/researchdesk/frontend/src/ai/reference/recent-task.ts)，按实际记录说纯/jsdom/Edge覆盖、新增POST=0和同版门禁；未跑保持pending。05旧失败/修复看[历史记录](verification.md)，不偷换为本章新实验。

可以挑一个已实际失败/恢复的记录，说明触发、检测、修复、再验证和限制；不能把环境启动错冒充真断言负例，或把停启回切说零停机。

<a id="docs-capstone-talk-5min-400500-限制和下一步"></a>

#### 4:00–5:00 限制和下一步

同tab句柄，不是跨设备历史；fake工程，不是语义质量；同机R2与跨机R3、公网/远程CI分开。上游RAGFlow只静态读一条固定检索链，未部署、未验证效果。下一分支 __，用具体JD差距和可验证目标解释，不同时换三套语言。

结束留一个现场追问：“若owner切换时旧GET迟到，哪条条件阻止它更新？能否改TTL并跑一条边界测试？”
