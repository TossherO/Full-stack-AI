import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2] ?? 'starter';
if (!['starter', 'solution'].includes(mode)) throw new Error('只接受 starter 或 solution');
const expected = (await readFile(new URL('../../../.nvmrc', import.meta.url), 'utf8')).trim();
if (process.version !== expected) throw new Error(`请先 nvm use；需要 ${expected}`);
const { createLabServer } = await import(`./${mode}/server.mjs`);
const port = mode === 'starter' ? 3100 : 3101;
const server = createLabServer({ onObservation(event) { console.log(JSON.stringify(event)); } });
server.once('error', (error) => {
  console.error(`实验启动失败：${error.code ?? 'ERROR'}；不会结束其他占用进程`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`${mode}: http://127.0.0.1:${port}/health`);
  console.log(`入口：${fileURLToPath(import.meta.url)}；此服务不提供任何静态文件`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => { process.exitCode = 0; });
    server.closeAllConnections();
  });
}
