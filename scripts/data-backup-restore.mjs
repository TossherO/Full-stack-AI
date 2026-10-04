import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, lstatSync, realpathSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { userInfo, platform } from 'node:os';
import { parseEnv } from 'node:util';
import { isDeepStrictEqual } from 'node:util';
import { safePath } from '../environments/data/native-redis-control.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const prefix = resolve(root, '.local/backend/postgresql-18.6');
const cluster = resolve(root, '.local/backend/clusters/test');
const socket = resolve(cluster, 'socket');
const source = 'researchdesk_test';
const admin = userInfo().username;
const tables = ['users', 'documents', 'notes', 'processing_tasks', 'processing_results', 'data_requests'];
const secrets = [];
const literal = (value) => `'${value.replaceAll("'", "''")}'`;

export function parseArguments(args) {
  if (args.length !== 4 || args[0] !== '--source' || args[1] !== 'test' || args[2] !== '--target') {
    throw new Error('用法：node scripts/data-backup-restore.mjs --source test --target researchdesk_restore_<新名称>；仅test，不覆盖已有目标。');
  }
  if (!/^researchdesk_restore_[a-z][a-z0-9_]{0,26}$/.test(args[3])) throw new Error('恢复目标必须是researchdesk_restore_开头、字母起始的短小写名称；拒绝dev/test/未知目标。');
  return { database: args[3], role: `${args[3]}_owner` };
}

export function validateSourceConfig(values) {
  if (values.BACKEND_ENV !== 'test') throw new Error('来源环境不是test。');
  for (const [field, role] of [['DATABASE_URL', 'researchdesk_test_app'], ['MIGRATION_DATABASE_URL', 'researchdesk_test_migrator']]) {
    let url;
    try { url = new URL(values[field]); } catch { throw new Error('来源配置不是合法固定连接。'); }
    if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || Number(url.port) !== 15433 || url.pathname !== '/researchdesk_test'
      || url.username !== role || !url.password || url.search || url.hash) throw new Error('来源角色/端口/数据库不符合专用test目标。');
    secrets.push(url.password, values[field]);
  }
  return true;
}

function readPrivate(path) {
  safePath(path);
  if (!existsSync(path) || !lstatSync(path).isFile() || (lstatSync(path).mode & 0o077)) throw new Error('来源私有配置/标记缺失或权限不正确。');
  return readFileSync(path, 'utf8');
}

function verifyCluster() {
  if (platform() !== 'linux' || process.getuid?.() === 0) throw new Error('只接受当前非root Linux用户及私有peer socket。');
  for (const path of [cluster, resolve(cluster, 'data'), socket, prefix]) safePath(path);
  if (readPrivate(resolve(cluster, '.project')).trim() !== 'fullstack-ai/researchdesk/test/v1') throw new Error('test集群目录标记不符。');
  if ((lstatSync(socket).mode & 0o077) || !lstatSync(socket).isDirectory()) throw new Error('私有socket目录需要700权限。');
  validateSourceConfig(parseEnv(readPrivate(resolve(root, 'environments/backend/.env.test'))));
  const lines = readFileSync(resolve(cluster, 'data/postmaster.pid'), 'utf8').split('\n');
  const pid = Number(lines[0]);
  if (!Number.isSafeInteger(pid) || pid <= 1 || lines[1] !== resolve(cluster, 'data') || Number(lines[3]) !== 15433) throw new Error('来源PG PID/目录/端口不符。');
  const args = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
  if (realpathSync(`/proc/${pid}/exe`) !== resolve(prefix, 'bin/postgres') || args[0] !== resolve(prefix, 'bin/postgres') || !args.includes(resolve(cluster, 'data'))) {
    throw new Error('来源进程不是本项目test PostgreSQL。');
  }
}

