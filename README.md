# AI 全栈学习与实践仓库

围绕 ResearchDesk 研究与知识工作台，系统学习前端、后端、数据库与并发、AI 应用、测试交付和产品工程。本路线面向已有 Python、算法与 Agent 经验的学习者：不重复 Agent 入门，也不要求从头补完一套计算机课程，基础知识随实践按需补充。

六模块本地学习包已具备中文讲义、可运行练习、独立参考、测试与环境工具。学员 TODO 是课程功能，不表示仓库尚未实现；参考验证与自己的独立完成始终分开。

## 从这里开始

1. 首次使用：阅读 [环境与学习方法](docs/00-setup-and-method.md)，核验版本、启动最小练习。
2. 正式学习：从 [前端工程](docs/01-frontend.md) 起按下表推进；各章包含资料、实验、项目步骤、命令与验收。
3. 先看成品：按 [ResearchDesk 参考演示](docs/researchdesk.md#run-ready-reference)体验本地 fake 产品，再回到学员练习。
4. 查阅辅助信息：[提交模板](docs/templates.md)、[中文资料与来源](docs/sources.md)、[参考验证范围](docs/verification.md)。

日常学习只需阅读对应章节，不必先读实现过程或逐份寻找分散 README。

## 学习安排

每周 6–8 小时；64 个有效学习周，共 384–512 小时，另留约 8 个弹性周，整体约 15–18 个月。预算已包含阅读、实现、测试、复盘和主项目集成；工作繁忙时顺延，不叠加必修课程。

| 章节 | 有效周 / 学时 | 学习与实践 |
| --- | --- | --- |
| [00 准备与学习方法](docs/00-setup-and-method.md) | W1–2 / 12–16h | 诊断、版本与环境、最小测试、学习与 AI 协作方式 |
| [01 前端工程](docs/01-frontend.md) | W3–14 / 72–96h | HTML/CSS、JS/TS、React、异步交互、组件测试与性能 |
| [02 后端工程](docs/02-backend.md) | W15–24 / 60–80h | Node/HTTP、Express、API、持久化、会话与权限、联调 |
| [03 数据库、缓存与并发](docs/03-data-and-concurrency.md) | W25–34 / 60–80h | SQL、索引、事务、Redis、队列、幂等与故障恢复 |
| [04 AI 应用系统工程](docs/04-ai-engineering.md) | W35–44 / 60–80h | 检索引用、持久工作流、取消审批、安全、评测与费用边界 |
| [05 测试、交付与运行](docs/05-testing-delivery-operations.md) | W45–54 / 60–80h | 真实 E2E、产物门禁、Caddy、观测、有界负载、回切恢复 |
| [06 综合项目与岗位准备](docs/06-capstone-and-career.md) | W55–64 / 60–80h | 工程深化、源码阅读、重建、十道算法/SQL与模拟面试 |

每周可按约 1.5h 阅读、3h 实践、1h 测试、0.5h 复盘安排；多出的 2h 补薄弱点。已熟悉的内容可以用验收替代部分阅读，但不能跳过权限、故障和独立解释。

## 默认技术栈

前端采用 React + TypeScript + Vite；业务 API/worker 采用 Node.js + TypeScript + Express；数据采用 PostgreSQL、Redis/BullMQ；AI 服务采用 Python + FastAPI/LangGraph；测试使用 Vitest、pytest、Playwright，交付使用原生产物与 Caddy。

Node 由 nvm 管理，按根目录 `.nvmrc` 使用固定 Node 24；Python 使用独立 Conda 环境，不修改 base。数据库和缓存采用原生方案，Docker 不是必需。当前真实浏览器方案为 WSL + 仓库内便携 Windows Node + 既有 Edge；其他平台需先核验兼容性，详见环境章节。

资料以原创中文讲义、官方中文文档和明确注明来源的中文社区内容为主；少量准确行为查英文官方参考。上游摘选保留固定版本、来源、许可证与摘要，不要求部署每个参考开源项目。

## 练习与参考怎么使用

默认启动与作业检查选择 `learner` / `starter`，核心逻辑由你实现；初始 TODO 测试失败属于预期。完成练习后显式选择 `reference` / `solution` 对照，不把默认入口改成答案来获得绿色结果。

ResearchDesk 逐章增量集成双用户资料/笔记、异步任务、授权问答与固定引用、人工审批、任务恢复及发布运行。参考模式是本地 fake 工程样机；真实 provider 适配器尚未实现，不是填 key 就能启用，也没有真实 AI 效果或生产性能证明。

阶段目标是能独立修改、测试并解释关键逻辑，而不是累计阅读页数。按 [模板](docs/templates.md)保存自己的结论；演示、参考通过和 AI 生成代码不能替代个人完成。

## 仓库目录

```text
docs/                     # 七章学习手册、产品手册、模板、来源与验证
labs/                     # 独立实验、starter/solution、检查与合成夹具
projects/researchdesk/     # 前端、Node业务后端、Python AI服务与E2E
resources/                # 固定上游摘选、原创示例、许可与来源数据
environments/             # 环境规格、锁、原生配置与控制器
scripts/                  # 安装、检查、运行、测试、发布与恢复工具
.local/                   # 本机私有安装、配置、运行回执与备份，不公开
temp/                     # 个人文件，不属于学习材料，不公开
```

完整参考结果与未做项见 [验证说明](docs/verification.md)。若希望了解路线和实现取舍，可选读 [简明开发过程记录](docs/development-history.md)；它不属于学习前置。

## 使用边界

只用自造或有权使用的资料，禁止加入公司资产、密钥和私人简历。首次依赖安装需要网络；运行、测试和清退按手册明确目标，不宽泛重置数据库或停止未知进程。

真实模型、独立机器重建、远程 CI、Git/远程仓库初始化、公网发布及云资源采购不默认执行。公开前审查 `temp/`、`.local/`、配置、日志、trace、账号与备份；不要把本地参考交付写成生产经历或录用保证。

## 许可证

除已有单独许可声明的内容外，本仓库原创代码、中文讲义、练习和工具采用 [MIT License](LICENSE)。使用或再分发这些原创内容时，应保留版权与许可声明；软件按原样提供，不提供担保。

第三方快照、摘录、改编材料及安装依赖仍遵循各自许可证；已有 CC0 声明的合成数据继续按 CC0 提供。根目录 MIT 许可证不覆盖或替换这些声明，详细来源、许可和修改范围见 [资料与许可清单](docs/sources.md)。特别是 All-in-RAG 摘选采用 CC BY-NC-SA 4.0，不能视作 MIT 或默认用于商业再分发。
