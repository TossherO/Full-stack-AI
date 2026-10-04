import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync, lstatSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { platform } from 'node:os';
import { parseEnv } from 'node:util';
import { createServer } from 'node:net';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const project = 'fullstack-ai/researchdesk/data/v1';
export const prefix = resolve(root, '.local/data/redis-7.2.14');
const targets = ['dev', 'test'];
const kinds = ['cache', 'queue'];
const secrets = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function redisIdentity(target, kind) {
  if (!targets.includes(target) || !kinds.includes(kind)) throw new Error('必须显式指定dev|test和cache|queue。');
  const port = (target === 'dev' ? 16379 : 16381) + (kind === 'queue' ? 1 : 0);
  const directory = resolve(root, `.local/data/instances/${target}-${kind}`);
  return { target, kind, port, directory, username: `researchdesk_${target}_${kind}`,
    marker: `${project}/${target}/${kind}`, keyPrefix: `rd:${target}:${kind}:`, markerKey: `rd:${target}:${kind}:environment` };
}

export function safePath(path) {
  if (relative(root, path).startsWith('..')) throw new Error('路径不属于本仓库。');
  let cursor = path;
  while (cursor !== root) {
    if (existsSync(cursor) || (() => { try { return lstatSync(cursor).isSymbolicLink(); } catch { return false; } })()) {
      if (lstatSync(cursor).isSymbolicLink() || realpathSync(cursor) !== cursor) throw new Error('路径含符号链接，拒绝操作。');
    }
    cursor = dirname(cursor);
  }
}

function privateFile(path) {
  safePath(path);
  if (!existsSync(path) || !lstatSync(path).isFile() || (lstatSync(path).mode & 0o077)) throw new Error('缺少600权限私有文件；拒绝猜测凭据。');
}

export function readDataConfig(target) {
  if (!targets.includes(target)) throw new Error('配置需要显式dev|test。');
  const path = resolve(root, `environments/data/.env.${target}`);
  privateFile(path);
  const values = parseEnv(readFileSync(path, 'utf8'));
  return validateDataValues(values, target);
}

export function validateDataValues(values, target) {
  if (!targets.includes(target)) throw new Error('配置需要显式dev|test。');
  if (values.DATA_ENV !== target || values.DATA_REDIS_PROJECT !== project) throw new Error('Redis配置环境/项目标记不符。');
  for (const kind of kinds) {
    const id = redisIdentity(target, kind);
    let url;
    try { url = new URL(values[`${kind.toUpperCase()}_URL`]); } catch { throw new Error('Redis连接字段格式错误。'); }
    if (url.protocol !== 'redis:' || url.hostname !== '127.0.0.1' || Number(url.port) !== id.port || url.pathname !== '/0'
      || decodeURIComponent(url.username) !== id.username || !/^[a-f0-9]{48}$/.test(url.password) || url.search || url.hash) {
      throw new Error('Redis地址/角色/端口不属于固定项目目标。');
    }
    secrets.push(url.password, values[`${kind.toUpperCase()}_URL`]);
  }
  return values;
}

export function verifyMarker(target, kind) {
  const id = redisIdentity(target, kind);
  safePath(id.directory);
  privateFile(resolve(id.directory, '.project'));
  if ((lstatSync(id.directory).mode & 0o077) || readFileSync(resolve(id.directory, '.project'), 'utf8').trim() !== id.marker) {
    throw new Error('Redis目录权限或标记不符，拒绝操作未知实例。');
  }
  for (const file of ['redis.conf', 'users.acl']) privateFile(resolve(id.directory, file));
  return id;
}

function run(binary, args, extraEnv = {}, timeout = 10_000) {
  safePath(resolve(prefix, 'bin', binary));
  const result = spawnSync(resolve(prefix, 'bin', binary), args, { encoding: 'utf8', timeout, env: { ...process.env, ...extraEnv } });
  if (result.error || result.status !== 0) throw new Error(`${binary}执行失败：${redact(result.error?.message || result.stderr || result.stdout || '非零退出')}`);
  return result.stdout.trim();
}

export function redisCommand(target, kind, args, { timeout = 10_000 } = {}) {
  const values = readDataConfig(target);
  const id = verifyMarker(target, kind);
  const url = new URL(values[`${kind.toUpperCase()}_URL`]);
  // 密码只放子进程环境，不进入命令行/输出/进程参数。
  return run('redis-cli', ['--no-auth-warning', '-h', '127.0.0.1', '-p', String(id.port), '--user', id.username, '--raw', ...args], { REDISCLI_AUTH: url.password }, timeout);
}

/** A daemon PID can exist before AOF loading finishes; only explicit LOADING is retryable. */
export async function waitAuthenticatedPing({ owned, ping, now = Date.now, wait = sleep }) {
  const until = now() + 5000; let observedPid;
  for (let attempt = 0; attempt < 100 && now() < until; attempt++) {
    const pid = owned();
    if (pid) {
      if (observedPid && observedPid !== pid) throw new Error('Redis启动期间PID发生变化，拒绝继续。');
      observedPid = pid;
      const reply = ping();
      if (reply === 'PONG') return pid;
      if (!/^LOADING(?: |$)/.test(reply)) throw new Error('Redis认证PING不符；不重试认证/权限错误。');
    }
    await wait(50);
  }
  throw new Error('Redis未在有界期限内完成启动/持久恢复；检查私有server.log。');
}

