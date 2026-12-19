# 32 周核心学习路径

[OpenAI 配置与费用](reference/openai.md) · [项目入口](../README.md) · [进阶阶段](../labs/advanced/README.md) · [实测说明](../VERIFICATION.md)

建议每周 6–8 小时。先用 1 小时阅读与复现，再用 3 小时完成练习和产品修改，1 小时验证失败路径，最后 1 小时写独立复盘。有余力时做陌生变式。

前四周带你追踪一次真实请求。第 5–32 周从可复现的错误出发，加入机制推演、反例、练习与独立验收。工作台内的“学习路径”每周提供一道即时反馈题。它只用于自测。每周有三个手动进度项，函数自测、产品实践和独立验收全部勾选后才计为完成。浏览器按练习账号保存进度。建议把完成证据另外写入[每周复盘](reference/journal.md)。


小练习只训练一个局部规则。产品行为需要自己在 apps 或 packages 中修改并加测试，练习函数通过不会自动修改运行中的产品。

| 任务页 | 学员代码 | 自测 |
| --- | --- | --- |
| [W01 · 引用是真的，为什么答案却错了？](units/01.md) | [练习](../work/01.ts) | `npm run learn -- 01` |
| [W02 · 一次点击怎样变成 HTTP 请求](units/02.md) | [练习](../work/02.ts) | `npm run learn -- 02` |
| [W03 · 给模型什么资料，由谁决定](units/03.md) | [练习](../work/03.ts) | `npm run learn -- 03` |
| [W04 · 让一条假引用在写入之前失败](units/04.md) | [练习](../work/04.ts) | `npm run learn -- 04` |
| [W05 · 让资料列表能用键盘操作](units/05.md) | [练习](../work/05.ts) | `npm run learn -- 05` |
| [W06 · 让草稿跟着资料走](units/06.md) | [练习](../work/06.ts) | `npm run learn -- 06` |
| [W07 · 阻止迟到的回答覆盖新问题](units/07.md) | [练习](../work/07.ts) | `npm run learn -- 07` |
| [W08 · 点击引用定位到表情之后](units/08.md) | [练习](../work/08.ts) | `npm run learn -- 08` |
| [W09 · 让请求失败得有用](units/09.md) | [练习](../work/09.ts) | `npm run learn -- 09` |
| [W10 · 数据库里什么才是一条资料](units/10.md) | [练习](../work/10.ts) | `npm run learn -- 10` |
| [W11 · 谁能读到这段原文](units/11.md) | [练习](../work/11.ts) | `npm run learn -- 11` |
| [W12 · 让两个标签页同时保存](units/12.md) | [练习](../work/12.ts) | `npm run learn -- 12` |
| [W13 · 重新导入时保住旧引用](units/13.md) | [练习](../work/13.ts) | `npm run learn -- 13` |
| [W14 · 建立一个可以击败的检索基线](units/14.md) | [练习](../work/14.ts) | `npm run learn -- 14` |
| [W15 · 究竟是没有找到还是没有读懂](units/15.md) | [练习](../work/15.ts) | `npm run learn -- 15` |
| [W16 · 资料变了，哪些结论需要重查](units/16.md) | [练习](../work/16.ts) | `npm run learn -- 16` |
| [W17 · 不要把两个向量空间混在一起](units/17.md) | [练习](../work/17.ts) | `npm run learn -- 17` |
| [W18 · 先用精确查询证明距离算对了](units/18.md) | [练习](../work/18.ts) | `npm run learn -- 18` |
| [W19 · 两种检索什么时候值得融合](units/19.md) | [练习](../work/19.ts) | `npm run learn -- 19` |
| [W20 · 平均分相同也可能是一次退步](units/20.md) | [练习](../work/20.ts) | `npm run learn -- 20` |
| [W21 · 双击会不会创建两份任务](units/21.md) | [练习](../work/21.ts) | `npm run learn -- 21` |
| [W22 · 让超时的 worker 失去提交资格](units/22.md) | [练习](../work/22.ts) | `npm run learn -- 22` |
| [W23 · 刷新页面能否继续同一次研究](units/23.md) | [练习](../work/23.ts) | `npm run learn -- 23` |
| [W24 · 停止等待、停止执行和费用未知](units/24.md) | [练习](../work/24.ts) | `npm run learn -- 24` |
| [W25 · 文档中的命令能否越过用户授权](units/25.md) | [练习](../work/25.ts) | `npm run learn -- 25` |
| [W26 · 什么时候该补查，什么时候该追问](units/26.md) | [练习](../work/26.ts) | `npm run learn -- 26` |
| [W27 · 让模型输出停在草稿阶段](units/27.md) | [练习](../work/27.ts) | `npm run learn -- 27` |
| [W28 · 重复确认与过期审批](units/28.md) | [练习](../work/28.ts) | `npm run learn -- 28` |
| [W29 · 找出慢在哪里，又不泄露正文](units/29.md) | [练习](../work/29.ts) | `npm run learn -- 29` |
| [W30 · 让失败真正挡住发布](units/30.md) | [练习](../work/30.ts) | `npm run learn -- 30` |
| [W31 · 从备份恢复出可以核对的内容](units/31.md) | [练习](../work/31.ts) | `npm run learn -- 31` |
| [W32 · 拿一件陌生需求验收作品](units/32.md) | [练习](../work/32.ts) | `npm run learn -- 32` |
