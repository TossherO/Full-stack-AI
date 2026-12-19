# 复现与测试记录

[项目入口](README.md)　·　[测试源码](tests/)　·　[评测题](evals/cases.ts)　·　[工作流讲解](course/reference/architecture.md)

2026 年 12 月 19 日至 20 日，本机 Linux，Node 24.21.0，npm 11.19.0。测试数据均为合成材料。2.0 发布检查使用本机隔离环境，未发起付费请求。文末保留开发期的一次真实问答记录，无法据此推断综合模型质量、学习者独立能力或实际学习耗时。

## 离线检查

```bash
nvm use
npm ci
npm run check
```

在单独的临时目录中只复制源码、讲义、练习、测试和配置，未复制本地数据库、Git 历史、构建产物或 node_modules。利用本机缓存执行 `npm ci --offline --no-audit --no-fund`，按锁文件安装依赖，随后重新构建并执行测试。没有缓存的机器需要联网安装。HTTP 测试需要允许绑定本机回环地址。

| 验证项 | 结果 | 覆盖范围 |
| --- | --- | --- |
| TypeScript 和 Vite | 通过 | 前后端、课程模块、测试与脚本的类型检查，静态构建 |
| `npm test` | 23/23 | 课程完整性、文档链接、引用、模型接口模拟、HTTP、SSE、SQLite、跨进程接管、只读工具、OpenAI 协议 |
| `npm run learn -- all --solution` | 121/121 | 使用独立参考函数检查 32 周的公开样例，含输入不可原地修改 |
| `npm run eval` | 12/12 题 | 10 道可答题的所有必需证据均被引用，2 道不可答题均拒答 |
| `npm run test:e2e` | 通过 | Chromium 实际操作和不同宽度的页面检查 |
| `npm run test:pg` | 通过 | 临时 PostgreSQL 集群、两连接争用、精确向量检索、索引计划和异库恢复 |

最后两组测试单独运行。普通 `check` 不需要浏览器、PostgreSQL、Python 或模型。各周学员文件已保留待实现状态。在临时副本中验证了第 1 周原始练习得到 0/6，替换为正确实现后为 6/6。再接入第 14 周的实现，学员评测和参考输出的证据相同。单独清空学员排序结果后，学员评测以退出码 1 失败。

## 怎样读离线评测

[逐题报告代码](evals/run.ts) 会输出题号、问题、首项、所需证据数、取回数和回答实际引用数。12 项必需证据分布在 10 个可答问题中。只看首段时覆盖 10/12，取前五段覆盖 12/12，最后回答引用 12/12。第 10 题需要三份材料，单一片段无法满足要求。另有 2 道无标注证据的题，单独统计拒答。评测独立核对学员的覆盖函数与参考判断，覆盖判断恒真时会报告分歧并以失败退出。报告包含标注坐标，旧格式报告需重新生成。

要验证评分器真的能报错，可让排序器始终返回空列表。下面用 Node 直接输出 JSON，避免 npm 的日志混入结果。第一条评测命令预期退出 1，请在普通终端逐条执行。对比脚本只用 Python 3.10+ 标准库，本次使用 3.13.11。

```bash
mkdir -p .local
node evals/run.ts --negative > .local/empty.json
node evals/run.ts > .local/reference.json
python3 evals/compare.py .local/empty.json .local/reference.json
```

从空检索器换到参考实现后，01–10 题由错转对，11、12 仍然拒答。数据规模较小，全部题目已公开，题型也参与过规则编写。分数衡量引用区间覆盖，无法判定一句话是否真正受证据支持。新材料及未参与开发的留出题需要另行标注。

## 发布与依赖

`npm audit` 首次报告 5 个受影响的包。锁文件已更新至 Vite 8.4.4、Undici 8.14.1、Zod 4.6.7、body-parser 2.4.0 和 qs 6.17.2。本次复查报告 0 项，结果受检查时的公告库影响。