function version() {
  if (!run('redis-server', ['--version']).includes('v=7.2.14 ')) throw new Error('Redis版本不符。');
}

export function verifyOwnedProcess(target, kind) {
  const id = verifyMarker(target, kind);
  const pidPath = resolve(id.directory, 'redis.pid');
  safePath(pidPath);
  if (!existsSync(pidPath)) return null;
  const pid = Number(readFileSync(pidPath, 'utf8').trim());
  if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error('Redis PID异常，拒绝发送信号。');
  try { process.kill(pid, 0); } catch (cause) {
    if (cause.code === 'ESRCH') return null;
    if (cause.code === 'EPERM') throw new Error('当前沙箱不能探测本项目Redis进程，不能视为已停止。');
    throw cause;
  }
  const executable = realpathSync(`/proc/${pid}/exe`);
  const workingDirectory = realpathSync(`/proc/${pid}/cwd`);
  const command = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ').trim();
  assertProcessEvidence(id, { pid, executable, workingDirectory, command });
  return pid;
}

export function assertProcessEvidence(id, evidence) {
  if (!Number.isSafeInteger(evidence.pid) || evidence.pid <= 1 || evidence.executable !== resolve(prefix, 'bin/redis-server')
    || evidence.workingDirectory !== id.directory || !evidence.command.includes(`127.0.0.1:${id.port}`)) {
    throw new Error('PID/可执行文件/工作目录/端口不属于本项目实例，拒绝发送信号。');
  }
}

async function available(port) {
  const server = createServer();
  await new Promise((done, fail) => { server.once('error', () => fail(new Error(`端口${port}不可绑定；不结束未知进程。`))); server.listen(port, '127.0.0.1', done); });
  await new Promise((done) => server.close(done));
}

function expectedFiles(id) {
  const values = readDataConfig(id.target);
  const password = new URL(values[`${id.kind.toUpperCase()}_URL`]).password;
  const hash = createHash('sha256').update(password).digest('hex');
  const cacheCommands = '+ping +quit +auth +hello +get +set +del +unlink +exists +expire +pexpire +ttl +pttl';
  const queueCommands = '+@all -@admin -@dangerous +eval +evalsha +script|load +script|exists +info +client|setname +client|setinfo +client|id +client|list';
  const acl = `user default off\nuser ${id.username} on #${hash} ~${id.keyPrefix}* &${id.keyPrefix}* -@all ${id.kind === 'cache' ? cacheCommands : queueCommands} -flushall -flushdb -config -acl -shutdown -debug -module -replicaof -slaveof -migrate -restore\n`;
  const conf = [
    'bind 127.0.0.1', `port ${id.port}`, 'protected-mode yes', 'daemonize yes', 'supervised no',
    `dir "${id.directory}"`, `pidfile "${resolve(id.directory, 'redis.pid')}"`,
    `logfile "${resolve(id.directory, 'server.log')}"`, `aclfile "${resolve(id.directory, 'users.acl')}"`,
    'databases 1', 'save ""', 'maxmemory 64mb', `maxmemory-policy ${id.kind === 'cache' ? 'allkeys-lru' : 'noeviction'}`,
    `appendonly ${id.kind === 'queue' ? 'yes' : 'no'}`, 'appendfsync everysec', 'aof-use-rdb-preamble yes',
    'timeout 0', 'tcp-keepalive 60', 'loglevel notice',
  ].join('\n') + '\n';
  return { acl, conf };
}

function verifyFiles(id) {
  const expected = expectedFiles(id);
  if (readFileSync(resolve(id.directory, 'redis.conf'), 'utf8') !== expected.conf
    || readFileSync(resolve(id.directory, 'users.acl'), 'utf8') !== expected.acl) {
    throw new Error('私有Redis配置/ACL偏离已核验合同；拒绝启动或控制。');
  }
}