function pgEnv() {
  const env = { ...process.env };
  // 防止继承的PG配置覆盖固定peer连接或默认加载其他服务配置。
  for (const key of Object.keys(env)) if (key.startsWith('PG')) delete env[key];
  return { ...env, PGCONNECT_TIMEOUT: '3', PGOPTIONS: '-c statement_timeout=30000 -c lock_timeout=3000' };
}

function run(binary, args, input) {
  const path = resolve(prefix, 'bin', binary); safePath(path);
  const result = spawnSync(path, args, { encoding: 'utf8', input, env: pgEnv(), timeout: 40_000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    // 不将PG原始错误/SQL/正文打印到共享输出；详细状态只供私有证据。
    throw new Error(`${binary}失败（${result.status ?? '未启动'}）；请检查本项目test状态/迁移/权限。`);
  }
  return result.stdout.trim();
}

function connection(database) { return ['-h', socket, '-p', '15433', '-U', admin, '-d', database]; }
function query(database, sql) { return run('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', ...connection(database)], sql); }
function jsonQuery(database, sql) { return JSON.parse(query(database, sql)); }

function verifySource() {
  const identity = jsonQuery(source, `SELECT json_build_object('database',current_database(),'role',current_user,'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user));`);
  if (identity.database !== source || identity.role !== admin || identity.superuser !== true) throw new Error('来源实际数据库/peer管理员身份不符。');
  const marker = jsonQuery(source, 'SELECT json_agg(row_to_json(e)) FROM backend_meta.environment e;');
  if (marker?.length !== 1 || marker[0].project !== 'fullstack-ai/researchdesk' || marker[0].target !== 'test' || marker[0].version !== 1) throw new Error('来源数据库环境标记不符。');
  if (query(source, `SELECT count(*) FROM backend_meta.migrations WHERE name='0003_data_tasks.sql';`) !== '1') throw new Error('test尚未应用0003；先完成迁移再演练。');
}

function fixtureSql(ids) {
  const text = 'Synthetic restore fixture\nSecond line';
  const sha = createHash('sha256').update(text).digest('hex');
  const stats = { characterCount: [...text].length, wordCount: text.trim().split(/\s+/).length, lineCount: 2, paragraphCount: 1, inputSha256: sha };
  return `BEGIN;
    INSERT INTO public.users(id,username,password_hash) VALUES(${literal(ids.owner)},${literal(ids.username)},'RESTORE_DEMO_NO_LOGIN');
    INSERT INTO public.documents(id,owner_id,title,source_url,tags,content) VALUES(${literal(ids.document)},${literal(ids.owner)},'恢复演练自造资料','https://example.invalid/restore',ARRAY['restore','synthetic'],${literal(text)});
    UPDATE public.documents SET title='恢复演练自造资料v2' WHERE id=${literal(ids.document)};
    INSERT INTO public.notes(id,document_id,text) VALUES(${literal(ids.note)},${literal(ids.document)},'恢复练习合成笔记');
    UPDATE public.notes SET text='恢复练习合成笔记v2' WHERE id=${literal(ids.note)};
    INSERT INTO public.processing_tasks(id,owner_id,document_id,document_version,input_text,input_sha256,status,dispatch_state,attempt,execution_token)
      VALUES(${literal(ids.task)},${literal(ids.owner)},${literal(ids.document)},2,${literal(text)},${literal(sha)},'succeeded','dispatched',1,1);
    INSERT INTO public.processing_results(task_id,document_id,document_version,processor_version,stats)
      VALUES(${literal(ids.task)},${literal(ids.document)},2,'fake-v1',${literal(JSON.stringify(stats))}::jsonb);
    INSERT INTO public.data_requests(owner_id,scope,request_key,request_hash,task_id)
      VALUES(${literal(ids.owner)},'task','restore_demo_key',${literal(sha)},${literal(ids.task)});
    COMMIT;`;
}

