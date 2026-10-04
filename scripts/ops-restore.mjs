import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, lstatSync, realpathSync, chmodSync } from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { userInfo, platform } from 'node:os';
import { parseEnv, isDeepStrictEqual } from 'node:util';
import { RESTORE_PROJECT, SOURCE_PROJECT, PUBLIC_TABLES, CHECKPOINT_TABLES, NO_LOGIN_HASH, parseArguments, validateRunManifest, rowPredicates, checkpointPredicates, validateBundle, digest, literal, restoreToc } from '../environments/ops/restore-contract.mjs';

export { parseArguments } from '../environments/ops/restore-contract.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const prefix = resolve(root, '.local/backend/postgresql-18.6');
const cluster = resolve(root, '.local/backend/clusters/test');
const socket = resolve(cluster, 'socket');
const sourceDatabase = 'researchdesk_test';
const adminUser = userInfo().username;
const modes = ['learner', 'reference'];

function safePath(path) {
  if (!path.startsWith(root + sep)) throw new Error('仅接受明确仓库子路径。');
  let cursor = path;
  while (cursor !== root) { if (existsSync(cursor) && (lstatSync(cursor).isSymbolicLink() || realpathSync(cursor) !== cursor)) throw new Error('拒绝符号链接路径。'); cursor = dirname(cursor); }
}
function privateFile(path) { safePath(path); if (!existsSync(path) || !lstatSync(path).isFile() || (lstatSync(path).mode & 0o077)) throw new Error('私有文件缺失或非600。'); return readFileSync(path, 'utf8'); }
function privateDirectory(path) { safePath(path); mkdirSync(path, { recursive: true, mode: 0o700 }); if (!lstatSync(path).isDirectory() || (lstatSync(path).mode & 0o077)) throw new Error('私有目录需要700，拒绝公开目录。'); }
function verifyCluster() {
  if (platform() !== 'linux' || process.getuid?.() === 0 || process.version !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()) throw new Error('仅固定Node、非root Linux项目peer连接。');
  for (const path of [prefix, cluster, resolve(cluster, 'data'), socket]) safePath(path);
  if (privateFile(resolve(cluster, '.project')).trim() !== `${SOURCE_PROJECT}/test/v1` || (lstatSync(socket).mode & 0o077)) throw new Error('test集群/socket标记或权限不符。');
  const lines = readFileSync(resolve(cluster, 'data/postmaster.pid'), 'utf8').split('\n'); const pid = Number(lines[0]);
  if (!Number.isSafeInteger(pid) || pid <= 1 || lines[1] !== resolve(cluster, 'data') || Number(lines[3]) !== 15433 || realpathSync(`/proc/${pid}/exe`) !== resolve(prefix, 'bin/postgres')) throw new Error('PG实际PID/端口/二进制不属于本项目test。');
  const argv = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0'); if (argv[0] !== resolve(prefix, 'bin/postgres') || !argv.includes(resolve(cluster, 'data'))) throw new Error('PG argv不符。');
}
function fixedSourceDsn(dsn, role) { let url; try { url = new URL(dsn); } catch { throw new Error('来源DSN非法。'); } if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '15433' || url.pathname !== '/researchdesk_test' || decodeURIComponent(url.username) !== role || !url.password || url.search || url.hash) throw new Error('仅固定test数据库/角色，不接受环境变量回退。'); return dsn; }
function run(binary, args, input, extraEnv = {}) {
  const path = resolve(prefix, 'bin', binary); safePath(path);
  const env = { PATH: process.env.PATH, LANG: 'C.UTF-8', PGCONNECT_TIMEOUT: '3', PGOPTIONS: '-c statement_timeout=30000 -c lock_timeout=3000', ...extraEnv };
  const result = spawnSync(path, args, { input, env, encoding: 'utf8', timeout: 45000, maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${binary}恢复步骤失败；原始SQL/正文/私有错误不公开。`);
  return result.stdout;
}
const connection = database => ['-h', socket, '-p', '15433', '-U', adminUser, '-d', database];
const sql = (database, command) => run('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', ...connection(database)], command).trim();
async function sourceRows(client, scope) {
  const predicates = rowPredicates(scope.owner, scope.implementation), output = { public: {}, checkpoint: {} };
  for (const table of PUBLIC_TABLES) {
    const projection = table === 'users' ? `to_jsonb(t)-'password_hash'||jsonb_build_object('password_hash',${literal(NO_LOGIN_HASH)})` : 'to_jsonb(t)';
    output.public[table] = (await client.query(`SELECT coalesce(jsonb_agg(row ORDER BY row::text),'[]'::jsonb) AS rows FROM (SELECT ${projection} AS row FROM public.${table} t WHERE ${predicates[table]}) scoped`)).rows[0].rows;
  }
  const tasks = output.public.ai_tasks.map(t => t.id), threads = output.public.ai_tasks.map(t => t.thread_id);
  const checkpointWhere = checkpointPredicates(threads, tasks);
  for (const mode of modes) {
    const schema = `ai_checkpoint_${mode}`; output.checkpoint[mode] = {};
    for (const table of CHECKPOINT_TABLES) {
      const condition = ['ai_environment', 'checkpoint_migrations'].includes(table) ? 'true' : mode === scope.implementation ? checkpointWhere[table] : 'false';
      output.checkpoint[mode][table] = (await client.query(`SELECT coalesce(jsonb_agg(row ORDER BY row::text),'[]'::jsonb) AS rows FROM (SELECT to_jsonb(t) AS row FROM ${schema}.${table} t WHERE ${condition}) scoped`)).rows[0].rows;
    }
  }
  return output;
}
async function freeze(client, scope, manifest) {
  // An owner row FOR UPDATE blocks new FK-linked rows; no UPDATE/DELETE is issued.
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  await client.query("SET LOCAL lock_timeout='1500ms'; SET LOCAL statement_timeout='10000ms'; SET LOCAL timezone='UTC'");
  const user = await client.query('SELECT id,username FROM public.users WHERE id=$1 FOR UPDATE', [scope.owner]);
  if (user.rowCount !== 1 || !/^ops_[a-f0-9]+_(alice|bob)$/.test(user.rows[0].username) || !user.rows[0].username.startsWith(manifest.fixture.accountPrefix + '_')) throw new Error('owner不属于本轮合成账户前缀。');
  const predicates = rowPredicates(scope.owner, scope.implementation);
  for (const table of PUBLIC_TABLES.filter(t => t !== 'users')) await client.query(`SELECT 1 FROM public.${table} WHERE ${predicates[table]} FOR UPDATE`);
  const other = await client.query('SELECT count(*) AS count FROM public.ai_tasks WHERE owner_id=$1 AND implementation<>$2', [scope.owner, scope.implementation]);
  if (Number(other.rows[0].count)) throw new Error('本轮owner含另一mode业务任务，拒绝遗漏checkpoint。');
  const tasks = await client.query('SELECT id,thread_id FROM public.ai_tasks WHERE owner_id=$1 AND implementation=$2 ORDER BY id', [scope.owner, scope.implementation]);
  for (const task of tasks.rows) { const acquired = await client.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired', [task.thread_id]); if (acquired.rows[0].acquired !== true) throw new Error('Python仍持有thread执行锁，静止窗口未成立。'); }
  const conditions = checkpointPredicates(tasks.rows.map(t => t.thread_id), tasks.rows.map(t => t.id));
  for (const name of CHECKPOINT_TABLES.filter(t => !['checkpoint_migrations', 'ai_environment'].includes(t))) await client.query(`SELECT 1 FROM ai_checkpoint_${scope.implementation}.${name} WHERE ${conditions[name]} FOR UPDATE`);
  return (await client.query('SELECT pg_export_snapshot() AS snapshot')).rows[0].snapshot;
}
function rowsSql(bundle) {
  const commands = [];
  for (const table of PUBLIC_TABLES) if (bundle.public[table].length) commands.push(`INSERT INTO public.${table} SELECT * FROM json_populate_recordset(NULL::public.${table},${literal(JSON.stringify(bundle.public[table]))}::json);`);
  for (const mode of modes) for (const table of CHECKPOINT_TABLES) { const rows = bundle.checkpoint[mode][table]; if (rows.length) commands.push(`INSERT INTO ai_checkpoint_${mode}.${table} SELECT * FROM json_populate_recordset(NULL::ai_checkpoint_${mode}.${table},${literal(JSON.stringify(rows))}::json);`); }
  return commands.join('\n');
}
function checkedManifest(scope) {
  if (!scope.runManifest) throw new Error('必须 --run-manifest=<本轮私有run.json>，不能任意选择ops账户。');
  if (privateFile(resolve(root, '.local/ops/.project')).trim() !== 'fullstack-ai/researchdesk/ops/v1') throw new Error('ops目录归属marker不符。');
  const path = resolve(root, scope.runManifest); if (!path.startsWith(resolve(root, '.local/ops/runs') + sep) || basename(path) !== 'run.json') throw new Error('仅接受本项目ops runs/run.json。');
  const manifest = JSON.parse(privateFile(path)); validateRunManifest(manifest, scope);
  if (basename(dirname(path)) !== manifest.runId) throw new Error('runId与目录不一致。');
  for (const processRecord of manifest.processes) {
    const proc = `/proc/${processRecord.pid}/stat`;
    if (existsSync(proc)) { const text = readFileSync(proc, 'utf8'); const fields = text.slice(text.lastIndexOf(')') + 2).split(' '); const ticks = fields[19]; if (String(ticks) === String(processRecord.startTicks) && !['Z', 'X'].includes(fields[0])) throw new Error('本轮应用进程仍在执行，不接受虚假frozen标记。'); }
  }
  return { manifest, path, hash: createHash('sha256').update(readFileSync(path)).digest('hex') };
}
function writePrivate(path, value) { safePath(path); writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); }

export async function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log('node scripts/ops-restore.mjs --owner=<UUID> --run-manifest=.local/ops/runs/<runId>/run.json [--target=test] [--implementation=reference] [--database=researchdesk_ops_restore_<newid>]\n仅本轮冻结合成owner；创建新另库及私有备份，拒绝覆盖，不恢复用户sessions/passwords，不续调度。'); return; }
  const scope = parseArguments(args), runManifest = checkedManifest(scope); verifyCluster();
  if (run('postgres', ['--version']).trim() !== 'postgres (PostgreSQL) 18.6') throw new Error('只接受本仓库PG18.6。');
  const backendConfig = parseEnv(privateFile(resolve(root, 'environments/backend/.env.test')));
  const aiConfig = parseEnv(privateFile(resolve(root, 'environments/ai/.env.test')));
  if (backendConfig.BACKEND_ENV !== 'test' || aiConfig.AI_ENV !== 'test' || aiConfig.AI_PROJECT !== 'fullstack-ai/researchdesk/ai/v1') throw new Error('来源私有环境marker不符。');
  const appDsn = fixedSourceDsn(backendConfig.DATABASE_URL, 'researchdesk_test_app');
  const checkpointDsn = fixedSourceDsn(aiConfig[`AI_CHECKPOINT_DSN_${scope.implementation.toUpperCase()}`], `researchdesk_test_ai_${scope.implementation}`);
  const backendRoot = resolve(root, 'projects/researchdesk/backend');
  const helperPath = resolve(backendRoot, 'dist/src/ops/restore/read-only.js'); safePath(helperPath);
  if (!existsSync(helperPath)) throw new Error('缺少编译后的只读repository恢复检查；先执行backend build，不自动降级SQL冒充repository。');
  const { Pool, Client } = createRequire(resolve(backendRoot, 'package.json'))('pg');
  const admin = new Client({ host: socket, port: 15433, user: adminUser, database: sourceDatabase, ssl: false, connectionTimeoutMillis: 3000, options: '-c statement_timeout=30000 -c timezone=UTC' });
  const start = performance.now(); let frozen = false, created = false, verified = false, archiveDirectory;
  try {
    await admin.connect();
    const identity = (await admin.query("SELECT current_database() AS db,current_user AS role,(SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS superuser")).rows[0];
    const marker = (await admin.query('SELECT project,target,version FROM backend_meta.environment')).rows;
    if (identity.db !== sourceDatabase || identity.role !== adminUser || identity.superuser !== true || marker.length !== 1 || marker[0].project !== SOURCE_PROJECT || marker[0].target !== 'test' || marker[0].version !== 1) throw new Error('实际test库/peer管理员/数据库marker不符。');
    const history = (await admin.query('SELECT name,checksum FROM backend_meta.migrations ORDER BY name')).rows;
    if (history.length !== 4) throw new Error('必须具备完整0001–0004迁移历史。');
    for (const record of history) { if (!/^000[1-4]_[a-z_]+\.sql$/.test(record.name) || createHash('sha256').update(readFileSync(resolve(backendRoot, 'migrations', record.name))).digest('hex') !== record.checksum) throw new Error('历史迁移不存在/校验失败，拒绝恢复。'); }
    const extension = (await admin.query("SELECT extversion FROM pg_extension WHERE extname='vector'")).rows[0]; if (extension?.extversion !== '0.8.7') throw new Error('源pgvector版本不符合固定0.8.7。');
    if (sql('postgres', `SELECT count(*) FROM pg_database WHERE datname=${literal(scope.database)};`) !== '0' || sql('postgres', `SELECT count(*) FROM pg_roles WHERE rolname IN (${literal(scope.ownerRole)},${literal(scope.readerRole)});`) !== '0') throw new Error('目标库/角色已存在，拒绝覆盖或接管。');
    const backupRoot = resolve(root, '.local/ops/backups'); privateDirectory(backupRoot); archiveDirectory = mkdtempSync(resolve(backupRoot, `${scope.database}-`));
    const snapshot = await freeze(admin, scope, runManifest.manifest); frozen = true;
    const bundle = await sourceRows(admin, scope), summary = validateBundle(bundle, scope), rowHash = digest(bundle);
    const dump = resolve(archiveDirectory, 'schema.dump');
    run('pg_dump', [...connection(sourceDatabase), '--format=custom', '--compress=none', '--schema-only', '--schema=public', '--schema=ai_checkpoint_learner', '--schema=ai_checkpoint_reference', '--no-owner', '--no-privileges', '--no-comments', `--snapshot=${snapshot}`, '--file', dump]); chmodSync(dump, 0o600);
    const tocPath = resolve(archiveDirectory, 'restore.list'); writePrivate(tocPath, restoreToc(run('pg_restore', ['--list', dump])));
    writePrivate(resolve(archiveDirectory, 'synthetic-rows.json'), bundle);
    const manifest = { project: RESTORE_PROJECT, version: 1, sourceTarget: 'test', sourceOwner: scope.owner, implementation: scope.implementation, runId: runManifest.manifest.runId, runManifestHash: runManifest.hash, targetDatabase: scope.database, ownerRole: scope.ownerRole, readerRole: scope.readerRole, migrations: history, pgVersion: '18.6', pgvectorVersion: extension.extversion, createdAt: new Date().toISOString(), schemaSha256: createHash('sha256').update(readFileSync(dump)).digest('hex'), sanitizedRowsHash: rowHash, consistency: 'owner-FOR-UPDATE-and-thread-advisory-lock-exported-snapshot', passwordHashesExported: 0, sessionRowsExported: 0, automaticResume: false, ...summary };
    writePrivate(resolve(archiveDirectory, 'manifest.json'), manifest);
    // Only a NEW uniquely named database is mutated. Original roles and databases remain untouched.
    sql('postgres', `CREATE ROLE ${scope.ownerRole} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; COMMENT ON ROLE ${scope.ownerRole} IS ${literal(RESTORE_PROJECT)};`);
    sql('postgres', `CREATE DATABASE ${scope.database} OWNER ${scope.ownerRole} TEMPLATE template0;`); created = true;
    const readerPassword = randomBytes(24).toString('hex');
    sql('postgres', `CREATE ROLE ${scope.readerRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${literal(readerPassword)}; COMMENT ON ROLE ${scope.readerRole} IS ${literal(RESTORE_PROJECT)};`);
    sql(scope.database, `REVOKE ALL ON DATABASE ${scope.database} FROM PUBLIC; DROP SCHEMA public; CREATE SCHEMA public AUTHORIZATION ${scope.ownerRole}; REVOKE CREATE ON SCHEMA public FROM PUBLIC; CREATE EXTENSION vector WITH SCHEMA public VERSION '0.8.7'; CREATE SCHEMA ops_restore_meta; CREATE TABLE ops_restore_meta.environment(project text PRIMARY KEY,source_target text NOT NULL,source_owner uuid NOT NULL,implementation text NOT NULL,target_database text NOT NULL,version integer NOT NULL); INSERT INTO ops_restore_meta.environment VALUES(${literal(RESTORE_PROJECT)},'test',${literal(scope.owner)},${literal(scope.implementation)},${literal(scope.database)},1); CREATE TABLE ops_restore_meta.migrations(name text PRIMARY KEY,checksum text NOT NULL);`);
    const restoreArgs = [...connection(scope.database), '--exit-on-error', '--no-owner', '--no-privileges', '--role', scope.ownerRole, '--use-list', tocPath];
    run('pg_restore', [...restoreArgs, '--section=pre-data', dump]);
    sql(scope.database, `SET ROLE ${scope.ownerRole}; BEGIN; SET CONSTRAINTS ALL DEFERRED; ${rowsSql(bundle)} COMMIT;`);
    run('pg_restore', [...restoreArgs, '--section=post-data', dump]);
    sql(scope.database, `INSERT INTO ops_restore_meta.migrations VALUES ${history.map(r => `(${literal(r.name)},${literal(r.checksum)})`).join(',')}; GRANT CONNECT ON DATABASE ${scope.database} TO ${scope.readerRole}; GRANT USAGE ON SCHEMA public,ai_checkpoint_learner,ai_checkpoint_reference,ops_restore_meta TO ${scope.readerRole}; GRANT SELECT ON ALL TABLES IN SCHEMA public,ai_checkpoint_learner,ai_checkpoint_reference,ops_restore_meta TO ${scope.readerRole}; ALTER ROLE ${scope.readerRole} IN DATABASE ${scope.database} SET search_path=public,pg_catalog; ALTER ROLE ${scope.readerRole} IN DATABASE ${scope.database} SET default_transaction_read_only=on;`);
    const credentialsDirectory = resolve(root, '.local/ops/restore-credentials'); privateDirectory(credentialsDirectory);
    const readerDsn = `postgresql://${scope.readerRole}:${readerPassword}@127.0.0.1:15433/${scope.database}`;
    writePrivate(resolve(credentialsDirectory, `${scope.database}.env`), `OPS_RESTORE_PROJECT=${RESTORE_PROJECT}\nOPS_RESTORE_READER_DSN=${readerDsn}\n`);
    const targetReader = new Client({ connectionString: readerDsn, connectionTimeoutMillis: 3000, options: '-c default_transaction_read_only=on -c timezone=UTC' });
    try {
      await targetReader.connect(); const restored = await sourceRows(targetReader, scope);
      if (!isDeepStrictEqual(bundle, restored)) throw new Error('完整合成业务/checkpoint/调用行恢复不一致。');
      const isolation = (await targetReader.query("SELECT current_database() AS database,current_user AS role,to_regclass('backend_meta.environment') IS NULL AS no_normal_marker,(SELECT count(*) FROM public.session) AS sessions,has_schema_privilege(current_user,'public','CREATE') AS ddl")).rows[0];
      if (isolation.database !== scope.database || isolation.role !== scope.readerRole || isolation.no_normal_marker !== true || Number(isolation.sessions) !== 0 || isolation.ddl) throw new Error('恢复身份/session/DDL隔离失败。');
      for (const schema of ['public', 'ai_checkpoint_learner', 'ai_checkpoint_reference', 'ops_restore_meta']) { if ((await targetReader.query("SELECT has_schema_privilege(current_user,$1,'CREATE') AS ddl", [schema])).rows[0].ddl) throw new Error('恢复reader具备schema DDL权限。'); }
      const tables = [...PUBLIC_TABLES.map(table => `public.${table}`), ...modes.flatMap(mode => CHECKPOINT_TABLES.map(table => `ai_checkpoint_${mode}.${table}`)), 'public.session', 'ops_restore_meta.environment', 'ops_restore_meta.migrations'];
      for (const table of tables) { const privileges = (await targetReader.query("SELECT has_table_privilege(current_user,$1,'INSERT') OR has_table_privilege(current_user,$1,'UPDATE') OR has_table_privilege(current_user,$1,'DELETE') OR has_table_privilege(current_user,$1,'TRUNCATE') AS writes", [table])).rows[0]; if (privileges.writes) throw new Error('恢复reader具备写/清空权限。'); }
    } finally { await targetReader.end(); }
    const pythonPrefix = resolve(root, '.local/ai/conda'); safePath(pythonPrefix);
    const python = realpathSync(resolve(pythonPrefix, 'bin/python'));
    if (python !== resolve(pythonPrefix, 'bin/python3.12')) throw new Error('拒绝AI Conda之外的Python解释器。');
    safePath(python); const aiMarker = privateFile(resolve(root, '.local/ai/.project')); if (aiMarker.trim() !== 'fullstack-ai/researchdesk/ai/v1') throw new Error('AI Conda安装marker不符。');
    (await import('../environments/ai/native-ai-control.mjs')).environmentCheck();
    const pythonResult = spawnSync(python, [resolve(root, 'environments/ops/restore-checkpoints.py')], { input: JSON.stringify({ implementation: scope.implementation, threads: summary.threads, waitingThreads: summary.waitingThreads, taskIds: bundle.public.ai_tasks.map(t => t.id) }), encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', OPS_SOURCE_CHECKPOINT_DSN: checkpointDsn, OPS_RESTORE_READER_DSN: readerDsn } });
    if (pythonResult.error || pythonResult.status !== 0) throw new Error('实际PostgresSaver读取interrupt/消费账本比较失败，私有详情未公开。');
    const checkpointReport = JSON.parse(pythonResult.stdout);
    const inspect = (await import(pathToFileURL(helperPath).href)).inspectRepositories;
    const sourcePool = new Pool({ connectionString: appDsn, max: 1, connectionTimeoutMillis: 3000, options: '-c default_transaction_read_only=on -c timezone=UTC' });
    const restorePool = new Pool({ connectionString: readerDsn, max: 1, connectionTimeoutMillis: 3000, options: '-c default_transaction_read_only=on -c timezone=UTC' });
    try { const before = await inspect(sourcePool, scope.owner, scope.implementation), after = await inspect(restorePool, scope.owner, scope.implementation); if (!isDeepStrictEqual(before, after)) throw new Error('应用Repository只读响应与来源不同。'); }
    finally { await Promise.all([sourcePool.end(), restorePool.end()]); }
    if (digest(await sourceRows(admin, scope)) !== rowHash || createHash('sha256').update(readFileSync(runManifest.path)).digest('hex') !== runManifest.hash) throw new Error('静止窗口内源fixture或run manifest发生变化。');
    await admin.query('ROLLBACK'); frozen = false;
    const report = { ...manifest, ...checkpointReport, passed: true, fullRowsEqual: true, repositoryReadOnlyEqual: true, readerWritePrivileges: false, originalSourceRowsUnchanged: true, originalDevAccessed: false, elapsedMs: Math.round(performance.now() - start), retention: 'new restore database and private archive retained; no cleanup/automatic-resume' };
    writePrivate(resolve(archiveDirectory, 'verification.json'), report); verified = true;
    console.log(JSON.stringify({ project: RESTORE_PROJECT, targetDatabase: scope.database, backupDirectory: archiveDirectory, passed: true, publicCounts: summary.publicCounts, checkpointCounts: summary.checkpointCounts, ...checkpointReport, repositoryReadOnlyEqual: true, originalSourceRowsUnchanged: true, sessionRowsExported: 0, passwordHashesExported: 0, elapsedMs: report.elapsedMs }, null, 2));
    return report;
  } finally {
    if (frozen) await admin.query('ROLLBACK').catch(() => {}); await admin.end().catch(() => {});
    if (!verified && (created || archiveDirectory)) console.error('恢复未通过；只保留本轮新目标/私有归档供诊断，未覆盖或删除源test/dev数据。');
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2)).catch(() => { console.error('OPS合成另库恢复失败；请检查明确目标/冻结manifest/权限/固定依赖，未输出私有SQL或凭据。'); process.exitCode = 1; });