async function init(target, kind) {
  version();
  const id = redisIdentity(target, kind);
  safePath(id.directory);
  if (existsSync(id.directory) && !existsSync(resolve(id.directory, '.project')) && readdirSync(id.directory).length) throw new Error('已有未标记目录；拒绝覆盖。');
  const envPath = resolve(root, `environments/data/.env.${target}`);
  safePath(envPath);
  if (!existsSync(envPath)) {
    for (const purpose of kinds) {
      if (existsSync(resolve(redisIdentity(target, purpose).directory, '.project'))) throw new Error('已有实例但配置丢失；不重新生成密码。');
    }
    const values = { DATA_ENV: target, DATA_REDIS_PROJECT: project };
    for (const purpose of kinds) {
      const identity = redisIdentity(target, purpose);
      values[`${purpose.toUpperCase()}_URL`] = `redis://${identity.username}:${randomBytes(24).toString('hex')}@127.0.0.1:${identity.port}/0`;
    }
    writeFileSync(envPath, Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  }
  readDataConfig(target);
  mkdirSync(id.directory, { recursive: true, mode: 0o700 }); chmodSync(id.directory, 0o700);
  if (!existsSync(resolve(id.directory, '.project'))) writeFileSync(resolve(id.directory, '.project'), id.marker + '\n', { flag: 'wx', mode: 0o600 });
  const expected = expectedFiles(id);
  for (const [file, value] of [['redis.conf', expected.conf], ['users.acl', expected.acl]]) {
    const path = resolve(id.directory, file);
    safePath(path);
    if (!existsSync(path)) writeFileSync(path, value, { flag: 'wx', mode: 0o600 });
  }
  verifyMarker(target, kind); verifyFiles(id);
  console.log(`已初始化${target}-${kind}：127.0.0.1:${id.port}；不覆盖数据/凭据。`);
}

async function start(target, kind) {
  version(); readDataConfig(target);
  const id = verifyMarker(target, kind); verifyFiles(id);
  if (verifyOwnedProcess(target, kind)) {
    await waitAuthenticatedPing({ owned: () => verifyOwnedProcess(target, kind), ping: () => redisCommand(target, kind, ['PING'], { timeout: 1000 }) });
    if (redisCommand(target, kind, ['GET', id.markerKey]) !== id.marker) throw new Error('运行实例项目marker不符。');
    return;
  }
  await available(id.port);
  run('redis-server', [resolve(id.directory, 'redis.conf')]);
  await waitAuthenticatedPing({ owned: () => verifyOwnedProcess(target, kind), ping: () => redisCommand(target, kind, ['PING'], { timeout: 1000 }) });
  redisCommand(target, kind, ['SET', id.markerKey, id.marker, 'NX']);
  if (redisCommand(target, kind, ['GET', id.markerKey]) !== id.marker) throw new Error('Redis项目marker不符；拒绝覆写未知值。');
}

async function stop(target, kind) {
  readDataConfig(target);
  const id = verifyMarker(target, kind); verifyFiles(id);
  const pid = verifyOwnedProcess(target, kind);
  if (pid) {
    process.kill(pid, 'SIGTERM');
    for (let count = 0; count < 100; count++) {
      if (!verifyOwnedProcess(target, kind)) return;
      await sleep(50);
    }
    throw new Error('Redis未正常关闭；不会升级为强杀或删除持久数据。');
  }
}

export function redact(value) {
  for (const secret of secrets) value = value.replaceAll(secret, '[REDACTED]');
  return value;
}

export async function main(args) {
  const [action, target, kind] = args;
  if (args.length !== 3 || !['init', 'start', 'stop', 'status', 'check'].includes(action)) throw new Error('用法：data-redis.sh init|start|stop|status dev|test cache|queue');
  if (platform() !== 'linux' || process.getuid?.() === 0) throw new Error('仅支持当前非root Linux用户；不修改系统服务。');
  redisIdentity(target, kind);
  if (action === 'init') await init(target, kind);
  if (action === 'start') { await start(target, kind); console.log(`本项目${target}-${kind}已运行。`); }
  if (action === 'stop') { await stop(target, kind); console.log(`本项目${target}-${kind}已停止；数据/凭据保留。`); }
  if (action === 'status' || action === 'check') {
    version(); readDataConfig(target);
    const id = verifyMarker(target, kind); verifyFiles(id);
    const active = Boolean(verifyOwnedProcess(target, kind));
    if (action === 'check' && !active) throw new Error(`${target}-${kind}未运行；检查不自动启动。`);
    if (action === 'check') {
      if (redisCommand(target, kind, ['PING']) !== 'PONG') throw new Error('认证PING失败。');
      if (redisCommand(target, kind, ['GET', id.markerKey]) !== id.marker) throw new Error('Redis项目marker不符。');
      // 即使ACL意外变宽，非法FLUSH选项也不实际清数据。
      for (const command of [['FLUSHDB', 'REFUSE_DESTRUCTIVE_CHECK'], ['FLUSHALL', 'REFUSE_DESTRUCTIVE_CHECK'], ['CONFIG', 'GET', 'port'], ['ACL', 'WHOAMI']]) {
        if (!redisCommand(target, kind, command).includes('NOPERM')) throw new Error('Redis运行账号管理权限未被拒绝。');
      }
      if (!run('redis-cli', ['-h', '127.0.0.1', '-p', String(id.port), '--raw', 'PING'], { REDISCLI_AUTH: '' }).includes('NOAUTH')) throw new Error('匿名用户未禁用。');
    }
    console.log(JSON.stringify({ target, purpose: kind, running: active, host: '127.0.0.1', port: id.port, redisVersion: '7.2.14', directoryMode: '700', privateConfigMode: '600', persistence: kind === 'queue' ? 'AOF/everysec/noeviction' : 'none/allkeys-lru' }, null, 2));
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch((cause) => { console.error(redact(cause instanceof Error ? cause.message : 'Redis控制失败。')); process.exitCode = 1; });
}