function fixtureRows(database, ids) {
  const where = {
    users: `id=${literal(ids.owner)}`, documents: `id=${literal(ids.document)}`,
    notes: `id=${literal(ids.note)}`, processing_tasks: `id=${literal(ids.task)}`,
    processing_results: `task_id=${literal(ids.task)}`, data_requests: `owner_id=${literal(ids.owner)}`,
  };
  return Object.fromEntries(tables.map((table) => [table, jsonQuery(database,
    `SELECT coalesce(json_agg(row_to_json(t)),'[]'::json) FROM public.${table} t WHERE ${where[table]};`)]));
}

function cleanupFixture(ids) {
  query(source, `BEGIN;
    DELETE FROM public.data_requests WHERE owner_id=${literal(ids.owner)};
    DELETE FROM public.processing_results WHERE task_id=${literal(ids.task)};
    DELETE FROM public.processing_tasks WHERE id=${literal(ids.task)} AND owner_id=${literal(ids.owner)};
    DELETE FROM public.notes WHERE id=${literal(ids.note)} AND document_id=${literal(ids.document)};
    DELETE FROM public.documents WHERE id=${literal(ids.document)} AND owner_id=${literal(ids.owner)};
    DELETE FROM public.users WHERE id=${literal(ids.owner)} AND username=${literal(ids.username)};
    COMMIT;`);
}

