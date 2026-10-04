import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync, statSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { userInfo, platform } from 'node:os';
import { parseEnv } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const prefix = resolve(root, '.local/backend/postgresql-18.6');
const [action, target] = process.argv.slice(2);
if (!['init', 'start', 'stop', 'status'].includes(action) || !['dev', 'test'].includes(target)) {
  throw new Error('用法：backend-db.sh init|start|stop|status dev|test');
}
if (platform() !== 'linux' || process.getuid?.() === 0) throw new Error('仅以当前非 root Linux 用户运行；不修改系统服务。');
const project = 'fullstack-ai/researchdesk';
const port = target === 'dev' ? 15432 : 15433;
const db = `researchdesk_${target}`;
const appRole = `${db}_app`;
const migrationRole = `${db}_migrator`;
const cluster = resolve(root, `.local/backend/clusters/${target}`);
const data = resolve(cluster, 'data');
const socket = resolve(cluster, 'socket');
const envFile = resolve(root, `environments/backend/.env.${target}`);
const marker = resolve(cluster, '.project');
const adminPwFile = resolve(cluster, 'admin-password');
const adminUser = userInfo().username;
const literal = (value) => `'${value.replaceAll("'", "''")}'`;
let secrets = [];

function run(binary, args, input, extraEnv = {}) {
  const result = spawnSync(resolve(prefix, 'bin', binary), args, {
    encoding: 'utf8', input, env: { ...process.env, ...extraEnv }, timeout: 30_000,
  });
  if (result.error || result.status !== 0) {
    let message = result.error?.message ?? result.stderr ?? `${binary} 执行失败`;
    for (const secret of secrets) message = message.replaceAll(secret, '[REDACTED]');
    throw new Error(`${binary} 失败（${result.status}）：${message.trim()}`);
  }
  return result.stdout.trim();
}

function safePath(path) {
  // 只操作实际位于本仓库 .local 的路径，拒绝符号链接改变目标。
  if (existsSync(path) && realpathSync(path) !== path) throw new Error('本地 PostgreSQL 路径含符号链接，拒绝操作。');
}

function ownMarker() {
  safePath(cluster); safePath(data); safePath(socket);
  if (!existsSync(marker) || readFileSync(marker, 'utf8').trim() !== `${project}/${target}/v1`) {
    throw new Error('缺少本项目 cluster 标记；拒绝启动、停止或修改未知数据目录。');
  }
}

function config() {
  if (!existsSync(envFile)) throw new Error('缺少专用配置；先执行 init，不回退通用 DATABASE_URL。');
  if ((statSync(envFile).mode & 0o077) !== 0) throw new Error('专用配置权限必须为600。');
  const values = parseEnv(readFileSync(envFile, 'utf8'));
  const app = new URL(values.DATABASE_URL);
  const migration = new URL(values.MIGRATION_DATABASE_URL);
  for (const [url, role] of [[app, appRole], [migration, migrationRole]]) {
    if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || Number(url.port) !== port
      || url.pathname !== `/${db}` || decodeURIComponent(url.username) !== role || !url.password || url.search || url.hash) {
      throw new Error('专用数据库地址/角色不符合本项目目标。');
    }
  }
  if (values.BACKEND_ENV !== target) throw new Error('配置的环境标记不符。');
  secrets = [app.password, migration.password, decodeURIComponent(app.password), decodeURIComponent(migration.password), values.SESSION_SECRET, values.BACKEND_SEED_PASSWORD].filter(Boolean);
  return { values, app, migration };
}

function adminQuery(database, sql) {
  return run('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', socket, '-p', String(port), '-U', adminUser, '-d', database], sql);
}

function running() {
  const pidFile = resolve(data, 'postmaster.pid');
  if (existsSync(pidFile)) {
    const pid = Number(readFileSync(pidFile, 'utf8').split('\n')[0]);
    if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error('数据库 PID 记录异常，拒绝猜测运行状态。');
    try { process.kill(pid, 0); }
    catch (cause) {
      if (cause.code === 'EPERM') throw new Error('当前执行环境不能探测该数据库进程；请在有本项目进程权限的终端检查，不将权限限制当作已停止。');
      if (cause.code !== 'ESRCH') throw cause;
      return false;
    }
  }
  return spawnSync(resolve(prefix, 'bin/pg_ctl'), ['-D', data, 'status'], { encoding: 'utf8' }).status === 0;
}

function verifyOwnedProcess() {
  const lines = readFileSync(resolve(data, 'postmaster.pid'), 'utf8').split('\n');
  const pid = Number(lines[0]);
  if (!Number.isSafeInteger(pid) || pid <= 1 || lines[1] !== data || Number(lines[3]) !== port) {
    throw new Error('数据库 PID/目录/端口记录不符，拒绝发送信号。');
  }
  const args = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
  if (args[0] !== resolve(prefix, 'bin/postgres') || !args.includes(data)) {
    throw new Error('PID 不属于本项目 PostgreSQL，拒绝发送信号。');
  }
}

