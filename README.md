# Full-stack-AI · ResearchDesk 2.0

在 **ResearchDesk** 学习证据问答。第一天就能问出一个需要三份材料才能回答的问题，点开出处核对原句，再亲手制造一次证据缺失。接下来沿着同一个问题学习浏览器、TypeScript、React、HTTP、数据库、检索、模型调用和任务恢复。

[第一周](course/units/01.md)　·　[32 周课表](course/README.md)　·　[从点击到保存](course/reference/architecture.md)　·　[测试记录](VERIFICATION.md)　·　[进阶实验](labs/advanced/README.md)

![从研究结论跳转到对应版本的原文](course/assets/researchdesk.png)

## 从旧版迁移

`main` 提供 32 周核心课程与研究工作台。原版完整保存在 [legacy/v1](https://github.com/TossherO/Full-stack-AI/tree/legacy/v1) 分支，起点为 `3afa939`。原有提交仍可追溯。旧版课程、环境脚本和本机数据库与新版分开使用。两个独立游戏不在这份课程仓库中。

如果已经克隆过旧版，先保留工作区和本地练习记录，在旧仓库里运行以下命令，另开一个目录学习新版。新目录有独立的 `.local`，无需移动旧数据库。

```bash
git fetch origin
git worktree add -b study-v2 ../Full-stack-AI-study origin/main
cd ../Full-stack-AI-study
```

## 启动工作台

首次从 GitHub 获取时运行以下两行。已在新版目录内可以直接跳过。

```bash
git clone https://github.com/TossherO/Full-stack-AI.git
cd Full-stack-AI
```

从项目根目录运行。使用 [Node.js](https://nodejs.org/) 24.21.0 和 npm，版本锁在 [.nvmrc](.nvmrc)。如果使用 nvm，首次可运行 `nvm install`。已有对应 Node 环境可跳过第一条。首次安装需要 npm 仓库或完整缓存。

```bash
nvm use
npm ci
npm run dev
```

打开 [http://127.0.0.1:4178](http://127.0.0.1:4178)。请保留地址里的 127.0.0.1。默认在本机使用 SQLite 和规则摘录，无需账号注册、密钥、Docker、Python、PostgreSQL 或模型下载。已有依赖时直接运行 `npm run dev`。这个命令先构建再启动同源服务，修改前端和讲义后按 Ctrl+C 停止，再运行一次。只重启已构建版本可用 `npm start`。

### 使用指定的 OpenAI 模型

在已配置密钥和代理的 Linux 本机，使用 `npm run dev:openai` 启动。工作台默认仍用离线规则，右上角可切换到 `gpt-6.1-terra`。每次云端请求流程都需确认，模型调用可能产生费用。密钥在仓库外，代理不可用时停止请求。请阅读[发送范围、输出限制及复测方法](course/reference/openai.md)。

### 第一次打开，花十分钟做三件事

1. **核对回答。** 首屏是内置示例。点击三条引用，确认旧版 14 天、新版 7 天、2026 年 3 月 1 日开始生效。展开“检索记录”，看看有几段材料没被用到。
2. **去掉证据。** 点“3 份资料”，取消运营中心的切换通知，再点“开始研究”。两项天数仍有出处，页面应明确说明缺少生效日期。编辑草稿并确认，去“研究笔记”回看。
3. **试一条错引。** 打开“学习路径”的第 1 周。先判断 7 天的那段原文能不能证明旧版政策，再点“核对结论”和“切换出处”。回到终端运行第一次自测。

```bash
npm run learn -- 01
```

**学员练习初始失败是预期行为。** 打开 [work/01.ts](work/01.ts)，按[第一周任务](course/units/01.md)实现 `covers`，重跑直到六个例子通过。可以给自己加一道题，写出引用完全真实、结论却把时间范围说错的例子。

## 如何学习

在「学习路径」中逐项勾选函数自测、产品实践和独立验收。三项都勾选后才计入完成周数，可以随时取消。进度和上次阅读的位置按练习账号保存在当前浏览器的本地存储中。换端口、换浏览器或清理站点数据后不会跟随。随堂题和命令行测试不代替自评。

建议每周 6–8 小时。32 周均有随堂判断、原理讲解、函数练习、产品任务与独立变式。先完成核心练习，再做工作台的产品改造。第 33–64 周有[进阶路线和两个实验起点](labs/advanced/README.md)，尚未逐周展开。时间是计划值，先记录自己前四周的实际耗时。

| 想检查什么 | 在仓库根目录运行 |
| --- | --- |
| 自己本周的函数 | `npm run learn -- 01`，把 01 换成本周编号 |
| 对照本周参考实现 | `npm run learn -- 01 --solution` |
| 应用与接口 | `npm test` |
| 类型、应用测试、全部参考练习、离线评测和前端构建 | `npm run check` |
| 自己写的证据覆盖和排序 | 完成第 1、14 周后运行 `npm run eval -- --learner` |
| Chromium、PostgreSQL 与恢复实验 | 见[复现说明](VERIFICATION.md) |

工作台是一份可运行的起点。每周先改 `work/` 中的练习，再按任务页修改 `apps/` 或 `packages/`，给产品加一个修复前会失败的测试。工作台不会自动导入练习或参考答案。练习用例在 [tests/examples.json](tests/examples.json)，参考答案在 [solutions/](solutions/)。`npm run check` 通过只说明工程和参考材料可运行。个人进展可以用[每周复盘模板](course/reference/journal.md)单独记录。

## 运行模式和数据

- **本地演示。** Alice 和 Bob 均可自由切换，只演示归属校验。这里没有密码认证。请保持本机使用，勿导入敏感资料或开放公网。原文、问题、回答和笔记以明文保存在 `.local/researchdesk.sqlite`。会话在进程内，重启后默认 Alice。要从空白环境重做练习，可用 `RD_FILE=.local/practice-02.sqlite npm start` 指向一个新文件。端口冲突时可用 `RD_PORT=4180 npm start`。
- **离线摘录。** 能复现示例和部分字面匹配问题，也会漏掉同义改写或误选相似词句。引文与快照逐字一致只能说明出处可查，结论还要人读。示例文本和评测题均为合成材料。
- **本机模型。** [第 3 周](course/units/03.md)和[第 17 周](course/units/17.md)说明怎样启用已安装的模型。设置 `RD_MODEL` 可选生成模型，`RD_EMBED` 可选向量模型。界面中还需选择对应模式。适配器请求本机 Ollama 的 [Chat](https://docs.ollama.com/api/chat) 和 [Embed](https://docs.ollama.com/api/embed) 接口。先确认本机服务不会转发到云端，只使用可交给该服务的材料。仓库不自动下载权重。真实效果须单独评测。
- **数据库与独立进程。** 设置 `RD_DATABASE_URL` 会优先使用 PostgreSQL，并在目标库创建表和写入演示数据。只指向专用练习库。若要观察队列，先运行 `RD_EXTERNAL_WORKER=1 npm start`，提交任务后在第二个终端运行 `npm run worker`。两个进程应使用相同工作目录、Node 版本、存储及模型变量。默认单进程即可。


## 发布检查

[自动化检查](.github/workflows/check.yml) 在推送到 `main`、提交拉取请求或手动触发时，安装锁定的依赖并运行 `npm run check`、负例对照和浏览器流程。默认测试只使用合成数据和模拟模型。PostgreSQL、pgvector、真实模型及个人作品另行验收。详情见 [VERIFICATION.md](VERIFICATION.md)。

项目代码和原创课程采用 [MIT 许可](LICENSE)。外部链接所指材料按其各自许可使用。
