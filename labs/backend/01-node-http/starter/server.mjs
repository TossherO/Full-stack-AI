import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

export const MAX_BODY_BYTES = 16 * 1024;

// 学员作业：不能导入 ../solution，不能把 TODO 捕获后替换成参考行为。
// 已提供服务器生命周期与安全错误外壳；请求处理是你需要完成的核心。
export function createLabServer(options = {}) {
  const server = createServer((req, res) => {
    const requestId = randomUUID();
    void handleRequest(req, res, { ...options, requestId }).catch((error) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(error.code === 'TODO' ? 501 : 500, {
        'content-type': 'application/json; charset=utf-8',
        'x-request-id': requestId,
      });
      res.end(JSON.stringify({ error: {
        code: error.code === 'TODO' ? 'NOT_IMPLEMENTED' : 'INTERNAL_ERROR',
        message: error.code === 'TODO' ? '请完成原生 HTTP 学员作业' : '请求处理失败',
        requestId,
      } }));
    });
  });
  server.requestTimeout = 2_000;
  server.headersTimeout = 1_000;
  server.keepAliveTimeout = 500;
  return server;
}

async function handleRequest(_req, _res, _context) {
  // TODO B1：路由、16KiB 字节边界、JSON、异步 I/O、有界 CPU、协作取消。
  const error = new Error('TODO B1: implement request handling');
  error.code = 'TODO';
  throw error;
}