[GitHub Actions](.github/workflows/check.yml) 覆盖核心检查、负例对照与 Chromium。上表为本机结果，远端结果以对应提交的 Actions 记录为准。需要查阅旧版时，见 [legacy/v1](https://github.com/TossherO/Full-stack-AI/tree/legacy/v1)。

## 浏览器验证

若尚未安装 Playwright 所需的浏览器，可运行 `npx playwright install chromium`。已有 Chromium 时可将 `RD_CHROMIUM` 指向可执行文件。本次使用本机 Chromium 140.0.7339.186 和项目锁定的 Playwright。测试启动内存 SQLite 和临时 HTTP 服务，无需先执行 `npm start`。

```bash
RD_SCREENSHOTS=1 npm run test:e2e
```

[浏览器测试](tests/browser.ts) 覆盖点击引文、取消保存、人工改写后确认、回读、移除证据、刷新、取消任务、导入和修订资料、历史高亮、阻止过期编辑、账号隔离和第一课的错引实验。另测了随堂题反馈、进度回读及隔离、双标签页换号、研究工作台付费确认。浏览器使用进程内模拟响应，真实 API 验证单独运行。检查工作台宽度 320、375、768、1024、1440 像素及 32 个任务页在 320 像素下的横向溢出。截图写入 `.local/screens/`。本次未覆盖其他浏览器或实体手机。

## PostgreSQL 与恢复

使用非 root 账号及完整 PostgreSQL 18 安装。将变量设为含有 initdb、pg_ctl、pg_dump、createdb 和 pg_restore 的 bin 目录。未安装 pgvector 时可省略第二行的开关，向量实验会明确跳过。

```bash
read -r -p 'PostgreSQL bin 绝对路径 ' RD_PG_BIN
RD_PG_BIN="$RD_PG_BIN" RD_TEST_VECTOR=1 npm run test:pg
```

[隔离脚本](tests/postgres.ts) 在 /tmp 创建私有目录，仅监听该目录中的 Unix 套接字，不连接应用数据库。结束后停止实例并清理临时数据。本次复用本机已有 PostgreSQL 18.6 和 pgvector 0.8.7 程序，未使用旧版数据目录。验证了以下情形。

- 同一请求并发提交只创建一个任务。重新领取后，旧令牌无法提交。同一笔记重复确认只写一份，不同内容竞争时只有一方成功。
- 5 万行练习中，分页查询在建索引前出现 Sort，建索引后出现 Index Only Scan，顶层缓冲命中数分别为 832 和 12。仅记录本机观察，测试不要求优化器选择特定计划。
- 三条合成向量中，最近的一条属于其他账号。先按账号过滤，返回当前用户范围内的最相近记录。
- 将自定义格式备份恢复到另一个库，逐行比较资料、研究任务、笔记和反馈四张表，并通过业务代码重新读出笔记。

## 真实模型与未验证项目

### 开发期 OpenAI 实际调用

使用 Linux 本机已有的回环代理与 [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra)。只发送合成素材。当时的检查核对了数字和出处是否出现。新版还要求完整日期和每条结论对应的引用，这个新条件只做了离线回归测试。详见[重放与付费边界](course/reference/openai.md)。

| 实验 | 已收到的结果 | 已报告用量 | 本次耗时 |
| --- | --- | --- | --- |
| 工作台三份政策材料 | 三条结论，三项数字和对应出处检查通过 | 610 tokens | 8470 ms |


### Ollama 可选路径

未执行本地 Ollama 的真实生成或 embedding。自动测试通过注入模拟响应，检查请求范围、输出格式、引用、缺失配置和服务错误。

若已启用仅本地推理的 Ollama，可按[第 3 周](course/units/03.md)选择已安装并支持结构化输出的模型。在确认可使用这组示例后执行以下命令，参数表示从第 1 题开始跑几题，范围为 1–12。每题比较全文和词法两种输入，最多两次生成。

```bash
read -r -p '已安装的本地模型名 ' RD_MODEL
RD_MODEL="$RD_MODEL" npm run eval:live -- 1
```

[实验脚本](evals/live.ts) 只读取合成语料。逐项记录生成是否发生、合计 token、耗时、结论、引用和缺失项。没有候选时会跳过生成。对每条结论手工标为支持、部分支持、无支持或矛盾。明确检查生效时间、适用客户及例外。真实效果验证应保留模型标识和样本数。