export async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('node scripts/data-backup-restore.mjs --source test --target researchdesk_restore_<新名称>\n只恢复本次自造业务夹具和test public结构；不导出会话/真实密码。仅创建全新专用恢复目标，保留数据库与私有归档；拒绝dev和已有目标。');
    return;
  }
  const target = parseArguments(args);
  verifyCluster();
  if (run('postgres', ['--version']) !== 'postgres (PostgreSQL) 18.6') throw new Error('PG二进制版本不符。');
  verifySource();
  if (query('postgres', `SELECT count(*) FROM pg_database WHERE datname=${literal(target.database)};`) !== '0'
    || query('postgres', `SELECT count(*) FROM pg_roles WHERE rolname=${literal(target.role)};`) !== '0') {
    throw new Error('恢复目标数据库/角色已存在，拒绝覆盖或接管。');
  }
  const backupRoot = resolve(root, '.local/data/backups'); safePath(backupRoot);
  mkdirSync(backupRoot, { recursive: true, mode: 0o700 });
  if ((lstatSync(backupRoot).mode & 0o077)) throw new Error('备份目录需要700权限，拒绝在可公开读取的目录写资料。');
  const backup = mkdtempSync(resolve(backupRoot, `${target.database}-`));
  const archive = resolve(backup, 'public-schema.dump');
  const ids = { owner: randomUUID(), document: randomUUID(), note: randomUUID(), task: randomUUID(), username: `restore_${randomUUID().replaceAll('-', '').slice(0, 20)}` };
  let inserted = false;
  let validated = false;
  try {
    // 即使客户端等待超时而提交结果未知，也只清理本次UUID，不遗留或猜测整个test。
    inserted = true; query(source, fixtureSql(ids));
    const rows = fixtureRows(source, ids);
    if (tables.some((table) => rows[table].length !== 1) || rows.users[0].password_hash !== 'RESTORE_DEMO_NO_LOGIN') throw new Error('自造夹具行集不完整；拒绝导出未知数据。');
    run('pg_dump', [...connection(source), '--format=custom', '--compress=none', '--schema-only', '--schema=public', '--no-owner', '--no-privileges', '--file', archive]);
    chmodSync(archive, 0o600);
    writeFileSync(resolve(backup, 'synthetic-rows.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    const manifest = { project: 'fullstack-ai/researchdesk/data/restore/v1', sourceTarget: 'test', targetDatabase: target.database,
      targetRole: target.role, createdAt: new Date().toISOString(), archiveSha256: createHash('sha256').update(readFileSync(archive)).digest('hex'),
      tables, scope: 'current-run-synthetic-fixture-only', sessionRowsExported: 0, passwordHashesExported: 0 };
    writeFileSync(resolve(backup, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    query('postgres', `CREATE ROLE ${target.role} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;`);
    query('postgres', `CREATE DATABASE ${target.database} OWNER ${target.role} TEMPLATE template0;`);
    query(target.database, `REVOKE ALL ON DATABASE ${target.database} FROM PUBLIC;
      DROP SCHEMA public;
      CREATE SCHEMA data_restore_meta;
      CREATE TABLE data_restore_meta.environment(project text PRIMARY KEY,source_target text NOT NULL,target_database text NOT NULL,version integer NOT NULL);
      INSERT INTO data_restore_meta.environment VALUES('fullstack-ai/researchdesk/data/restore','test',${literal(target.database)},1);`);
    run('pg_restore', [...connection(target.database), '--exit-on-error', '--no-owner', '--no-privileges', '--role', target.role, '--section=pre-data', archive]);
    const restoreSql = tables.map((table) => `INSERT INTO public.${table} SELECT * FROM json_populate_recordset(NULL::public.${table},${literal(JSON.stringify(rows[table]))}::json);`).join('\n');
    query(target.database, `SET ROLE ${target.role}; BEGIN; ${restoreSql} COMMIT;`);
    run('pg_restore', [...connection(target.database), '--exit-on-error', '--no-owner', '--no-privileges', '--role', target.role, '--section=post-data', archive]);
    const found = fixtureRows(target.database, ids);
    if (!isDeepStrictEqual(rows, found)) throw new Error('恢复后完整行/版本与源夹具不一致。');
    const report = jsonQuery(target.database, `SELECT json_build_object(
      'representativeJoin', (SELECT count(*) FROM public.documents d JOIN public.notes n ON n.document_id=d.id JOIN public.processing_tasks t ON t.document_id=d.id JOIN public.processing_results r ON r.task_id=t.id JOIN public.data_requests q ON q.task_id=t.id WHERE d.owner_id=${literal(ids.owner)} AND d.version=2 AND n.version=2 AND t.document_version=2),
      'foreignKeys', (SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace),
      'versionTriggers', (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('documents_version','notes_version','processing_snapshot')),
      'sessionRows', (SELECT count(*) FROM public.session),
      'legacyMarkerAbsent',to_regclass('backend_meta.environment') IS NULL
    );`);
    if (report.representativeJoin !== 1 || report.foreignKeys < 5 || report.versionTriggers !== 3 || report.sessionRows !== 0 || report.legacyMarkerAbsent !== true) throw new Error('恢复关系/触发器/隔离检查失败。');
    query(target.database, `BEGIN; UPDATE public.documents SET title='恢复后触发器检查' WHERE id=${literal(ids.document)}; DO $$ BEGIN IF (SELECT version FROM public.documents WHERE id=${literal(ids.document)}) <> 3 THEN RAISE EXCEPTION 'version trigger failed'; END IF; END $$; ROLLBACK;`);
    writeFileSync(resolve(backup, 'verification.json'), JSON.stringify({ ...manifest, ...report, counts: Object.fromEntries(tables.map((table) => [table, found[table].length])), fullRowsEqual: true, triggerUpdateRollback: true, passed: true }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    validated = true;
    console.log(JSON.stringify({ sourceTarget: 'test', targetDatabase: target.database, backupDirectory: backup, fullRowsEqual: true,
      documentVersion: 2, noteVersion: 2, sessionRows: 0, passwordHashesExported: 0, representativeJoin: 1, restored: true }, null, 2));
  } finally {
    if (inserted) cleanupFixture(ids);
    if (!validated) console.error('恢复未通过；本次私有归档/已创建的新目标保留供诊断，不覆盖、删除或冒充test目标。');
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch((cause) => {
    let message = cause instanceof Error ? cause.message : '恢复失败。';
    for (const secret of secrets) message = message.replaceAll(secret, '[REDACTED]');
    console.error(message); process.exitCode = 1;
  });
}
