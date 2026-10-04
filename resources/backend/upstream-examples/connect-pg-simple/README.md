# session 表定义原件：只读来源对照

作者 Pelle Wessman，许可 [MIT](LICENSE)。上游文件 [table.sql](https://github.com/voxpelli/node-connect-pg-simple/blob/c46daef6d06d257a0fb946ad90b9fb9a652bbe90/table.sql)，固定提交 `c46daef6d06d257a0fb946ad90b9fb9a652bbe90`，2026-10-03 获取，保留原始正文，未作业务适配。

**不要执行这份原件代替项目迁移。** 其中 `WITH (OIDS=FALSE)` 是旧语法，现代 PostgreSQL 18 不应照搬。本项目的版本化 session 迁移去除不适用选项，表/约束命名、schema/角色等按项目确定；不会依靠 store 隐式建表。

阅读目标：区分浏览器仅持有 SID 与服务器保存 sess；expire 索引用于会话清理，session JSON 不得直接返回给客户端。这里不是配置密钥、业务用户表或认证完整实现。
