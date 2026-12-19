# OpenAI 接入与付费边界

[项目入口](../../README.md) · [实测记录](../../VERIFICATION.md)

这里固定使用 [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) 和 [OpenAI Responses API](https://developers.openai.com/api/docs/quickstart)。普通学习、人工调查和所有自动化检查均可离线进行。项目保留了 Ollama 路线，本地向量检索仍由 RD_EMBED 单独配置。

## 在 Linux 上启动

```bash
nvm use
npm run dev:openai
```

如果已经运行离线服务，先在该终端按 Ctrl+C。新服务只监听本机，打开 [127.0.0.1:4178](http://127.0.0.1:4178)。开启选项不会在启动时发起新推理。若专门启用了独立 worker，两个终端都需要 RD_OPENAI=1、相同存储设置和代理配置。已确认并排队的任务会由 worker 处理。

- 密钥文件为 `~/.config/full-stack-ai/openai.key`，位于项目和 Git 工作树之外。父目录权限 700，文件权限 600，文件内容仅为密钥。由运行服务的 Linux 用户持有。不要把它复制到 .env、前端变量、课程答案或日志里。
- [服务端适配器](../../packages/engine/openai.ts) 按 RD_OPENAI_PROXY、HTTPS_PROXY、https_proxy 的优先顺序取一个 HTTP 或 HTTPS 代理。不接受 URL 中的用户名与密码。缺少代理、无法建立连接或 TLS 验证失败时停止，禁止自动直连或改模型。
- 研究工作台右上角选择“生成方式”中的 OpenAI，再按“开始研究”。每次发送会先列出所选资料和版本。只使用已获授权的数据。选择“全文输入”会发送全部非空片段。词法、向量与融合最多发送五个片段。若没有候选，不会发起生成请求。

检查代理环境是否存在和密钥权限时可以用下列命令。无需打印密钥或环境变量值。

```bash
stat -c '%a %n' ~/.config/full-stack-ai ~/.config/full-stack-ai/openai.key
node -e 'console.log(Boolean(process.env.RD_OPENAI_PROXY || process.env.HTTPS_PROXY || process.env.https_proxy))'
```

首次配置时，可以在 Linux 的 Bash 中运行下列命令。输入的密钥不在屏幕上回显，不写入 Git 目录。已有密钥文件时不会覆盖。

```bash
(
  set -eu
  umask 077
  config="$HOME/.config/full-stack-ai"
  mkdir -p "$config"
  chmod 700 "$config"
  set -C
  read -rs -p 'OpenAI API key: ' token
  printf '\n'
  test -n "$token"
  printf '%s\n' "$token" > "$config/openai.key"
)
```

若当前终端未配置代理，可用 `read -r -p 'HTTP 代理地址 ' RD_OPENAI_PROXY` 输入已有的代理地址，再运行 `export RD_OPENAI_PROXY`。设置后重新启动工作台。

## 什么会发送

| 操作 | 数据范围 | 调用限制 |
| --- | --- | --- |
| 工作台提问 | 问题、证据编号、标题、选中片段及任务说明 | 一次，输出上限 1200 tokens，用户消息序列化后限制 16000 个 UTF-16 码元 |
| 课程测试 | 进程内模拟响应与合成材料 | 真实请求为零 |

上表给出单次输出限制。输入也可能产生费用。请求设置 `store: false`，请结合 [OpenAI 数据控制说明](https://developers.openai.com/api/docs/guides/your-data) 理解留存范围。该设置不能保证零数据留存。应用仍将自己的研究结果与历史保存在练习库。本机练习账号可自由切换，请不要开放公网或给不可信用户使用。

## 按需进行真实实验

以下命令需要明确的 `--confirm`，每次运行都可能计费。它只使用三份合成政策材料。

```bash
npm run eval:openai -- --confirm
```

合成问答会分别检查 14 天、7 天和完整生效日期。每项事实必须在同一条结论中引用对应资料的相关片段。即使三项检查全部通过，适用范围和语义仍需要人核对。若出现代理失败、超时、模型拒绝或结果不完整，脚本以非零状态停止，不自动重试。没有收到响应时实际用量可能未知。先检查服务与用量记录，再决定是否重新发起。

参考 [官方快速入门](https://developers.openai.com/api/docs/quickstart)、[图像输入](https://developers.openai.com/api/docs/guides/images-vision)、[函数调用](https://developers.openai.com/api/docs/guides/function-calling) 和 [结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs)。升级模型或请求格式时先用模拟测试检查协议，再单独验证已获授权的材料。
