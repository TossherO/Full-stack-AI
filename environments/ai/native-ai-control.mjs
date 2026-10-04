import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync, realpathSync, lstatSync, statSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
import net from 'node:net';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.version !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()) throw new Error('请先 source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" 并在仓库根目录 nvm use；拒绝用非固定Node版本操作AI环境。');
export const project = 'fullstack-ai/researchdesk/ai/v1';
export const aiPrefix = resolve(root, '.local/ai/conda');
export const aiPython = resolve(aiPrefix, 'bin/python');
export const modes = ['learner', 'reference'];
export function safePath(path) {
  if (relative(root, path).startsWith('..') || !relative(root, path)) throw new Error('只接受明确的仓库子路径。');
  let cursor = path;
  while (cursor !== root) {
    try { if (lstatSync(cursor).isSymbolicLink() || realpathSync(cursor) !== cursor) throw new Error('目标含符号链接。'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    cursor = dirname(cursor);
  }
}
export function privateFile(path) {
  safePath(path);
  if (!existsSync(path) || !statSync(path).isFile() || statSync(path).mode & 0o077) throw new Error('私有配置缺失或非600。');
}
export function identity(target, mode) {
  if (!['dev', 'test'].includes(target) || !modes.includes(mode)) throw new Error('必须明确dev|test与learner|reference。');
  return { target, mode, port: target === 'dev' ? 18001 : 18002,
    directory: resolve(root, `.local/ai/instances/${target}-${mode}`),
    schema: `ai_checkpoint_${mode}`, role: `researchdesk_${target}_ai_${mode}` };
}
export function readConfig(target) {
  if (!['dev', 'test'].includes(target)) throw new Error('拒绝未知环境。');
  const file = resolve(root, `environments/ai/.env.${target}`); privateFile(file);
  const cfg = parseEnv(readFileSync(file, 'utf8'));
  if (cfg.AI_ENV !== target || cfg.AI_PROJECT !== project || cfg.AI_BASE_URL !== `http://127.0.0.1:${target === 'dev' ? 18001 : 18002}`) throw new Error('AI配置标记/loopback端口不符。');
  for (const mode of modes) {
    const suffix = mode.toUpperCase(); const url = new URL(cfg[`AI_CHECKPOINT_DSN_${suffix}`]);
    if (!/^[a-f0-9]{64}$/.test(cfg[`AI_INTERNAL_SECRET_${suffix}`]) || url.protocol !== 'postgresql:'
      || url.hostname !== '127.0.0.1' || url.port !== String(target === 'dev' ? 15432 : 15433)
      || url.pathname !== `/researchdesk_${target}` || decodeURIComponent(url.username) !== `researchdesk_${target}_ai_${mode}`
      || !/^[a-f0-9]{48}$/.test(url.password) || url.search || url.hash) throw new Error('AI凭据角色/目标不符。');
  }
  return cfg;
}
export function prepareEnvironment() {
  const directory = resolve(root, '.local/ai'); safePath(directory);
  mkdirSync(directory, { recursive: true, mode: 0o700 }); chmodSync(directory, 0o700);
  const marker = resolve(directory, '.project');
  if (existsSync(aiPrefix) && !existsSync(marker)) throw new Error('未知现有Conda prefix，拒绝覆盖。');
  if (existsSync(marker) && readFileSync(marker, 'utf8').trim() !== project) throw new Error('AI环境marker不符。');
  if (!existsSync(marker)) writeFileSync(marker, `${project}\n`, { flag: 'wx', mode: 0o600 });
  safePath(aiPrefix);
}
export function environmentCheck() {
  safePath(aiPrefix); privateFile(resolve(root, '.local/ai/.project'));
  if (readFileSync(resolve(root, '.local/ai/.project'), 'utf8').trim() !== project || !existsSync(aiPython)) throw new Error('AI环境未安装/marker不符。');
  const code = 'import sys,re,importlib.metadata as m; from pathlib import Path; assert sys.version_info[:3]==(3,12,14); pins=re.findall(r"^([A-Za-z0-9_.-]+)==([^\\s\\\\]+)",Path(sys.argv[1]).read_text(),re.M); assert len(pins)>=50; assert all(m.version(n)==v for n,v in pins); print(sys.version.split()[0]); print("; ".join(n+"="+m.version(n) for n in ["fastapi","uvicorn","pydantic","langgraph","langgraph-checkpoint-postgres","psycopg","httpx","pytest"])); print("locked-distributions="+str(len(pins)))';
  const result = spawnSync(aiPython, ['-c', code, resolve(root, 'environments/ai/requirements.lock')], { encoding: 'utf8', timeout: 10000 });
  if (result.status !== 0) throw new Error('Python版本或必需依赖缺失；不输出潜在敏感异常。');
  return result.stdout.trim();
}
export function createPrivateConfiguration(target) {
  identity(target, 'learner'); prepareEnvironment();
  const file = resolve(root, `environments/ai/.env.${target}`);
  const setup = resolve(root, `environments/ai/.setup.${target}`);
  if (existsSync(file) || existsSync(setup)) {
    if (!existsSync(file) || !existsSync(setup)) throw new Error('已有AI凭据不完整，拒绝重新生成。');
    readConfig(target); privateFile(setup); return;
  }
  const runtime = { AI_ENV: target, AI_PROJECT: project, AI_BASE_URL: `http://127.0.0.1:${target === 'dev' ? 18001 : 18002}` };
  const installs = { AI_ENV: target, AI_PROJECT: project };
  for (const mode of modes) {
    const suffix = mode.toUpperCase();
    runtime[`AI_INTERNAL_SECRET_${suffix}`] = randomBytes(32).toString('hex');
    runtime[`AI_CHECKPOINT_DSN_${suffix}`] = `postgresql://researchdesk_${target}_ai_${mode}:${randomBytes(24).toString('hex')}@127.0.0.1:${target === 'dev' ? 15432 : 15433}/researchdesk_${target}`;
    installs[`AI_SETUP_DSN_${suffix}`] = `postgresql://researchdesk_${target}_ai_${mode}_setup:${randomBytes(24).toString('hex')}@127.0.0.1:${target === 'dev' ? 15432 : 15433}/researchdesk_${target}`;
  }
  for (const [path, object] of [[file, runtime], [setup, installs]]) {
    safePath(path); writeFileSync(path, Object.entries(object).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  }
}
function ownDirectory(id) {
  safePath(id.directory); const marker = resolve(id.directory, '.project');
  if (!existsSync(marker) || readFileSync(marker, 'utf8').trim() !== `${project}/${id.target}/${id.mode}`) throw new Error('服务实例缺少正确marker。');
}
function ownedPid(id) {
  ownDirectory(id); const file = resolve(id.directory, 'process.json');
  if (!existsSync(file)) return null;
  privateFile(file); const record = JSON.parse(readFileSync(file, 'utf8'));
  if (!Number.isSafeInteger(record.pid) || record.pid <= 1 || record.python !== aiPython || record.port !== id.port) throw new Error('服务PID记录不符。');
  try { process.kill(record.pid, 0); }
  catch (error) { if (error.code === 'ESRCH') return null; throw new Error('无法核验进程，拒绝猜测。'); }
  if (/^\d+ \(.+\) Z /.test(readFileSync(`/proc/${record.pid}/stat`, 'utf8'))) return null;
  const cmd = readFileSync(`/proc/${record.pid}/cmdline`, 'utf8').split('\0');
  const cwd = realpathSync(`/proc/${record.pid}/cwd`);
  if (cmd[0] !== aiPython || !cmd.includes('researchdesk_ai.cli') || !cmd.includes(id.target) || !cmd.includes(id.mode)
    || cwd !== resolve(root, 'projects/researchdesk/ai-service')) throw new Error('PID不是本实例AI服务。');
  return record.pid;
}
async function portFree(port) {
  await new Promise((done, fail) => {
    const server = net.createServer(); server.once('error', () => fail(new Error('端口冲突/权限不足；不终止未知服务。')));
    server.listen(port, '127.0.0.1', () => server.close(done));
  });
}
export async function control(action, target, mode) {
  const id = identity(target, mode); readConfig(target); environmentCheck();
  if (action === 'start') {
    if (existsSync(id.directory)) ownDirectory(id);
    else { mkdirSync(id.directory, { recursive: true, mode: 0o700 }); chmodSync(id.directory, 0o700); writeFileSync(resolve(id.directory, '.project'), `${project}/${target}/${mode}\n`, { flag: 'wx', mode: 0o600 }); }
    const existing = ownedPid(id); if (existing) return { ...id, running: true, pid: existing };
    await portFree(id.port);
    const log = await import('node:fs').then(fs => fs.openSync(resolve(id.directory, 'service.log'), 'a', 0o600));
    const child = spawn(aiPython, ['-m', 'researchdesk_ai.cli', '--target', target, '--implementation', mode, '--port', String(id.port)], {
      cwd: resolve(root, 'projects/researchdesk/ai-service'), env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PYTHONPATH: resolve(root, 'projects/researchdesk/ai-service/src'), PYTHONUNBUFFERED: '1' },
      detached: true, stdio: ['ignore', log, log],
    });
    await new Promise((done, fail) => { child.once('spawn', done); child.once('error', fail); });
    (await import('node:fs')).closeSync(log);
    writeFileSync(resolve(id.directory, 'process.json'), JSON.stringify({ pid: child.pid, python: aiPython, port: id.port }), { mode: 0o600 }); child.unref();
    const end = Date.now() + 10000;
    while (Date.now() < end) {
      try {
        const r = await fetch(`http://127.0.0.1:${id.port}/health`, { signal: AbortSignal.timeout(500) });
        if (r.ok) { const health = await r.json(); const pid = ownedPid(id);
          if (pid && health.project === project && health.target === target && health.implementation === mode && health.model === 'fake-v1' && health.realEnabled === false) return { ...id, running: true, pid };
        }
      }
      catch { /* startup has a finite deadline */ }
      if (!ownedPid(id)) throw new Error('AI服务提前退出；查看私有日志，不自动换模式。');
      await new Promise(done => setTimeout(done, 100));
    }
    throw new Error('AI服务就绪超时；保留PID与日志以便精确stop。');
  }
  if (action === 'status') return { ...id, running: !!ownedPid(id), pid: ownedPid(id) };
  if (action !== 'stop') throw new Error('只允许start/status/stop。');
  const pid = ownedPid(id); if (!pid) return { ...id, running: false };
  process.kill(pid, 'SIGTERM'); const until = Date.now() + 8000;
  while (Date.now() < until) { if (!ownedPid(id)) return { ...id, running: false }; await new Promise(done => setTimeout(done, 100)); }
  throw new Error('本实例未及时停止，不自动强杀或杀其它进程。');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [action, target, mode, ...extra] = process.argv.slice(2);
    if (extra.length) throw new Error('拒绝额外参数。');
    if (action === 'prepare-environment') { if (target || mode) throw new Error('无需其它参数'); prepareEnvironment(); }
    else if (action === 'mark-environment' || action === 'check-environment') { if (target || mode) throw new Error('无需其它参数'); console.info(environmentCheck()); }
    else if (action === 'init-config') { if (mode) throw new Error('无需mode'); createPrivateConfiguration(target); console.info(`AI ${target}私有配置已准备，未输出凭据。`); }
    else console.info(JSON.stringify(await control(action, target, mode)));
  } catch { console.error('AI环境/进程操作失败；目标、marker、权限或依赖不符合合同。'); process.exitCode = 1; }
}
