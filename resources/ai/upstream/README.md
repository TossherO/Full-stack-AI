# 固定中文阅读原件

来源：Datawhale All-in-RAG；完整commit `cec956e80ae28d6c0ca84c9d39dddcf61ad633fd`，上游提交时间2026-09-30，本地获取2026-10-03。下载总量约82KB，没有下载模型、语料大文件、Docker配置或整仓库。

只选三篇：

1. [文本分块](all-in-rag/05_text_chunking.md)：对比不同分块策略，不要求安装示例的所有框架。
2. [格式化生成](all-in-rag/16_formatted_generation.md)：理解结构约束，再做本项目严格结果校验。
3. [系统评估](all-in-rag/18_system_evaluation.md)：选择召回、定位、拒答指标，不额外安装Ragas或LLM judge。

[上游README及许可声明](all-in-rag/README.upstream.md) 和 [完整CC BY-NC-SA4.0许可](all-in-rag/LICENSE-CC-BY-NC-SA-4.0.txt) 一起保留。许可含署名、非商业、相同方式共享要求；未来商业产品不要默认携带本目录，需单独评估授权。

三篇、上游README、许可均为原始下载字节，**未改编、未翻译、未执行代码**。上游README中的全仓相对链接、文章中的图片可能无法本地显示，这是只下载限定阅读而非完整镜像的预期；线上阅读入口在 [manifest](manifest.json)。独立中文机制解释见 [AI 工程手册](../../../docs/04-ai-engineering.md#中文机制讲义)。本页是仓库自编的来源导航，不是上游原件。

```bash
node resources/ai/upstream/verify.mjs
```

检查固定commit格式、路径和每个文件的SHA-256，失败返回非零；哈希只证明与本次记录一致，不替代对上游来源/许可的判断。
