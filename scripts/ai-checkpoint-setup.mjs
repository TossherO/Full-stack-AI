import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { userInfo } from 'node:os';
import { parseEnv } from 'node:util';
import { root, project, aiPython, modes, safePath, privateFile, readConfig, createPrivateConfiguration } from '../environments/ai/native-ai-control.mjs';

const [flag, target, ...extra] = process.argv.slice(2);
if (flag !== '--target' || !['dev', 'test'].includes(target) || extra.length) throw new Error('必须显式 --target dev|test。');
const prefix = resolve(root, '.local/backend/postgresql-18.6');
const socket = resolve(root, `.local/backend/clusters/${target}/socket`);
const db = `researchdesk_${target}`;
const port = target === 'dev' ? 15432 : 15433;
const literal = value => `'${String(value).replaceAll("'", "''")}'`;
function admin(sql) {
  const r = spawnSync(resolve(prefix, 'bin/psql'), ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', socket, '-p', String(port), '-U', userInfo().username, '-d', db], { input: sql, encoding: 'utf8', timeout: 15000, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PGCONNECT_TIMEOUT: '2' } });
  if (r.status !== 0) throw new Error('项目PG管理员操作失败，拒绝输出含凭据SQL。');
  return r.stdout.trim();
}
try {
  safePath(prefix); safePath(socket);
  const marker = resolve(root, `.local/backend/clusters/${target}/.project`); privateFile(marker);
  if (readFileSync(marker, 'utf8').trim() !== `fullstack-ai/researchdesk/${target}/v1`
    || admin('SELECT project ||\'/\'|| target ||\'/v\'||version FROM backend_meta.environment') !== `fullstack-ai/researchdesk/${target}/v1`) throw new Error('cluster/数据库marker不符。');
  // 仅新建AI凭据；若发现同名但未标记的角色/schema，拒绝接管。
  createPrivateConfiguration(target); const runtime = readConfig(target);
  const setupFile = resolve(root, `environments/ai/.setup.${target}`); privateFile(setupFile);
  const config = parseEnv(readFileSync(setupFile, 'utf8'));
  if (config.AI_ENV !== target || config.AI_PROJECT !== project) throw new Error('setup配置不符。');
  for (const mode of modes) {
    const schema = `ai_checkpoint_${mode}`;
    const tag = `${project}/${target}/${mode}`;
    const role = `${db}_ai_${mode}`;
    const setupRole = `${role}_setup`;
    const runtimeDsn = new URL(runtime[`AI_CHECKPOINT_DSN_${mode.toUpperCase()}`]);
    const setupDsn = new URL(config[`AI_SETUP_DSN_${mode.toUpperCase()}`]);
    if (setupDsn.hostname !== '127.0.0.1' || setupDsn.port !== String(port) || setupDsn.pathname !== `/${db}` || decodeURIComponent(setupDsn.username) !== setupRole || !/^[a-f0-9]{48}$/.test(setupDsn.password) || setupDsn.search || setupDsn.hash) throw new Error('setup DSN不符。');
    const statements = [];
    for (const [name, url] of [[setupRole, setupDsn], [role, runtimeDsn]]) {
      const present = admin(`SELECT coalesce(shobj_description(oid,'pg_authid'),'UNMARKED') FROM pg_roles WHERE rolname=${literal(name)}`);
      if (present && present !== tag) throw new Error('已有同名未知角色，拒绝覆盖。');
      if (!present) statements.push(`CREATE ROLE ${name} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${literal(decodeURIComponent(url.password))}; COMMENT ON ROLE ${name} IS ${literal(tag)};`);
    }
    const existingSchema = admin(`SELECT coalesce(obj_description(oid,'pg_namespace'),'UNMARKED') FROM pg_namespace WHERE nspname=${literal(schema)}`);
    if (existingSchema && existingSchema !== tag) throw new Error('已有未知schema，拒绝覆盖。');
    if (!existingSchema) statements.push(`CREATE SCHEMA ${schema} AUTHORIZATION ${setupRole}; COMMENT ON SCHEMA ${schema} IS ${literal(tag)};`);
    statements.push(`GRANT CONNECT ON DATABASE ${db} TO ${role},${setupRole}; GRANT USAGE ON SCHEMA ${schema} TO ${role}; REVOKE CREATE ON SCHEMA ${schema} FROM ${role}; ALTER ROLE ${role} IN DATABASE ${db} SET search_path TO ${schema},pg_catalog; ALTER ROLE ${setupRole} IN DATABASE ${db} SET search_path TO ${schema},pg_catalog;`);
    statements.push(`SET ROLE ${setupRole}; CREATE TABLE IF NOT EXISTS ${schema}.ai_environment(project text PRIMARY KEY,target text NOT NULL,implementation text NOT NULL); INSERT INTO ${schema}.ai_environment VALUES(${literal(project)},${literal(target)},${literal(mode)}) ON CONFLICT(project) DO NOTHING; RESET ROLE;`);
    admin(`BEGIN; ${statements.join('\n')} COMMIT;`);
    const r = spawnSync(aiPython, [resolve(root, 'environments/ai/checkpoint_setup.py')], { encoding: 'utf8', timeout: 30000,
      env: { PATH: process.env.PATH, LANG: 'C.UTF-8', AI_ENV: target, AI_IMPLEMENTATION: mode, AI_SETUP_DSN: setupDsn.href, AI_RUNTIME_DSN: runtimeDsn.href } });
    if (r.status !== 0) throw new Error('checkpoint setup或权限负例失败。');
    console.info(r.stdout.trim());
  }
} catch { console.error('AI checkpoint初始化失败：依赖、明确目标、marker或角色权限不符。未输出凭据。'); process.exitCode = 1; }
