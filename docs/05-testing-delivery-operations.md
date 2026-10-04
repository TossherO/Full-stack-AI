# 测试、交付与运维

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

- [05｜测试、交付与运行：让系统可发布、可定位、可恢复](#docs-learning-05-testing-delivery-operations)

<a id="docs-learning-05-testing-delivery-operations"></a>

<a id="docs-learning-05-testing-delivery-operations-05测试交付与运行让系统可发布可定位可恢复"></a>

### 05｜测试、交付与运行：让系统可发布、可定位、可恢复



有效学习周：**W45–54，共 10 周、60–80 小时**。原资料核验2026-10-03；本地兼容与实施调整2026-10-04。已有 Linux/Docker/Git 经验直接复用；本阶段不重复基础安装，重点是完整软件交付与故障处理。

<a id="docs-learning-05-testing-delivery-operations-1-前置与学习范围"></a>

#### 1. 前置与学习范围

ResearchDesk 已有组件/接口测试、持久数据与任务、AI 评测集、鉴权与安全边界。进入本模块不是第一次写测试，而是把这些验证组合成发布门禁，并用端到端测试和故障演练补上缺口。

默认采用：已有 Vitest/pytest + Playwright、原生版本产物/进程控制、Caddy、本地发布门禁与可选GitHub Actions；Python继续独立Conda，PG/Redis继续原生。**不要求Docker，Compose改为选修对照**。监控先用脱敏日志和CLI可查询指标，Prometheus/Grafana/OpenTelemetry平台接入属于进阶；不要求自建Kubernetes集群。云部署费用、远程CI与外部账号由自己确认。

本模块能证明的是小型 AI 产品的可复现交付与运行能力，不是多地域高可用或大厂 SRE 经验。

<a id="docs-learning-05-testing-delivery-operations-2-三组主资料与按需参考"></a>

#### 2. 三组主资料与按需参考

中文优先用于教学和第一次理解；官方中文、社区译本、中文原创分开标明。需要核对工具版本、连接恢复和安全配置时，仍保留英文原始文档。以下资料均可免费阅读，不新增课程或云服务预算。

| 主资料 | 类型、费用与先修 | 阅读范围 |
| --- | --- | --- |
| [Microsoft Learn：用 Playwright 构建首个 E2E 测试（中文）](https://learn.microsoft.com/zh-cn/training/modules/build-with-playwright/)；[官方英文文档](https://playwright.dev/docs/intro) 校对 | 免费官方中文入门课程；有机器翻译痕迹，代码/术语保留原名。会 JS/TS、已有可运行 Web 应用；只运行本地测试，不需 Azure 云服务 | 先选「练习：Playwright 入门」理解项目、运行与报告，再写自己的行为测试。中文版未覆盖所有现代 API，定位器、等待、隔离和 trace 按对应版本官方文档核对；先用一个浏览器，不铺全部跨端矩阵 |
| [MDN官方中文SSE](https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events/Using_server-sent_events) ＋[本地原生运行中文讲义](05-testing-delivery-operations.md#resources-ops-reading-02-native-release-and-proxy)；[Caddy官方配置](https://caddyserver.com/docs/caddyfile/patterns)校对 | 中文机制入口免费，Caddy关键API仍英文；本地讲义为原创、上游原件单独标注许可 | 原生进程与就绪、构建/运行配置分离、静态产物、同源API、SSE和优雅退出；复用既有环境，不另建完整容器产品 |
| [GitHub Actions：Node 构建测试（中文）](https://docs.github.com/zh/actions/tutorials/build-and-test-code/nodejs) 与 [Python 构建测试（中文）](https://docs.github.com/zh/actions/tutorials/build-and-test-code/python) | 免费官方中文文档，不是第三方镜像；实际 runner/存储额度与账号方案有关 | 一条可重跑的质量流水线、测试产物与安全配置。没有远程仓库时先用同一套本地脚本，不能把未运行的 workflow 当已验证 CI |

按需中文参考：[Playwright 中文测试编写](https://playwright.cn/docs/writing-tests) 与 [中文版最佳实践](https://playwright.cn/docs/best-practices) 是社区镜像/翻译，未确认由 Microsoft 官方运营或完整同步，仅辅助理解；涉及 API、安装与测试行为仍核对官方英文。监控概念先读 [Arthur Chiao 的 SRE 中文读书笔记](https://arthurchiao.art/blog/sre-notes-zh/) 第 6 章“监控分布式系统”，它是作者笔记而非完整授权译本；四个黄金信号对照 [Google SRE 原章](https://sre.google/sre-book/monitoring-distributed-systems/)。[Caddy 反向代理](https://caddyserver.com/docs/quick-starts/reverse-proxy) 与 [自动 HTTPS](https://caddyserver.com/docs/automatic-https)、[k6 本地入门](https://grafana.com/docs/k6/latest/get-started/)、[Brendan Gregg 的 Linux Performance](https://www.brendangregg.com/linuxperf.html) 未在本次核验中找到足以替代的完整可靠中文入口，保留短篇英文关键参考。只读当周小节，计入原有资料预算，不把这些都扩成课程。

**中文实践对照**：先用 Microsoft Learn 的 [Playwright入门练习](https://learn.microsoft.com/zh-cn/training/modules/build-with-playwright/3-set-up-playwright) 看最小测试项目与报告，将目标改为本地双用户页面；再从MDN中文理解事件格式，结合既有PG/Redis/AI控制器完成原生产物/代理实验。本地已提供五篇原创中文讲义、六阶段练习与少量许可明确的上游原件；不整站下载许可不明的课程。目录与许可见 [本地资料](05-testing-delivery-operations.md#resources-ops-readme)。

Docker选修仍可参考 [《从入门到实践》](https://yeasy.gitbook.io/docker_practice/) 的多阶段构建/数据卷/网络/Compose，以及 [官方Compose入门](https://docs.docker.com/compose/gettingstarted/)；不替换本章默认原生环境、不计入必修工时，也不在一键测试中暗中使用Docker service containers。

<a id="docs-learning-05-testing-delivery-operations-3-w4546可靠的端到端验证1216h"></a>

#### 3. W45–46｜可靠的端到端验证（12–16h）

指定阅读：Microsoft Learn 中文课程的 Playwright 入门练习，中文测试编写与最佳实践按需辅助；用户可见定位器、测试隔离、自动等待与断言核对 [官方最佳实践（英文）](https://playwright.dev/docs/best-practices)。回看 01 的组件测试、02 的接口测试、04 的固定评测集；理解不同层验证的边界。

独立实验：给一个小型双用户页面写三条 E2E 流程，故意引入一次异步竞态或错误状态，确认测试会失败，然后修复。避免固定长 sleep；等待可见状态或有界事件。测试数据和账号每次可重建，不共享互相污染的全局状态。

ResearchDesk 增量：实现至少六条关键旅程：登录/退出；创建与编辑笔记；访问他人对象被拒绝；提交并查看任务；取消任务后迟到结果不覆盖；审批拒绝/批准与重复操作。默认使用 fake AI 保持确定性；真实 AI 评测单独运行，不让随机答案决定每次代码测试是否通过。

验收：同一测试套件连续运行至少三次没有随机失败；出现失败能用 trace/截图/request ID 定位。至少一个旧实现不能通过的新测试；前端通过不代表数据库不变量和 AI 质量通过，各自仍有对应测试。不要用 100% 行覆盖率代替关键行为。

<a id="docs-learning-05-testing-delivery-operations-4-w4748可追溯的原生产物与单入口运行1216h"></a>

#### 4. W47–48｜可追溯的原生产物与单入口运行（12–16h）

指定阅读：[本地原生运行中文讲义](05-testing-delivery-operations.md#resources-ops-reading-02-native-release-and-proxy)；MDN中文SSE格式与关闭；Caddy英文静态文件/反向代理小节。回看既有控制器的项目marker、PID和配置权限；不读完整服务器运维课程。

独立实验：把一个API构建为带manifest的产物，从新版本目录启动；拒绝hash不符或缺迁移历史的产物。区分build-time/runtime配置、代码目录/数据目录、产物可重建/数据不可随意删除。不对仓库、prefix或数据库运行广泛清理。

ResearchDesk增量：固定版本React产物、Node API/worker/dispatcher、Python AI源码使用同一release manifest；解释器、私有配置、PG/Redis和checkpoint在受保护运行workspace。适配现有代码对cwd/仓库层级的依赖，不能只copy dist。用Caddy在127.0.0.1:4173提供静态页与/api，同源Origin/CSRF保持，不能与Vite preview共占端口。数据库/Redis/Python不代理到浏览器。

验收：新版本目录按说明启动、分层就绪与自造smoke通过，环境文件/模型密钥不进bundle/产物/日志；换应用版本不删数据，重启worker不产生重复结果，SSE经代理真实增量。版本/全部迁移/依赖hash可识别；该bundle不是自包含解释器/数据库安装器，不声称跨任意平台可运行。

此时只有loopback HTTP组合运行，不自动获得公网安全。公开部署前另确认会话、TLS、可信代理、Origin、网络、资源和配额；不因Caddy支持自动HTTPS就自行采购域名或开放公网。

<a id="docs-learning-05-testing-delivery-operations-5-w4950ci发布候选与反向代理1216h"></a>

#### 5. W49–50｜CI、发布候选与反向代理（12–16h）

指定阅读：GitHub Actions 官方中文版 Node/Python 构建测试，关注依赖锁、测试命令、失败状态与产物；Caddy 英文反向代理与 HTTPS 入门。官方示例可能使用旧 Node 版本，按 00 的受支持版本和实际工具要求配置，不照抄运行时版本。

独立实验：故意让一次类型检查或接口测试失败，确认流水线阻止发布步骤；修复后产物对应明确版本。没有可用 GitHub runner 时，用相同本地脚本重跑，记录远程 CI 待验证；不购买 CI 服务解决起步问题。

ResearchDesk 增量：统一执行 lint/类型检查、组件和接口测试、Python 相关测试、确定性 AI 回归、E2E、构建。先保留一个明确通过的发布候选，再从产物部署；不在服务器上临时改代码生成另一套行为。使用 Caddy 在一个入口下提供静态页面与业务 API，AI 内部端点不直接公开。

本地门禁必须先处理旧DB套件的整test reset，改为随机fixture/scoped清理或等价scoped测试，不能直接拼所有npm check。区分fast/full/release，缺必要PG/browser验证不能将fast叫完整通过。远程CI候选ubuntu-24.04用固定原生PG/Redis、Conda与Chromium，不用依赖Docker的jobs.services；模板未实际运行须标待验证。

验收：错误检查确实使构建失败，不能用 `--if-present` 或忽略退出码掩盖缺少测试；发布产物与代码版本可追溯。配置错误时拒绝启动或明确失败；未受信任的 PR 不获得模型/部署密钥；CI 默认最小权限，第三方 action 按官方来源与固定版本/提交核对。真实模型评测先手动或受控触发，并有总调用上限，不能每个 PR 无限制调用。

可先在本机验证代理；本地证书信任与公网证书不同。只有自己确认云主机/域名预算、网络和安全配置后才实际公开。公网场景校验 DNS、TLS、正确的代理信任配置、安全 Cookie、会话持久化、CSRF、访问限制与 AI 配额；TLS 自动化不自动解决这些问题。

<a id="docs-learning-05-testing-delivery-operations-6-w5152监控性能与线上式排障1216h"></a>

#### 6. W51–52｜监控、性能与线上式排障（12–16h）

指定阅读：SRE 中文笔记第 6 章的延迟、流量、错误、饱和度思想，对照 Google SRE 原章；k6 的首个测试与结果；Brendan Gregg 的 Linux 性能工具图，按实际症状选择工具。SRE 原书是 2016 年的概念来源，不把它当作现今工具安装教程。Node 内存/CPU 分析可以回查 [Node Learn](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs) 的诊断章节。

独立实验：仅在专用test隔离fault/fixture中选择可控CPU或慢查询的一项，按“确认范围→看系统资源→关联请求/查询→定位假设→修改→同条件复测”排障。用精确自有PID资源、脱敏日志、查询计划/profiler获取证据，不增加任意SQL/shell故障入口；单看CPU不能说明原因。

ResearchDesk 增量：至少能观察 HTTP 错误/延迟、队列等待与失败、DB 查询或连接池压力、AI 成功/失败与费用。建立 request/job/trace ID 关联，脱敏日志；使用本地 fake AI 做小规模压测，逐步增加并发，设置超时和停止条件。真实模型的限额与性能另测，不能外推 mock 吞吐。

默认使用小型Node HTTP负载器，k6选修；仅manifest绑定的本机test/synthetic账户，限并发1/2、请求/AI总数、时限与资源止损。202受理、排队、完整任务延迟分开，不用成功p95掩盖超时/错误；性能没有稳定改善就保留失败假设，04现有序列化报告不当作已成功优化。

验收：记录数据规模、机器、并发、请求数、p50/p95、错误率与资源；针对一个明确瓶颈完成控制变量对比与同条件复测，解释是否有质量或资源代价。未获得稳定改善时保留失败假设与证据，不以“必须优化成功”逼迫删慢样本。指标没有预设“必须千级 QPS”；小样本分位数不冒充生产统计。只压测自己的本地/授权服务，不对第三方 API 或公司系统发压测流量。

产出一页排障手册：如何启动/确认配置、如何查询任务和日志、如何辨别 DB/队列/AI 失败、何时降级、如何止损。用户界面能显示明确失败或稍后重试，不因依赖失败无限旋转。

<a id="docs-learning-05-testing-delivery-operations-7-w5354回滚备份与恢复演练1216h"></a>

#### 7. W53–54｜回滚、备份与恢复演练（12–16h）

指定阅读：回看 [03的迁移与恢复](03-data-and-concurrency.md#docs-learning-03-data-and-concurrency)、04持久状态/调用许可、已有发布与PG恢复脚本。资料约2h，其余优先做受控演练；不需要Docker数据卷课程作为前置。

独立实验：在专用测试环境部署新应用版本，使其故意失败，再切回上一个明确版本。说明应用回滚不自动等于数据库迁移回滚；优先采用兼容字段增补与受控修复，不执行未经演练的降级 SQL。

ResearchDesk 增量：依次演练缓存不可用、队列不可用、worker 中断、模型超时和一次应用坏版本。复用 03/04 的故障夹具，避免重写全部；验证恢复后状态可解释、数据不越权、没有重复业务结果。将备份恢复到另一个测试数据库，核对代表性数据、关系和应用查询。

应用N−1仍须包含完整已应用迁移及相同checksum，加法迁移不自动保证回滚。既有03恢复只有六张自造夹具表，dev迁移备份只是schema；本章另库演练需加入AI快照/结果/审批/许可和对应checkpoint的读取校验。目标不冒充dev/test，合成数据可恢复不等于恢复库已能自动调度或代表用户全量灾备。

验收：有发布/回滚、真正另库恢复、故障时间线与改进项；记录实测耗时、静止窗口与夹具损失范围，不虚报99.99%或生产RPO/RTO。只作用于本轮自有test进程/数据，用户原有服务不拿来kill，恢复不覆盖已有库。归档/恢复目标默认保留，清理前明确授权和精确目标。

<a id="docs-learning-05-testing-delivery-operations-8-发布前安全与费用检查"></a>

#### 8. 发布前安全与费用检查

- 不把开发身份 stub、默认密码、内存会话 store 和调试堆栈带到公开环境。
- PostgreSQL、Redis 和 Python AI 内部接口不公开；服务身份权限明确，应用运行账号不使用数据库超级用户。
- 用户输入和模型输出都按不可信数据处理；Markdown/HTML 安全渲染，上传大小/类型/存储范围有界；不提供任意 URL 抓取和 shell 工具。
- 密钥只在服务端/授权的 secret 配置中；日志、测试报告、截图、镜像和学习记录均需检查敏感信息。
- 真实模型调用有并发/配额/预算上限；云主机和存储先核对费用，日志保留和备份也计入预算，不宣称云服务永久免费。
- 公开或邀请他人试用前说明资料存储、模型发送范围、日志与删除方式；默认使用允许使用的测试资料。

<a id="docs-learning-05-testing-delivery-operations-9-能力层级与完成清单"></a>

#### 9. 能力层级与完成清单

基础：原生版本产物可重建、确定性测试和手动发布/回滚可重复。阶段目标：在此基础上，有实际运行的CI或明确待验证状态、真实浏览器E2E、性能诊断、故障和恢复报告。是否购买云主机不是达标条件；未测公开安全性不声称已验证。

- [ ] 六条关键旅程有可靠 E2E，权限和 AI 质量分别验证。
- [ ] 干净测试环境能重建；版本、配置、代码/状态目录和loopback网络明确。
- [ ] CI/本地等价脚本能因真实失败阻止发布，产物可追溯。
- [ ] 反向代理与认证配置有测试，未把内部服务暴露给用户。
- [ ] 一次同条件性能对比、证据驱动的诊断与复测，保留失败假设。
- [ ] 一次坏版本回滚和一次另库恢复，含状态/数据检查。
- [ ] 脱敏的运行手册、失败时间线、费用和已知限制齐全。

进阶只选一个方向：OpenTelemetry 到现有 trace 平台；Prometheus/Grafana 指标；更强的发布隔离或容器编排。Kubernetes、Terraform、多云、多地域高可用均不计入本阶段必修；确有运维岗位目标后在 06 延伸。

忙碌时先削减全浏览器矩阵、监控平台、自托管 Langfuse 和公有云采购；保留权限测试、可重建运行、坏版本回滚和真实备份恢复。


## 环境与运行

- [05 原生测试、发布与运行环境](#environments-ops-readme)

<a id="environments-ops-readme"></a>

<a id="environments-ops-readme-05-原生测试发布与运行环境"></a>

### 05 原生测试、发布与运行环境

[章节](05-testing-delivery-operations.md#docs-learning-05-testing-delivery-operations) · [中文讲义](05-testing-delivery-operations.md#resources-ops-readme) · [O0–O5练习](05-testing-delivery-operations.md#labs-ops-readme) · [制作方验收](verification.md)

<a id="environments-ops-readme-1-范围与准备"></a>

#### 1. 范围与准备

本章复用 ResearchDesk，不使用 Docker。业务 Node24.21.0/npm11.19.0（nvm）、AI Conda Python3.12.14、原生 PG18.6/pgvector0.8.7/Redis7.2.14；新增 Caddy2.11.7、Playwright1.63.0。固定下载版本、SHA与来源见 [tools.lock.json](../environments/ops/tools.lock.json)、[SOURCES.md](sources.md#environments-ops-sources)。

先完成02–04环境初始化、test数据库0001–0004迁移、vector扩展与两种mode的checkpoint setup。本章普通启动**不替你安装环境、初始化或迁移**。缺marker、版本、权限、迁移、未知端口/PID均拒绝，不自动 reset。旧 `data-http-smoke` 与固定seed contract不属于本章聚合门禁，不能为了补一个绿色调用旧重置入口。

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm use
node scripts/ops-preflight.mjs --runtime
node scripts/install-ops-caddy.mjs
node scripts/ops-check.mjs --reference --level=fast
```

未加 `--reference` 的学员模式不会静默使用答案；learner TODO红色是练习状态。`fast` 不运行PG/E2E，不能叫发布通过。解释器位于 `.local/ai/conda`，不修改conda base。`ops-preflight`不启停数据服务。

<a id="environments-ops-readme-2-构建启动与精确清退"></a>

#### 2. 构建、启动与精确清退

```bash
node scripts/ops-build-release.mjs --reference --release-id=release-my-first
node scripts/ops-stack.mjs start --reference --release-id=release-my-first --run-id=run-my-first
node scripts/ops-stack.mjs status --run-id=run-my-first
node scripts/ops-http-smoke.mjs --run-id=run-my-first
node scripts/ops-observe.mjs --run-id=run-my-first
node scripts/ops-load.mjs --run-id=run-my-first
node scripts/ops-stack.mjs freeze --run-id=run-my-first
node scripts/ops-stack.mjs stop --run-id=run-my-first
```

固定站点 `http://127.0.0.1:4173/ai-reference.html`，另有 `integration-reference.html`、`data-reference.html`。不可同时运行Vite preview4173；不要混用localhost/127.0.0.1。测试账号是本轮随机合成账号，保存在私有 `.local/ops/runs/<runId>/browser-public.json`，不是已有用户账号。不要将该JSON贴到公开报告。

`start`从新artifact目录运行同版React/Node/Python/Caddy，代码不读源码cwd；解释器、数据、env/checkpoint位于原workspace。release pair均须校验，单独伪造cwd不生效。静态root只有frontend dist，Caddy只代理 `/api/*`；Python内部接口、PG、Redis、env不在站点根。默认loopback HTTP，不是已验收公网产品。

控制器验证本轮PID、Linux startTicks、完整argv/cwd再退出，不使用killall。记录并仅停止自己启动的test数据服务，原已运行服务保留。`freeze`停应用但保留本轮数据/数据库连接条件，供恢复；`stop`精确清理本轮两账号及owner行、checkpoint、观察到的会话SID与随机队列，再核对非本轮数据快照。**启动失败时保留run.json与诊断，先status，再stop明确runId；不要手工删整个.local。**

产物白名单不含temp、env、tests、原始trace或node_modules；production依赖首次按package-lock物化，后续校验依赖tree hash。manifest与外部gate报告绑定sourceTreeHash/coreHash，不把不存在的Git revision编造出来。Python运行禁止在artifact写pycache；应用更新不迁移或降级数据库。

<a id="environments-ops-readme-3-本机-windows-edge"></a>

#### 3. 本机 Windows Edge

当前 Ubuntu20.04不在Playwright1.63支持Linux范围。采用用户已授权的私有Windows Node，浏览器仍用已安装Edge，不升级系统，不安装全局软件，不改Windows PATH。原生Windows客户端只读取合成浏览器描述，不读取DSN/HMAC/setup文件，单独npm缓存和node_modules。每次临时context，`chromiumSandbox:true`，不使用日常登录profile。

```bash
node projects/researchdesk/e2e/windows-client.mjs prepare-node
node projects/researchdesk/e2e/windows-client.mjs prepare-client
node projects/researchdesk/e2e/windows-client.mjs spike
node projects/researchdesk/e2e/windows-client.mjs run reference .local/ops/runs/run-my-first/browser-public.json
```

客户端源代码改动后 `refresh-client` 仅同步代码/类型检查；重复安装不是运行测试的前提。Linux与Windows客户端包不能互换。Windows进程需WSL interop可用；若受限制，保持平台检查失败，不自动转HTTP绿灯。prepare不等于六条旅程通过。

旅程会批准归档Alice一份文档，故**每一轮应是新fixture/run**，不能直接在同一run反复执行参考旅程。编排入口见 `node scripts/ops-e2e.mjs --help`；三轮报告必须同release、workers1、retries0、每轮6个passed。负例必须是预期错误断言，不接受浏览器启动/网络失败冒充“负例成功”。trace和HTML报告仅私有保存，不上传个人浏览器资料。

<a id="environments-ops-readme-4-另库恢复与发布门禁"></a>

#### 4. 另库恢复与发布门禁

先在新本轮run执行 `ops-http-smoke --restore-fixture`，构造成功问答、待审批interrupt、实际消费后标unknown的合成账本；仅自造状态模拟，未调用真实模型。`freeze`后方可执行：

```bash
node scripts/ops-restore.mjs --owner=<本轮Alice-UUID> --run-manifest=.local/ops/runs/<runId>/run.json
```

不要把 `<...>` 原样输入shell。该脚本只接受本轮合成owner、frozen精确进程证据、完整迁移及固定vector版本。导出一致性snapshot，恢复到**新唯一数据库**，用户密码替换为NO_LOGIN占位，不导出session。包括15张业务表与checkpoint/blob/write/consumption；用真实PostgresSaver与应用Repository只读比较，恢复reader无写/DDL权限、无正常backend marker，**不会自动续调度**。归档、新库、新隔离角色与只读凭据默认保留，不自动删除。

完整门禁要求实际PG/Redis检查、同artifact HTTP、三轮真实浏览器与负例、O4观察/两档有界负载、O5另库恢复报告齐全。一体编排：`node scripts/ops-verify.mjs --reference --release-id=<releaseId> --client=windows`（固定受支持Linux机用linux）；先构建该artifact，再运行编排，过程中不可改源码。每轮独立fixture，默认最终精确清退；真实另库与归档保留。孤立手动执行若缺聚合receipt，full仍pending；不要手写passed=true。`release`只检查同版full，发布/回滚入口见 `ops-release.mjs` 和 `ops-drill.mjs`；只有已完整通过的N−1可以做坏版本演练基线，不能把探针bundle当已通过版本。

`.github/workflows/ops-reference.yml` 是**未来CI模板**，当前没有远程仓库/runner执行证据。CI-only bootstrap只接受GitHub-hosted Ubuntu24.04 x64干净runner，固定原生工具与Conda，不允许在日常本机安装，也不使用Docker服务容器。上传白名单合成summary，不上传私有env、DB、trace。CI运行和公网部署需后续用户明确选择。

<a id="environments-ops-readme-5-排障与限制"></a>

#### 5. 排障与限制

1. 先确认fixed Node、release/runId、7个自有组件、数据库/Redis身份、Origin4173。不要以静态首页200代替ready，更不要以ready代替业务闭环。
2. HTTP完成日志按有限operation标签聚合；request/task关联仅私有。先看202受理、queued等待、整体任务结束各自耗时，再看自有PID资源、PG只读采样、许可unknown与失败类。
3. `ops-load`仅固定loopback、当前本轮账户；并发1/2、合计≤200HTTP/≤16AI/5分钟，低内存/不就绪/高错误率止损，只取消本次精确新task。这里fake和小样本p95不代表真实供应商或生产SLA。
4. 失败时先冻结再精确cleanup；需要保留诊断可不删除archive。权限不符、checksum/PID变化、restore失败都应停在红色，不通过宽泛chmod、reset、FLUSHALL、复制迁移骗过核验。

剩余人工抽查及每项制作方实测状态以 [验收记录](verification.md) 为准。学员TODO、上一章人工抽查、真实AI语义效果与公网安全从不因本章参考通过而自动完成。


## 本地资料导航

- [05 测试、交付与运行：本地资料](#resources-ops-readme)

<a id="resources-ops-readme"></a>

<a id="resources-ops-readme-05-测试交付与运行本地资料"></a>

### 05 测试、交付与运行：本地资料

先读本章[学习路线](#学习路线)和[环境与运行](#环境与运行)。本章安排 W45–W54、60–80 小时；无 Docker、不用真实模型、不购买云服务。

| 顺序 | 原创中文讲义 | 实践 |
| --- | --- | --- |
| 1 | [测试分层、浏览器隔离与等待](05-testing-delivery-operations.md#resources-ops-reading-01-browser-testing) | O0 平台门禁；O1 六旅程 |
| 2 | [原生产物、进程与代理](05-testing-delivery-operations.md#resources-ops-reading-02-native-release-and-proxy) | O2 校验、产物运行、SSE |
| 3 | [失败门禁与 CI 安全](05-testing-delivery-operations.md#resources-ops-reading-03-quality-gates-and-ci) | O3 fail-closed、产物绑定 |
| 4 | [指标、有限负载与排障](05-testing-delivery-operations.md#resources-ops-reading-04-observability-and-performance) | O4 统计与控制变量 |
| 5 | [回滚、备份与另库恢复](05-testing-delivery-operations.md#resources-ops-reading-05-rollback-and-restore) | O5 兼容、恢复、复盘 |

这五篇是本仓库原创案例解释，不是官方文档的翻译。固定的少量上游正文位于 [upstream](../resources/ops/upstream/README.md)；[来源与许可](sources.md#resources-ops-sources) 区分正文、代码、软件、社区翻译。讲义中的命令在仓库根运行，先使用固定 Node 24.21.0。所有有副作用的操作只交给受保护控制器；纯练习不访问网络、数据库或个人目录。

参考实现通过不等于学员作业完成，模板存在不等于远程 CI 已运行，HTTP/jsdom 通过不等于真实浏览器通过。当前主机 Ubuntu 20.04 不在 Playwright 1.63.0 支持范围；使用 Windows 11 的独立 Node/现有 Edge，不能在原 WSL 自动安装浏览器或升级系统。


## 中文机制讲义

- [测试分层、浏览器隔离与等待](#resources-ops-reading-01-browser-testing)
- [原生产物、进程与代理](#resources-ops-reading-02-native-release-and-proxy)
- [失败门禁与 CI 安全](#resources-ops-reading-03-quality-gates-and-ci)
- [指标、有限负载与排障](#resources-ops-reading-04-observability-and-performance)
- [回滚、备份与另库恢复](#resources-ops-reading-05-rollback-and-restore)

<a id="resources-ops-reading-01-browser-testing"></a>

<a id="resources-ops-reading-01-browser-testing-测试分层浏览器隔离与等待"></a>

### 测试分层、浏览器隔离与等待

<a id="resources-ops-reading-01-browser-testing-机制每层回答不同问题"></a>

#### 机制：每层回答不同问题

纯函数测试回答状态规则是否正确；组件测试回答交互和渲染是否符合合同；真实 HTTP 测试回答会话、数据库、队列和执行侧是否连通；浏览器测试才会覆盖真实 Cookie、页面导航、浏览器原生校验、静态资源和代理。六条 browser journey 不应替代前面的快速检查。失败越靠近底层，诊断应越先从该层做起。

Playwright 的新 context 有独立 Cookie/localStorage。同 context 的两个 page 则共享身份，适合验证退出是否使旧页面失效。不同 context 的 Alice/Bob 适合验证权限：Bob 看不到 Alice 列表，并且真实认证请求外人对象仍应 404。context 隔离不等于 PostgreSQL 隔离；账户、对象、队列和 dispatcher scope 必须由本批 fixture 控制器建立并精确清理。

点击会自动等待目标可见、稳定、可操作，但不会替你判断业务完成。HTTP 202 是受理，不是成功；`cancel_requested` 是请求，不是执行侧 ACK；停止 SSE 订阅也不是取消任务。用有界的状态断言等待 `succeeded`/`cancelled`，同时核对结果归属、revision/generation。SSE 会持续连接，`networkidle` 不是这里的完成条件。

<a id="resources-ops-reading-01-browser-testing-反例绿色不一定证明用户旅程"></a>

#### 反例：绿色不一定证明用户旅程

`page.route('**/api/**', route => route.fulfill(...))` 把所有响应改成预制 JSON，可以证明某种 UI 渲染，但不能证明 PG、worker、HMAC 或取消 fencing 正常。`waitForTimeout(10000)` 在快机器浪费时间，在慢机器仍失败。`retries: 3` 可能把偶发竞态藏起来。这里固定 worker=1、retries=0；连续三轮六条都成功才是参考旅程验收。

刷新后的产品行为是任务 ID 输入清空，用户粘贴刚才 ID 后查询，不会自动重发创建。重复批准同一票据返回当前任务 200，revision/generation 不增加；不同决策才冲突。归档后资料仍在普通列表，但新的 AI 提交必须被服务器拒绝。不要把“更理想的 UI”写成已有合同。

<a id="resources-ops-reading-01-browser-testing-代码阅读入口"></a>

#### 代码阅读入口

读 [Playwright 配置](../projects/researchdesk/e2e/playwright.config.ts)、[六旅程参考](../projects/researchdesk/e2e/reference/journeys.ts)、[学员 TODO](../projects/researchdesk/e2e/learner/journeys.ts)、[公开 descriptor 白名单](../projects/researchdesk/e2e/fixtures/public-descriptor.mjs)，再读 [真实 AI 页面](../projects/researchdesk/frontend/src/ai/reference/AiReference.tsx)。role/label/可见文本优先；不要通过 React 内部 state 或数据库后台写入绕过 UI。

<a id="resources-ops-reading-01-browser-testing-小实验"></a>

#### 小实验

先做 O1 的纯结果发布练习，造一个状态仍 `running` 的任务和已经到达的旧结果，说明为什么不能展示。再经控制器运行参考六旅程。单独运行负例：把 202 当成功，立即找“已提交结果”；它应红，不能把负例并入正常发布门禁或吞掉退出码。

trace 保留 DOM、网络与合成密码；截图 mask 不等于 trace 脱敏。失败 trace、截图、报告和会话清理收据只放 `.local/ops`，不要提交或上传。浏览器只读 `browser-public.json`，不会读取 DSN/HMAC；私有 session receipt 仅存 SID，不存 Cookie 签名。

<a id="resources-ops-reading-01-browser-testing-验收"></a>

#### 验收

六条真实旅程三轮零 retry，明确 OS/Node/Edge/Playwright；负例退出非零；learner TODO 仍红直到自己实现。平台不支持、未运行和远程未验证单独记录，不能写成 skip 后的“完整通过”。[官方隔离](https://playwright.dev/docs/browser-contexts)、[自动等待](https://playwright.dev/docs/actionability)、[认证状态安全](https://playwright.dev/docs/auth)、[trace](https://playwright.dev/docs/trace-viewer)。


<a id="resources-ops-reading-02-native-release-and-proxy"></a>

<a id="resources-ops-reading-02-native-release-and-proxy-原生产物进程与代理"></a>

### 原生产物、进程与代理

<a id="resources-ops-reading-02-native-release-and-proxy-机制可追溯代码与可变状态分开"></a>

#### 机制：可追溯代码与可变状态分开

bundle 保存某版代码、静态页面、迁移历史、package/lock、Python 源包和运行锁。它不包含系统解释器、数据库或完整工具链，不是自包含安装器。状态 root 则保存私有 env、PG/Redis、checkpoint、trace。发布模式要求显式 root、真实目录、marker 和权限；不能依赖 `cwd` 猜仓库，更不能找不到文件时悄悄回退源码。

manifest 把 releaseId、mode、target、文件 SHA、源码摘要、运行锁和门禁结果绑在一起。当前仓库没有 Git 时 revision 为 null，使用确定性 sourceTree 摘要；不要捏造 commit。相同核心内容的 hash 可重现，但打包时间和压缩元数据单列，不假称两个归档一定逐字节相同。

原生部署同样需要明确进程所有权。控制器只停止记录的本批 PID，复核 argv/cwd/marker；未知占用拒绝接管。产物启动后 frontend、Node、dispatcher/worker、Python 必须同版。运行指针用原子 JSON，不靠未经验证的 `current` symlink。首版允许短暂停机，不宣称零停机。

<a id="resources-ops-reading-02-native-release-and-proxy-机制caddy-的唯一公开入口"></a>

#### 机制：Caddy 的唯一公开入口

站点固定 `http://127.0.0.1:4173`，同时 `bind 127.0.0.1`，关闭本练习不需要的 admin endpoint/自动 HTTPS。`localhost` 和 `127.0.0.1` 不能混用。`/api` 完整透传给指定 Node，真实 Origin 保留；静态 root 仅 frontend/dist。不要把 Python、PG、Redis 或管理路由放进代理，也不要把未知 `/api` 用 SPA fallback 变成 200 HTML。

`text/event-stream` 本身触发即时 flush，不默认添加 `flush_interval -1`；该选项会改变下游断开时上游请求的取消行为。普通 API 的短超时与 SSE 的长订阅期限不同。SSE 内容按空行分隔事件，不能假设每个 TCP chunk 都是一条消息。读本地 [MDN 中文原件](../resources/ops/upstream/mdn-using-server-sent-events.zh-CN.md)，理解 `.close()` 只断订阅。

<a id="resources-ops-reading-02-native-release-and-proxy-反例"></a>

#### 反例

只拷贝 backend/dist 然后运行，迁移器可能找不到 package/migrations；只拷 Python src，它可能把私有状态写回错误根。整仓 zip 则可能带上 env、数据库、auth state 和用户文件。能 curl 首页也不证明正确代理：若未知 API 返回首页，404 合同已被破坏。Caddy 绑定裸端口也不等于仅 loopback。

<a id="resources-ops-reading-02-native-release-and-proxy-代码阅读入口与实验"></a>

#### 代码阅读入口与实验

读 [控制器](../environments/ops/native-ops-control.mjs)、[参考 Caddyfile](../environments/ops/Caddyfile.reference)、[根目录适配](../projects/researchdesk/backend/src/infrastructure/roots.ts) 以及 [O2 练习](05-testing-delivery-operations.md#labs-ops-02-release-and-proxy-task)。纯练习先识别路径穿越、重复文件、缺迁移、私有路径和错误 runtime；实际 hash 校验由发布工具读文件完成，两者不是同一证据。

经控制器创建两次同源合成 bundle，比对核心 hash；修改 staging 中一个测试副本文件，验证校验拒绝，正式产物和原 dev 不变。通过产物/Caddy检查首页、404、`/.env`、内部 AI 路径及真实 SSE 增量，不能用 Vite 代理替代最终入口。

<a id="resources-ops-reading-02-native-release-and-proxy-验收与边界"></a>

#### 验收与边界

manifest 缺项/hash 错/runtime 错都失败；产物从自身目录运行；代理只公开允许入口，SSE 超过普通 5 秒仍增量到达。发行不自动迁移或清库。本地 HTTP 的 secure=false Cookie 不等于公网生产安全；TLS、域名、代理信任与公网部署另需设计和授权。[Caddy 绑定](https://caddyserver.com/docs/caddyfile/directives/bind)、[流式代理](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#streaming)。


<a id="resources-ops-reading-03-quality-gates-and-ci"></a>

<a id="resources-ops-reading-03-quality-gates-and-ci-失败门禁与-ci-安全"></a>

### 失败门禁与 CI 安全

<a id="resources-ops-reading-03-quality-gates-and-ci-机制完整通过必须闭合必要检查"></a>

#### 机制：完整通过必须闭合必要检查

fast 聚合固定版本、类型、纯单元/组件/合同、Python 非 PG、合成评测和构建。它明确没有证明真实 PG、Redis 或 browser。full 再加入真实隔离数据、权限/取消/预算/恢复，以及产物经 Caddy 的六条 browser journey。release 只接受同一个 releaseId/sourceTree/artifact/锁对应的 full，防止把旧绿色报告给新产物使用。

每项必须有 passed/failed/not-run/skipped 等明确状态、退出码和版本关联。缺失、超时、平台不支持、skip 不能当 passed；未做 O5 时恢复应 pending，不应放行发布。旧测试含整 test reset，不能直接串进本机 full；scoped wrapper 或等价新套件经验证后才纳入。多个真实 PG 操作串行，纯检查可并行。

<a id="resources-ops-reading-03-quality-gates-and-ci-反例只检查最后一个命令"></a>

#### 反例：只检查最后一个命令

shell 中 `checkA; checkB` 若 A 失败、B 成功，单看最后退出码会误绿。`--if-present` 可让必要脚本不存在时成功，`|| true` 则主动掩盖失败。只有检查到所有必要任务、逐个收集退出状态，并把任何不确定视作不通过，才是真门禁。学员缺实现也必须红，不能自动切到 reference。

<a id="resources-ops-reading-03-quality-gates-and-ci-ci同样合同不同环境"></a>

#### CI：同样合同，不同环境

GitHub `services`/job container 依赖 Docker，本章不使用。ubuntu-24.04 上原生固定 Node、Conda prefix、PG/Redis/Caddy 和匹配 Chromium；runner 自带的软件版本不同，不能冒充锁定环境。Conda 安装器先固定版本/SHA，临时 prefix 安装，不修改 base。缓存键含 OS/架构/所有锁，命中缓存也复核实际版本；缓存不能含 env、PG、Cookie、trace。

workflow 权限最小 `contents: read`；checkout 不持久化凭据；第三方 action 固定完整 SHA，记录审核的发布版本。普通 pull_request 不需要真实模型或部署 secret。不要在 pull_request_target/workflow_run 的特权上下文执行不可信 PR 代码，也不要把不可信 PR 的 artifact 直接用于特权部署。只上传审查的合成摘要/允许产物，短保留期、找不到文件报错，原始 trace 默认不上传。

<a id="resources-ops-reading-03-quality-gates-and-ci-阅读入口"></a>

#### 阅读入口

读 [O3 任务](05-testing-delivery-operations.md#labs-ops-03-quality-gates-task) 与受保护门禁脚本，再对照 [官方中文 Node](https://docs.github.com/zh/actions/tutorials/build-and-test-code/nodejs)、[Python](https://docs.github.com/zh/actions/tutorials/build-and-test-code/python)、[安全使用](https://docs.github.com/zh/actions/reference/security/secure-use)。本地 upstream 是固定的英文内容原稿，保留 Liquid include，不是离线网页；其中示例版本和 `--if-present` 不是本章的配置规范。

<a id="resources-ops-reading-03-quality-gates-and-ci-小实验与验收"></a>

#### 小实验与验收

纯练习造三种红：必要项缺失、browser skipped、通过报告属于另一 releaseId。再用控制器的临时测试副本制造类型/合同失败，记录非零退出和 release pointer 未变化；修复后在同候选版本重跑。禁止通过危险 reset 或真模型故障制造红。

验收说明 fast/full/release 的证据范围，各必要检查不可缺，失败真实阻断。远程仓库/runner 未运行就记“模板未验证”，本地绿色不能证明远程原生依赖、Chromium 系统依赖或 artifact 上传正确。[官方权限语法](https://docs.github.com/zh/actions/reference/workflows-and-actions/workflow-syntax#permissions)、[服务容器依赖 Docker](https://docs.github.com/zh/actions/tutorials/use-containerized-services/use-docker-service-containers)。


<a id="resources-ops-reading-04-observability-and-performance"></a>

<a id="resources-ops-reading-04-observability-and-performance-指标有限负载与排障"></a>

### 指标、有限负载与排障

<a id="resources-ops-reading-04-observability-and-performance-机制四类信号与不同时间段"></a>

#### 机制：四类信号与不同时间段

延迟说明用户等多久；流量说明处理多少；错误说明失败比例和类型；饱和度说明队列/连接池/资源接近限制。CPU 高只是线索，不直接等于瓶颈。HTTP 202 延迟、queued 等待、执行耗时、完整任务结束延迟要分别报告；任务受理快但排队久仍可能体验差。

单进程优先用单调时钟；跨进程 wall clock 会有偏差，轮询还会带来采样误差。p95 不是平均值，也不是“95%都更快”的生产承诺。本练习用 nearest-rank：排序后取 ceil(0.95×n)−1；n=1 时 p50/p95 相同。成功分位数只能对成功计算，必须同时写 failed/timeout/cancelled 数量和样本数。零成功时分位数为 null，不能用 0ms 假装很快。

<a id="resources-ops-reading-04-observability-and-performance-标签与隐私"></a>

#### 标签与隐私

requestId/taskId/runId/releaseId 用于私有关联；公开 metric 标签仅固定组件/操作/错误类。不把用户名、任务 ID、正文、问题、Cookie 或 DSN 做高基数标签。浏览器没有全用户 SQL/指标端点。记录指标失败不能改变业务提交、取消或关闭顺序。

<a id="resources-ops-reading-04-observability-and-performance-反例与实验边界"></a>

#### 反例与实验边界

删掉超时样本再报“p95改善”，实际上可能只是更慢的请求全失败。改变并发、输入、版本、模型、重试次数后对比两个数字，无法归因。当前 loopback + fake + 教学延迟不是生产负载，不能据此承诺 SLA，也不能推断真实模型的费用或质量。

本章只经白名单本机 test 入口。两档并发1/2，每档 HTTP 最多60次或60秒；AI最多8任务/档，总HTTP200、AI16，全场5分钟硬上限。错误率>20%、ready失效或可用内存<1GiB提前停止并只清自己。负载器记录自身资源，避免“压测工具先饱和”。任何采样都不能绕 owner80/task3 等原有额度限制。

<a id="resources-ops-reading-04-observability-and-performance-代码入口与小实验"></a>

#### 代码入口与小实验

读 [O4 统计练习](05-testing-delivery-operations.md#labs-ops-04-observe-and-load-task)、ops 观察器/负载器，以及 AI trace 的私有关联字段。先手算十个成功延迟和两个超时，检查统计程序是否保留失败分母；再只改变一个受保护的慢 fake/CPU 故障变量，相同 fixtures、负载和版本规则复测，并回归权限、取消、预算和合成评测。

若没有稳定收益，记录“假设未证实”；不能通过降低输出标准或隐藏失败得到绿色。04的一次序列化尝试 p95 反升就是有用反例，不应继承“优化成功”结论。

<a id="resources-ops-reading-04-observability-and-performance-验收"></a>

#### 验收

报告环境/版本、样本、成功失败超时取消、算法、p50/p95、资源及误差。交一页排障手册：症状→关联证据→可证伪假设→单变量实验→回归→结果，不堆整套监控云。[Google 四类信号原章](https://sre.google/sre-book/monitoring-distributed-systems/) 和 [中文社区笔记](https://arthurchiao.art/blog/sre-notes-zh/) 仅在线参考，许可未确认的社区全文不下载。


<a id="resources-ops-reading-05-rollback-and-restore"></a>

<a id="resources-ops-reading-05-rollback-and-restore-回滚备份与另库恢复"></a>

### 回滚、备份与另库恢复

<a id="resources-ops-reading-05-rollback-and-restore-机制代码回滚不自动回滚数据"></a>

#### 机制：代码回滚不自动回滚数据

N−1 的代码能否读当前 schema/状态，是回滚的前提；“旧目录还在”只证明文件存在。候选 release 的 runtime/依赖锁、mode、target、manifest/hash、可支持 schema 都要匹配。原地 down migration 可能删数据，不能用它来强行让旧代码能启动。本章不自动迁移，不要求零停机。

坏 N 演练先保存成功的 N−1 full 证据，部署控制器只管理自己的进程。发现 readiness/smoke 失败，记录发现、停止、重新验证 N−1、启动、ready、任务烟测和 pointer 提交时间。若旧版也失败，记录明确停机，不称回滚成功。旧报告不能覆盖现候选产物的检查。

<a id="resources-ops-reading-05-rollback-and-restore-备份和恢复不是同一件事"></a>

#### 备份和恢复不是同一件事

schema dump 不含业务数据；有文件、有 SHA 或 `pg_dump` 退出0也不证明可恢复。PostgreSQL custom-format archive 适合核对 `pg_restore --list` 和另库恢复。还要恢复相应角色/权限、扩展、迁移合同，再比较确定性合成摘要：资料正文/版本、任务状态、审批/归档、来源引用和相关 checkpoint。所有归档私有，可能含合成密码或状态。

AI checkpoint 的持久状态与业务 PG 相互有关。恢复 checkpoint 后要能用对应 Postgres saver 读取匹配的 checkpoint、metadata、pending writes，而不只是 SQL 表行数大于0。恢复到全新隔离库及运行根，不能覆盖原 test/dev；Redis 使用本次新 marker/隔离队列，不把原有全库数据 FLUSH 掉。

<a id="resources-ops-reading-05-rollback-and-restore-反例"></a>

#### 反例

只比较 user/document count，即使正文错了、版本变了、引用指向错任务也可能通过。只恢复业务库不恢复 checkpoint，不能证明 AI 状态可读。把旧任务 ID 粘进恢复站点得到一个终态结果，不证明“产品任意运行中任务可无损继续”。本章只验证合成全栈状态和 checkpoint 可读，不承诺任意任务自动恢复、零 RPO、生产灾备或真实供应商会话续跑。

<a id="resources-ops-reading-05-rollback-and-restore-阅读入口与小实验"></a>

#### 阅读入口与小实验

读 [O5 练习](05-testing-delivery-operations.md#labs-ops-05-rollback-and-restore-task)、[恢复合同](../environments/ops/restore-contract.mjs)、[checkpoint 校验](../environments/ops/restore-checkpoints.py) 与受保护控制器。先做纯兼容/摘要练习：旧版不支持当前 schema、正文摘要不一致、pending-write count 不一致，都必须红；这只是练习，不能当实际恢复证据。

再由控制器建立本批合成用户/资料/任务/审批，暂停自己的写入，生成一致性备份及白名单说明；另库恢复并读 checkpoint，记录耗时和 RPO 假设。恢复期间访问真实账号/非本批对象或需要超级用户广泛改动时停止；不用手工整库清理解决失败。

<a id="resources-ops-reading-05-rollback-and-restore-验收"></a>

#### 验收

坏 N 可退回已验证兼容 N−1，时间线和实际 smoke 有证据；另库恢复正文/版本/任务/审批/引用和 checkpoint 一致，恢复工具退出码真实。清理仅明确新建的恢复库、进程与目录；失败归档保留私有，不自动删除旧备份。练习完写出下次演练入口和已知限制。[PG18 pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html)、[pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html)。


## 练习与验收

- [O0 环境、所有权与隔离](#labs-ops-00-environment-and-isolation-task)
- [O1 六条真实浏览器旅程](#labs-ops-01-browser-journeys-task)
- [O2 原生产物和代理合同](#labs-ops-02-release-and-proxy-task)
- [O3 不会掩盖失败的门禁](#labs-ops-03-quality-gates-task)
- [O4 统计、有界负载与排障](#labs-ops-04-observe-and-load-task)
- [O5 兼容回滚与另库恢复](#labs-ops-05-rollback-and-restore-task)
- [05 六个实施任务](#labs-ops-readme)

<a id="labs-ops-00-environment-and-isolation-task"></a>

<a id="labs-ops-00-environment-and-isolation-task-o0-环境所有权与隔离"></a>

### O0 环境、所有权与隔离

预计4–6h。读讲义1/2和本章环境、浏览器平台检查说明。本阶段不写部署平台，也不自动升级 WSL/装全局 browser。

1. 运行只读 browser preflight，记录当前 Node 与固定版、OS、Playwright 和可用 Edge。Ubuntu20.04 应明确失败，不能降旧 Playwright 或加 `--no-sandbox`。
2. 解释 Windows独立Node/现有Edge→127.0.0.1:4173→WSL Caddy/Node→Python/PG/Redis。核验 Windows11 和本机 loopback，不能靠改 Origin 假同源。
3. 从受保护控制器读本批 mode/target/runId/releaseId 与 marker 规则；说明未知端口/PID拒绝接管、test-only scope、异常启动精确清退。
4. 画出一个“context独立，但数据库没隔离”的反例，以及全栈 ready 不能只检查 HTTP200 的原因。

可运行的只读入口：`node environments/ops/browser-preflight.mjs`。它只读公共平台/工具元数据，不探测 PG、DSN、Cookie 或个人文件。Windows诊断脚本只查 OS、固定程序文件和传入仓库私有 Node，未授权不执行跨系统命令。

验收提交环境表，已验证/未验证分开。错误Node、未知PID、冲突端口和错误target有非零失败证据；dev状态不变、无secret输出。平台未就绪，O1保持未验收，但可以继续纯练习。固定工具详情见 [tools.lock](../environments/ops/tools.lock.json)。


<a id="labs-ops-01-browser-journeys-task"></a>

<a id="labs-ops-01-browser-journeys-task-o1-六条真实浏览器旅程"></a>

### O1 六条真实浏览器旅程

预计8–10h。先完成 `starter.mjs` 的 `canPublishResult`：仅当前任务成功且结果 id/revision/generation 匹配才允许展示；运行中、取消、旧结果都拒绝。参考纯练习不是 browser 验收。

在 [learner/journeys.ts](../projects/researchdesk/e2e/learner/journeys.ts) 实现六个真 TODO：登录/退出、两资料/笔记/版本冲突、Alice/Bob 权限、数据与 AI 异步任务/引用、退订与取消 ACK、拒绝/批准/幂等归档。role/label 定位，等待状态或真实网络，不 stub UI API，不读数据库。

公开 fixture 字段是 schemaVersion,target,mode,runId,releaseId,baseURL,accounts,documents；账户仅合成 Alice/Bob，资料每项 id/title/content/version。两用户独立 context，session 收据仅私有，服务由 WSL 控制器启停。AI 全部 fake；刷新后粘贴任务 ID 查询，不能额外提交。

验收：受支持真实浏览器、产物/Caddy入口、六旅程连续三轮 worker1/retries0；故意把202当结果完成的负例单独真实失败，随后正常套件恢复绿色。失败 trace/截图/report 不上传；报告写明确 Windows/Edge/Node/Playwright 版本。学员 product 模块尚未实现时会先因 product TODO 失败，不能自动使用 reference。


<a id="labs-ops-02-release-and-proxy-task"></a>

<a id="labs-ops-02-release-and-proxy-task-o2-原生产物和代理合同"></a>

### O2 原生产物和代理合同

预计12–16h。纯练习 `validateManifest` 只验证教学 manifest 的结构/路径/runtime 白名单；实际工具还要读取文件验证 hash、根/marker 和 materialization，不能把练习当安全打包器。

starter 需拒绝错mode/target、缺关键入口、hash格式错、路径穿越、绝对/反斜杠路径、重复路径、env/node_modules/temp。接受的路径限定 frontend/dist、backend/dist/src、Python源、四份编号迁移。对照 solution 后给反例增加至少两条测试。

实际任务：理解 artifact root 与 state root，使用控制器构建明确 learner/reference bundle，核对完整迁移和依赖锁；读 Caddyfile，仅静态dist及保留/api前缀的Node公开路由。验证/.env、内部AI和未知API不被静态fallback泄漏，SSE增量超过5秒。

验收：缺文件/hash错/runtime错阻断；核心文件摘要可追溯；从bundle跑、不依赖源码cwd；不同组件同版；不自动迁移、不含私有文件、不修改dev。公开TLS/新Origin/零停机不是本题要求。


<a id="labs-ops-03-quality-gates-task"></a>

<a id="labs-ops-03-quality-gates-task-o3-不会掩盖失败的门禁"></a>

### O3 不会掩盖失败的门禁

预计12–16h。实现 `decideGate`：fast必要项type/unit/build，full及release再需pg/redis/browser/restore；每项必须唯一、passed且releaseId/sourceTreeHash/artifactHash同候选。返回 ready/missing/failed，未知层/重复检查/非法状态拒绝。此函数是小练习，不替代真实命令聚合器。

构造type失败、browser skipped、restore缺失、另一版本报告，四种都不能放行。默认starter失败；不能调用solution兜底，也不能把not-run写成passed。

实际任务：读各层真正执行列表/退出码、串行PG锁和安全wrapper；临时教学副本制造类型/合同失败，检查release指针不变，修复后同版重跑。CI模板只读contents、完整actionSHA、checkout不持久凭据，无Docker services、无模型secret、无trace上传。远程未运行记待验证。

验收：必要任务不存在/skip/超时一律红，报告与产物绑定，reference显式选择。不能使用--if-present、||true、危险整库reset或旧报告替新产物。O5未完成前full/release不能绿。


<a id="labs-ops-04-observe-and-load-task"></a>

<a id="labs-ops-04-observe-and-load-task-o4-统计有界负载与排障"></a>

### O4 统计、有界负载与排障

预计12–16h。实现 `summarize`：最多200个样本，合法状态成功/失败/超时/取消，每个durationMs有限非负；报告总数、四状态数、failed+timeout占总数的错误率、成功的nearest-rank p50/p95。无成功返回null而非0。

先手算小样本，加入超时，确认分母保留。样本全失败、duration为NaN/负数/无限、超过上限都要处理。统计空输入返回零计数/errorRate0/分位数null，不宣称完整测试通过。

实际任务：读观测/负载器的本机test地址白名单和hard-stop；运行并发1/2两档，HTTP202、queued、完整结束分开测。仅合成账号/fake，HTTP≤200、AI≤16、总≤5分钟，错误>20%或ready失效提前停。

验收报告算法、样本、失败、资源/客户端压力/轮询误差和环境版本。选择单一可证伪瓶颈假设、一次改变一个变量，同fixture/负载复测并回归权限取消预算。无稳定收益如实写，不删除慢样本/失败来改善p95，不推断生产SLA。


<a id="labs-ops-05-rollback-and-restore-task"></a>

<a id="labs-ops-05-rollback-and-restore-task-o5-兼容回滚与另库恢复"></a>

### O5 兼容回滚与另库恢复

预计12–16h。纯练习 `canRollback(active,candidate)` 核mode/target/runtime锁并确认候选显式支持当前schemaDigest；`restorationMatches(expected,actual)` 比较正文摘要和明确的user/document/task/source/checkpoint/pendingWrite计数，未知字段/坏hash/负数拒绝。它不访问数据库，不能代表真实恢复验收。

实际演练先有已full通过的兼容N−1，再部署本批坏N，由控制器记录发现/停止/回滚/ready/烟测时间线。失败则明确停机，不自动down迁移或杀未知PID。

建立合成全栈数据、冻结自有写入、私有备份；另建受保护恢复库和运行根。核正文/版本/任务/审批/历史引用以及Postgres saver实际读取checkpoint/metadata/pending writes。不能覆盖dev/test，不能用count一致冒充内容一致。

验收：真实坏版回滚成功且pointer一致；另库恢复摘要与checkpoint可读、权限正确、工具非零错误真实阻断。说明RPO假设/恢复耗时/产品不会自动续跑任意任务；失败归档私有保留，精确列明清理自己的库/PID/目录，禁止FLUSH/整库reset。


<a id="labs-ops-readme"></a>

<a id="labs-ops-readme-05-六个实施任务"></a>

### 05 六个实施任务

按 O0→O1→O2→O3→O4→O5 完成，预计 60–80 小时。先读 [五篇讲义](05-testing-delivery-operations.md#resources-ops-readme)。制作方提供的受保护控制器不能替代学员判断，reference 通过也不代表 learner 完成。

| 阶段 | 任务 | 学时 |
| --- | --- | --- |
| O0 | [环境与隔离](05-testing-delivery-operations.md#labs-ops-00-environment-and-isolation-task) | 4–6h |
| O1 | [真实浏览器旅程](05-testing-delivery-operations.md#labs-ops-01-browser-journeys-task) | 8–10h |
| O2 | [产物与代理](05-testing-delivery-operations.md#labs-ops-02-release-and-proxy-task) | 12–16h |
| O3 | [门禁](05-testing-delivery-operations.md#labs-ops-03-quality-gates-task) | 12–16h |
| O4 | [观察与负载](05-testing-delivery-operations.md#labs-ops-04-observe-and-load-task) | 12–16h |
| O5 | [回滚与恢复](05-testing-delivery-operations.md#labs-ops-05-rollback-and-restore-task) | 12–16h |

O1–O5 各有纯函数 starter/solution。默认 starter 真 TODO，应失败；显式 `--reference` 才载入 solution。练习不读 env、网络、PG 或真实文件，不替代安全控制器或端到端验收。

```sh
node labs/ops/check.mjs
node labs/ops/check.mjs --reference
node labs/ops/check.mjs --reference --stage=04
```

实际 browser TODO 在 `projects/researchdesk/e2e/learner/journeys.ts`。参考浏览器只能由具备本批公开 descriptor 的控制器调用；不要复用用户账户、真实数据库配置、日常 Edge profile 或未知服务。所需浏览器平台见 [只读 preflight](../environments/ops/browser-preflight.mjs)。


## 项目实现与联调

- [ResearchDesk 05：真实浏览器学习项目](#projects-researchdesk-e2e-readme)

<a id="projects-researchdesk-e2e-readme"></a>

<a id="projects-researchdesk-e2e-readme-researchdesk-05真实浏览器学习项目"></a>

### ResearchDesk 05：真实浏览器学习项目

独立锁定 Playwright1.63.0/Node24.21.0/npm11.19.0。worker1、retries0、默认learner真TODO；没有webServer、不启动/停止/重置服务、不stub UI API，AI仅fake。Linux/Windows node_modules 不共享。

<a id="projects-researchdesk-e2e-readme-本机-windows11现有-edge"></a>

#### 本机 Windows11/现有 Edge

用户已授权仓库私有便携Node。先由WSL控制器建立 `.local/ops/.project`/700，再用固定LinuxNode依次执行：

```sh
node projects/researchdesk/e2e/windows-client.mjs prepare-node
node projects/researchdesk/e2e/windows-client.mjs prepare-client
node projects/researchdesk/e2e/windows-client.mjs spike
```

prepare-node仅下载固定官方ZIP/SHASUMS，核验ZIP和node.exe，解压到 `.local/ops/windows-node`；不MSI、不系统PATH、不全局npm/Edge、不sudo。prepare-client复制白名单源码/lock到 `.local/ops/windows-e2e`，独立npm ci无安装脚本/浏览器下载，缓存/tmp位于同目录。spike只验证真实空白页面，不冒称站点/登录通过。

修改e2e源码后运行 `node projects/researchdesk/e2e/windows-client.mjs refresh-client` 更新白名单并typecheck；依赖锁改变须重新prepare-client。tsconfig使用显式files，避免Windows原生TypeScript7在WSL UNC上实测的glob未发现文件问题。所有Edge/Chromium启动显式chromiumSandbox=true；Playwright launch默认可能禁用sandbox，不能只凭“没有手写--no-sandbox”保证开启。

PowerShell用-NoProfile，不查个人资料；只查公共OS、固定机器Edge位置和仓库文件。WindowsNode读取WSL UNC cwd和读写能力会实测。Windows不能证明POSIX600；WSL控制器必须在读取descriptor之前保障其600，在browser退出后将新建报告/session收据设600、目录700。UNC/企业浏览器策略失败就保持未验收，不更改网络模式或安全sandbox绕过。

控制器创建某一轮的合成fixture、启动bundle/Caddy后，显式传这轮描述文件：

```sh
node projects/researchdesk/e2e/windows-client.mjs run reference .local/ops/runs/RUN_ID/browser-public.json
node projects/researchdesk/e2e/windows-client.mjs run learner .local/ops/runs/RUN_ID/browser-public.json
node projects/researchdesk/e2e/windows-client.mjs run negative .local/ops/runs/RUN_ID/browser-public.json
```

RUN_ID是控制器返回的真实runId，不复制示例字面值；每轮新fixture，不能拿审批归档后的旧descriptor重跑。negative是独立教学红，不能与正常门禁混为成功。learner需对应learner产物/页面，所有TODO会真实失败，没有reference兜底。

也可在原生Windows使用 `windows-client.ps1 -RepoRoot <WSL UNC仓库> -Action prepare|spike|run -Mode reference -Descriptor <本批UNC描述文件>`。运行器只读取严格公开字段，不读PG DSN/HMAC；账号均合成。PowerShell只改变当前进程的cache/temp等环境，未修改系统配置。

<a id="projects-researchdesk-e2e-readme-受支持-linux未来-ci"></a>

#### 受支持 Linux/未来 CI

ubuntu24.04临时runner可按官方文档安装匹配Chromium和系统依赖；本机Ubuntu20.04禁止。已受支持并完成显式browser准备的机器，在此目录执行 `npm ci --ignore-scripts` 后 `node run.mjs reference|learner|negative`，并设置OPS_BROWSER_PUBLIC为本轮描述文件。不要执行install msedge、不要加--no-sandbox。远程CI未执行须记录not-run。

<a id="projects-researchdesk-e2e-readme-结果隐私和练习"></a>

#### 结果、隐私和练习

失败trace/截图/HTML及JSON report位于 `.local/ops/browser/<mode>/<runId>`，各轮不互相覆盖，video关闭；含DOM/请求/合成密码，绝不提交/自动上传。临时context不会使用日常profile；Set-Cookie的去签名SID合并到 `.local/ops/runs/<runId>/browser-sessions.json`，仅{runId,sessionIds}供WSL精确清理，不是登录auth state，不公开。

`npm run typecheck`、`npm run test:fixtures`不证明browser通过。参考六旅程三轮零retry＋独立负例红才满足制作方O1；学员仍需填写learner代码和纯练习。[O1任务](05-testing-delivery-operations.md#labs-ops-01-browser-journeys-task)、[讲义](05-testing-delivery-operations.md#resources-ops-reading-01-browser-testing)、[固定来源](sources.md#environments-ops-sources)。

<a id="projects-researchdesk-e2e-readme-受保护的四轮聚合"></a>

#### 受保护的四轮聚合

仓库根 `node scripts/ops-e2e.mjs --help` 只输出用法，不读取私有配置。正式聚合需当前源码与已验证产物一致：

```sh
node scripts/ops-e2e.mjs --reference --three-rounds --release-id=REAL_RELEASE_ID --client=windows
```

受保护helper建立三轮新fixture和第四轮独立负例，每轮finally精确清理；本机默认停止自己的native服务，CI可显式--keep-services让上层统一清退。它不安装Linuxbrowser、不接管未知PID、不复用旧账户。重复run目录或已存在聚合报告拒绝覆盖，不把自动rerun当retry0。

聚合 `.local/ops/reports/e2e-<releaseId>.json` 绑定release/core/sourceTree/manifest/config/依赖lock/完整e2e源码hash，记录三份round receipt及真实负例receipt。读取各轮JSON必须恰好六项一次passed、zero skip/flake/retry；负例必须创建受理后命中指定错误断言并保留trace，平台/启动失败不算教学成功。任何清退失败都阻止通过。

每轮记录实际browser版本与可执行文件SHA：Linux通过owned browser CDP PID→/proc/PID/exe验证revision1243的真正headless-shell，不能用chromium.executablePath()误记fullChrome；Windows通过同PID的只读Get-Process确认固定机器Edge文件，未读取其他进程/用户profile。SHA只覆盖实际exe，不承诺整个浏览器安装目录/DLL/企业策略的完整性。

`validateAggregate` 会重新核JSON和所有绑定，不能把另一release的绿色报告直接复制来放行。远程CI没执行依然是not-run；本机Edge不能冒充CI Chromium。查看某轮HTML时在此目录显式传 `.local/ops/browser/<mode>/<runId>/report` 的实际绝对路径给 `npm run report -- <path>`，仅loopback、不自动上传；正常runner不会自动打开报告。
