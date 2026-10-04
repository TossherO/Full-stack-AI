# 两个固定commit的源码观察片段

只读观察，共26行，不是安装包、可执行示例或新客户端。不要把`.ts.txt`改成入口运行，也不要把cache/HTTP的有限等待client与worker阻塞client混成一条连接。完整署名和MIT许可证分别在对应目录，来源、完整commit、行范围、原文件和片段SHA-256见 [manifest](manifest.json)。

| 片段 | 锁定源码 | 观察问题 |
| --- | --- | --- |
| [ioredis默认选项](ioredis/default-options.ts.txt) | ioredis6.0.0，`8ed2946504a36ae9b1e186b9dccc56afcd046d78` | 默认offline queue为什么不适合HTTP里有期限的缓存请求？重连后自动重发和业务幂等是什么关系？ |
| [BullMQ阻塞连接检查](bullmq/check-blocking-options.ts.txt) | BullMQ6.3.11，`01b8b14a973984845dc0bbcefccf35b3ed30782d` | 阻塞worker的连接要求为什么与入队/缓存不同？为什么连接重试不能控制PG业务attempt预算？ |

ioredis片段来自`DEFAULT_REDIS_OPTIONS`的一部分，仅展示默认值，不是本仓库推荐配置。有限HTTP/cache用途需要明确关闭离线命令积压并有连接/命令期限，断开及时回退PG。worker按库要求使用允许恢复的连接，业务预算仍受PG限制。

BullMQ片段是class内部方法，引用了不在片段中的`this.extraOptions`与`RedisOptions`。不要把其条件中的truthy检查误解为“任意falsey值都符合worker要求”；本项目明确给worker `maxRetriesPerRequest:null`，不靠0绕过检查，也不把HTTP缓存client直接交给阻塞worker。error listener、关闭、ACL和auth配置都仍需本项目完整安全基础设施。

约1小时阅读：先预测默认请求在Redis离线时会怎样；再与 `backend/src/data/infrastructure/` 的缓存/队列实际选项比较；最后写“连接恢复≠业务无限重试”两句。这里没有完整worker链，想追调用链须打开同commit的官方源码，不沿main分支继续抄。

根目录验证：

```bash
node resources/data/upstream/verify.mjs
```

该命令只校验本地片段与许可证摘要，不证明Redis连通或上游完整测试通过。正式制作时已只读获取固定原件做逐字范围与摘要核对；没有整站下载，也未执行任何上游脚本。
