# Express 5 中文错误处理节选

来源：Express.js 文档贡献者；固定提交 `5958687c3c69a02faea1694cd611c99c3fd7d7e7`，2026-10-03 只读获取。原文件：
https://github.com/expressjs/expressjs.com/blob/5958687c3c69a02faea1694cd611c99c3fd7d7e7/src/content/docs/zh-cn/5x/guide/error-handling.mdx

许可：[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)；原仓库许可：
https://github.com/expressjs/expressjs.com/blob/5958687c3c69a02faea1694cd611c99c3fd7d7e7/LICENSE.md

修改：仅截取 Promise 与计时器错误两段，删除站点 MDX import/frontmatter，其余段落未改写。未镜像相邻章节；链接与类型 API 仍以锁定 Express 版本核对。这里是上游文档，不是 ResearchDesk 学员答案。

从 Express 5 开始，返回 Promise 的路由处理程序和中间件在拒绝（reject）或抛出错误时，将自动调用 `next(value)`。
举个例子：

```js
app.get('/user/:id', async (req, res, next) => {
  const user = await getUserById(req.params.id);
  res.send(user);
});
```

```ts
import { type Request, type Response, type NextFunction } from 'express';

app.get('/user/:id', async (req: Request, res: Response, next: NextFunction) => {
  const user = await getUserById(req.params.id);
  res.send(user);
});
```

如果 `getUserById` 抛出错误或被拒绝（reject），`next` 将会使用抛出的错误或被拒绝的值来调用。 如果未提供拒绝值，则会使用 Express 路由内置的默认错误对象调用 `next`。


你必须捕获在路由处理程序或中间件中调用的异步代码里发生的错误，并将它们传递给 Express 进行处理。 举个例子：

```js
app.get('/', (req, res, next) => {
  setTimeout(() => {
    try {
      throw new Error('BROKEN');
    } catch (err) {
      next(err);
    }
  }, 100);
});
```

```ts
import { type Request, type Response, type NextFunction } from 'express';

app.get('/', (req: Request, res: Response, next: NextFunction) => {
  setTimeout(() => {
    try {
      throw new Error('BROKEN');
    } catch (err) {
      next(err);
    }
  }, 100);
});
```

上述示例使用 `try...catch` 代码块捕获异步代码中的错误，并将其传递给 Express。 如果省略 `try...catch` 代码块，Express 将无法捕获该错误，因为它不属于同步处理程序代码的一部分。


