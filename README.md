# Full-stack-AI · 用 32 周做一个能查原文的问答助手

“试用期从多少天改成了多少天？什么时候生效？”

客服收到这个问题，手边有三份文件。旧方案写着 14 天，修订版改成了 7 天，具体日期却在另一份通知里。如果没拿到通知，助手应该把查到的天数告诉你，也应该说明还缺什么。

这门课从这个小问题开始。你会先用一遍 **ResearchDesk**，点开引用看原文。接下来，你会给它加功能、查出答错的原因，最后独立做一个能比较两版政策的工具。一路上会用到 TypeScript、React、HTTP、SQL、检索和大模型接口。

[第一课](course/units/01.md) · [按主题选课](course/README.md) · [跟着一次提问读代码](course/reference/architecture.md) · [测试方法和结果](VERIFICATION.md)

![工作台的回答列出了两份试用方案和切换通知，右侧高亮显示所选引用的原文](course/assets/researchdesk.png)

## 第一次运行

你需要一个终端、浏览器和 [Node.js](https://nodejs.org/) 24。项目用[版本文件](.nvmrc)指定了 24.21.0。默认模式用 SQLite 保存数据，按规则从原文中摘句子。学第一课不用下载模型、配置密钥或安装数据库服务。

还没有下载项目时，先运行这两行。已经有新版目录就直接进入它。**如果你有旧版练习要保留**，请先看文末的[旧版迁移方法](#保留旧版练习)。

```bash
git clone https://github.com/TossherO/Full-stack-AI.git
cd Full-stack-AI
```

使用 nvm 的读者在项目目录运行 `nvm install`。如果已安装对应版本，运行 `node -v` 确认即可。接着安装依赖并启动工作台，第一次安装通常需要联网。

```bash
npm ci
npm run dev
```

打开 [http://127.0.0.1:4178](http://127.0.0.1:4178)。请照用 `127.0.0.1`。保留这个终端，练习命令在同一目录的另一个终端里运行。

## 先试十分钟

1. **查日期。** 第一次打开时有一份做好的示例。点回答里的三个编号，核对 14 天、7 天和 2026 年 3 月 1 日。通知里还有一句话，说的是此前已经开通试用的客户。你能找到吗？
2. **拿走通知。** 点“3 份资料”，取消勾选“运营中心 · 切换通知”，点“完成”，再点“开始研究”。这次仍应看到两个天数，生效日期却没法确认。做完把通知选回来。
3. **查一条配错的引用。** 打开“学习路径”的第 1 周，在讲义里点“核对结论”，再点“切换出处”。两段文字都能在原文里找到，为什么只有一段可以证明旧版是 14 天？

现在到另一个终端里运行第一次自测。

```bash
npm run learn -- 01
```

**第一次看到 0 / 6 很正常。** [work/01.ts](work/01.ts) 里留了一段等你补完的函数。按[第一课](course/units/01.md)写好 `covers`，保存后重跑同一条命令。终端会显示第一道失败题的输入和预期结果。如果分不清是代码写错还是环境没装好，用 `npm run learn -- 01 --solution` 跑一遍参考答案，应该看到 6 / 6。

## 学完一课，改动会出现在哪里？

| 你想做的事 | 在哪里动手 | 如何看结果 |
| --- | --- | --- |
| 练习一个函数 | [work/](work/) 中的本周文件 | 运行 `npm run learn -- 01`，把 01 换成本周编号 |
| 给工作台加功能 | 按讲义修改 [apps/](apps/) 或 [packages/](packages/) | 在服务终端按 Ctrl+C，再运行 `npm run dev`，刷新页面 |
| 检查改动有没有影响其他功能 | 在 [tests/](tests/) 里写测试 | `npm test` 会运行应用测试和讲义示例 |
| 让自己的检索代码参加评测 | 完成第 1 周和第 14 周的练习 | 运行 `npm run eval -- --learner`，按[第 15 周](course/units/15.md)读报告 |

工作台有自己的实现。只改 `work/` 不会改变网页。`npm run dev` 每次启动前会重新构建页面和讲义。如果代码没变，下次直接用 `npm start` 即可。

[课表](course/README.md)按八个问题组织了 32 周讲义、随堂题和练习。每周可先预留 6–8 小时，学几周后按实际情况调整。第 33–64 周目前有[两项实验和后续选题](labs/advanced/README.md)。

## 想换成真实模型，或单独运行后台进程

| 想试什么 | 从哪里开始 |
| --- | --- |
| 让本机模型读一遍资料 | 按[第 3 周](course/units/03.md)为已有的 Ollama 模型设置 `RD_MODEL`。本机向量检索另见[第 17 周](course/units/17.md) |
| 使用 OpenAI | 先读[密钥、代理和发送范围](course/reference/openai.md)。Linux 上配置好后运行 `npm run dev:openai`，在页面上选择 `gpt-6.1-terra`，确认后发送。真实调用可能收费 |
| 观察任务排队 | 在已构建的项目中运行 `RD_EXTERNAL_WORKER=1 npm start`，提交问题。另开终端进入同一目录，使用相同的数据库和模型配置运行 `npm run worker` |
| 练习 PostgreSQL | 先按[隔离测试说明](VERIFICATION.md)做恢复实验。若要切换工作台，`RD_DATABASE_URL` 应指向专用练习库，它会优先于 SQLite，启动时会建表并写入演示数据 |

## 本机数据和常见问题

Alice 和 Bob 是可以自由切换的演示账号，没有密码。请只在本机用虚构资料练习。默认情况下，原文、问题、答案和笔记以明文保存在 `.local/researchdesk.sqlite`。重启服务后默认使用 Alice，旧笔记仍在。学习进度单独保存在当前浏览器里。

- **想从头再做一遍。** 在默认 SQLite 模式下，用 `RD_FILE=.local/practice-02.sqlite npm start` 指向一个从没用过的文件，旧库会保留。
- **端口已被占用。** 构建过页面后，用 `RD_PORT=4180 npm start`，打开终端打印的新地址。端口变了，浏览器里的学习进度也会分开。
- **网页没有更新，或请求报错。** 从[排查表](course/reference/architecture.md#遇到问题时先看这里)开始。想检查整个项目，可运行 `npm run check`，具体范围见[测试说明](VERIFICATION.md)。

## 保留旧版练习

原课程保存在 [legacy/v1](https://github.com/TossherO/Full-stack-AI/tree/legacy/v1) 分支，旧提交为 `3afa939`。若已经克隆旧版，可以在旧目录里运行下面的命令。Git 会另外创建一个学习目录，旧目录里的练习和数据库都留在原处。

```bash
git fetch origin
git worktree add -b study-v2 ../Full-stack-AI-study origin/main
cd ../Full-stack-AI-study
```

接着按本文开头安装依赖。新版不需要旧版环境脚本。两款独立游戏各自维护，课程仓库里只放 ResearchDesk 和教学材料。

项目代码和原创课程采用 [MIT 许可](LICENSE)。外部资料按各自许可使用。