function start() {
  ownMarker(); config();
  if (run('postgres', ['--version']) !== 'postgres (PostgreSQL) 18.6') throw new Error('本项目 PostgreSQL 可执行文件版本不符，拒绝启动。');
  if (!existsSync(resolve(data, 'PG_VERSION')) || readFileSync(resolve(data, 'PG_VERSION'), 'utf8').trim() !== '18') {
    throw new Error('仅允许已经初始化的本项目 PostgreSQL 18 cluster。');
  }
  if (running()) { verifyOwnedProcess(); return; }
  mkdirSync(socket, { recursive: true, mode: 0o700 });
  chmodSync(socket, 0o700);
  run('pg_ctl', ['-D', data, '-l', resolve(cluster, 'server.log'), '-w', '-t', '20', '-o',
    `-c listen_addresses=127.0.0.1 -c port=${port} -c unix_socket_directories='${socket}' -c unix_socket_permissions=0700 -c timezone=UTC -c max_connections=30 -c shared_buffers=32MB`, 'start']);
  verifyOwnedProcess();
}

function init() {
  for (const path of [resolve(root, '.local'), resolve(root, '.local/backend'), resolve(root, '.local/backend/clusters'), cluster]) safePath(path);
  if (!existsSync(resolve(prefix, 'bin/initdb'))) throw new Error('尚未编译 PostgreSQL；先执行 install-backend-postgres.sh。');
  if (existsSync(data) && !existsSync(marker)) throw new Error('已有未标记数据目录，拒绝覆盖。');
  if (existsSync(resolve(data, 'PG_VERSION')) && !existsSync(envFile)) throw new Error('已有数据库但配置丢失，拒绝重新生成凭据。');
  mkdirSync(cluster, { recursive: true, mode: 0o700 }); chmodSync(cluster, 0o700);
  if (!existsSync(marker)) writeFileSync(marker, `${project}/${target}/v1\n`, { flag: 'wx', mode: 0o600 });
  ownMarker();
  if (!existsSync(envFile)) {
    const appPassword = randomBytes(24).toString('hex');
    const migrationPassword = randomBytes(24).toString('hex');
    const values = {
      BACKEND_ENV: target,
      DATABASE_URL: `postgresql://${appRole}:${appPassword}@127.0.0.1:${port}/${db}`,
      MIGRATION_DATABASE_URL: `postgresql://${migrationRole}:${migrationPassword}@127.0.0.1:${port}/${db}`,
      BACKEND_SEED_PASSWORD: 'LearningOnly-2026!',
      SESSION_SECRET: randomBytes(32).toString('hex'),
      APP_ORIGIN: 'http://127.0.0.1:5173', PORT: '3000',
    };
    writeFileSync(envFile, Object.entries(values).map(([key, value]) => `${key}=${value}`).join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  }
  if (!existsSync(adminPwFile)) writeFileSync(adminPwFile, randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
  const cfg = config();
  if (!existsSync(resolve(data, 'PG_VERSION'))) {
    run('initdb', ['-D', data, '--username', adminUser, '--encoding=UTF8', '--locale=C', '--auth-local=peer', '--auth-host=scram-sha-256', '--pwfile', adminPwFile]);
    chmodSync(data, 0o700);
  }
  start();
  const exists = adminQuery('postgres', `SELECT 1 FROM pg_database WHERE datname=${literal(db)};`);
  if (exists !== '1') {
    const createRole = (role, password) => `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=${literal(role)}) THEN CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${literal(decodeURIComponent(password))}; END IF; END $$;`;
    adminQuery('postgres', createRole(migrationRole, cfg.migration.password) + createRole(appRole, cfg.app.password));
    adminQuery('postgres', `CREATE DATABASE ${db} OWNER ${migrationRole};`);
    adminQuery(db, `
      REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
      GRANT CONNECT ON DATABASE ${db} TO ${appRole}, ${migrationRole};
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA public TO ${appRole};
      CREATE SCHEMA backend_meta;
      CREATE TABLE backend_meta.environment (project text PRIMARY KEY, target text NOT NULL, version integer NOT NULL);
      INSERT INTO backend_meta.environment VALUES (${literal(project)}, ${literal(target)}, 1);
      CREATE TABLE backend_meta.migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
      ALTER TABLE backend_meta.migrations OWNER TO ${migrationRole};
      GRANT USAGE ON SCHEMA backend_meta TO ${appRole}, ${migrationRole};
      GRANT SELECT ON backend_meta.environment TO ${appRole}, ${migrationRole};
      GRANT SELECT ON backend_meta.migrations TO ${appRole};
    `);
  }
  const found = adminQuery(db, `SELECT project || '/' || target || '/v' || version FROM backend_meta.environment;`);
  if (found !== `${project}/${target}/v1`) throw new Error('数据库环境标记不匹配，拒绝继续。');
  console.log(`已初始化本项目 ${target} PostgreSQL：127.0.0.1:${port}/${db}（不覆盖已有数据/凭据）。`);
}

try {
  if (action === 'init') init();
  if (action === 'start') { start(); console.log(`本项目 ${target} 数据库已运行。`); }
  if (action === 'stop') {
    ownMarker(); config();
    if (running()) { verifyOwnedProcess(); run('pg_ctl', ['-D', data, '-w', '-t', '20', '-m', 'fast', 'stop']); }
    console.log(`本项目 ${target} 数据库已停止；数据和凭据均保留。`);
  }
  if (action === 'status') {
    ownMarker(); config();
    const active = running();
    if (active) verifyOwnedProcess();
    console.log(JSON.stringify({ target, running: active, host: '127.0.0.1', port, database: db, dataDirectory: data, dataMode: existsSync(data) ? (statSync(data).mode & 0o777).toString(8) : null }, null, 2));
  }
} catch (cause) {
  let message = cause instanceof Error ? cause.message : '数据库操作失败。';
  for (const secret of secrets) message = message.replaceAll(secret, '[REDACTED]');
  console.error(message);
  process.exitCode = 1;
}
