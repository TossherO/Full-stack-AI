import { createRequire } from 'node:module';
import { readFileSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv, isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { root, privateReport } from '../lib.mjs';
import { validateSourceConfig } from '../../../scripts/data-backup-restore.mjs';
import { safePath } from '../../../environments/data/native-redis-control.mjs';

export function argumentsOf(args) {
  if (args.length !== 2 || args[0] !== '--target=test' || !['--mode=learner', '--mode=reference'].includes(args[1])) throw new Error('EXPLICIT_TEST_MODE_REQUIRED');
  return { mode: args[1].slice(7), target: 'test' };
}
export function selectOnly(sql) {
  if (typeof sql !== 'string' || sql.length > 8000 || !/^\s*(SELECT|WITH)\b/i.test(sql) || /[;"`]/.test(sql) || /--|\/\*|\*\//.test(sql)
    || /\b(?:insert|update|delete|create|alter|drop|copy|call|do|set|reset|execute|grant|revoke|into|pg_[a-z_]+|public|backend_meta|dblink|lo_import|lo_export)\b/i.test(sql)
    || /\b[a-z_]\w*\s*\.\s*[a-z_]\w*/i.test(sql.replace(/\b(?:d|t|w|e)\s*\.\s*[a-z_]\w*/gi, 'column'))) throw new Error('READ_ONLY_TEACHING_SQL');
  for (const match of sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]\w*)/gi)) if (!['lab_documents','lab_tasks','lab_edges','ranked','walk'].includes(match[1].toLowerCase())) throw new Error('TEACHING_RELATION_ONLY');
  // Conservative teaching vocabulary, not a SQL parser or hostile-input security sandbox.
  const allowedCalls = new Set(['count','sum','avg','min','max','nullif','coalesce','row_number','rank','dense_rank','array_append','array_position','cardinality','any','filter','in','over','as','from','walk','cast']);
  for (const match of sql.matchAll(/\b([a-z_]\w*)\s*\(/gi)) if (!allowedCalls.has(match[1].toLowerCase())) throw new Error('TEACHING_FUNCTION_ONLY');
  return sql;
}
export async function runSql(mode) {
  if (!['learner','reference'].includes(mode)) throw new Error('MODE');
  const path = resolve(root, 'environments/backend/.env.test'); safePath(path);
  if (!lstatSync(path).isFile() || lstatSync(path).uid !== process.getuid() || lstatSync(path).mode & 0o077) throw new Error('PRIVATE_TEST_CONFIG');
  const env = parseEnv(readFileSync(path, 'utf8')); validateSourceConfig(env);
  const cluster = resolve(root, '.local/backend/clusters/test'); safePath(cluster);
  if (readFileSync(resolve(cluster, '.project'), 'utf8').trim() !== 'fullstack-ai/researchdesk/test/v1') throw new Error('CLUSTER_MARKER');
  const require = createRequire(resolve(root, 'projects/researchdesk/backend/package.json'));
  const { Client } = require('pg');
  const client = new Client({ connectionString: env.MIGRATION_DATABASE_URL, connectionTimeoutMillis: 1500, statement_timeout: 1500, lock_timeout: 500, query_timeout: 2500, idle_in_transaction_session_timeout: 5000, application_name: 'researchdesk-capstone-sql' });
  client.on('error', () => {});
  const runId = `sql-${randomUUID()}`, report = { schemaVersion: 1, runId, target: 'test', mode, passed: false, realPostgres: false, intendedScope: 'trusted-temp-teaching-relations', businessTableAccessMonitoring: 'not-instrumented', notHostileSqlSandbox: true, queries: [], cleanup: 'pending' };
  let connected = false;
  try {
    await client.connect(); connected = true;
    const identity = (await client.query('SELECT current_database() AS database,current_user AS role')).rows[0];
    if (identity.database !== 'researchdesk_test' || identity.role !== 'researchdesk_test_migrator') throw new Error('DATABASE_IDENTITY');
    const marker = (await client.query('SELECT project,target,version FROM backend_meta.environment')).rows;
    if (marker.length !== 1 || marker[0].project !== 'fullstack-ai/researchdesk' || marker[0].target !== 'test' || marker[0].version !== 1) throw new Error('DATABASE_MARKER');
    const privileges = (await client.query('SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')).rows[0];
    if (privileges.rolsuper || privileges.rolcreatedb || privileges.rolcreaterole) throw new Error('DATABASE_PRIVILEGE');
    await client.query('SET TIME ZONE \'UTC\'; SET search_path=pg_temp,pg_catalog');
    await client.query(readFileSync(resolve(root, 'labs/capstone/exercises/fixture.sql'), 'utf8'));
    const expected = JSON.parse(readFileSync(resolve(root, 'labs/capstone/exercises/expected.json'), 'utf8'));
    const { queries } = await import(pathToFileURL(resolve(root, `labs/capstone/exercises/${mode === 'reference' ? 'reference' : 'starter'}/queries.mjs`)).href);
    if (queries.length !== 4 || new Set(queries.map(value => value.id)).size !== 4) throw new Error('QUERY_CONTRACT');
    report.realPostgres = true; report.serverVersion = (await client.query('SHOW server_version')).rows[0].server_version;
    for (const query of queries) {
      let inTransaction = false;
      try {
        const sql = selectOnly(query.sql());
        await client.query('BEGIN READ ONLY'); inTransaction = true;
        const result = await client.query(sql, query.values);
        if (!isDeepStrictEqual(result.rows, expected[query.id])) throw new Error('RESULT_MISMATCH');
        report.queries.push({ id: query.id, passed: true, rows: result.rowCount });
      } catch { report.queries.push({ id: query.id, passed: false, reason: mode === 'learner' ? 'TODO-or-contract-not-met' : 'reference-contract-not-met' }); }
      finally { if (inTransaction) await client.query('ROLLBACK'); }
    }
    // 真PG反例只证明非TEMP DDL阻断，不声称此既有迁移角色是只读沙箱。
    // PostgreSQL允许readonly事务写TEMP，因此不能用TEMP UPDATE冒充该边界证明。
    await client.query('BEGIN READ ONLY');
    let rejected = false;
    try { await client.query('CREATE TABLE public.capstone_forbidden_test(id int)'); }
    catch (error) { rejected = error.code === '25006'; }
    finally { await client.query('ROLLBACK'); }
    if (!rejected) throw new Error('READ_ONLY_BOUNDARY_NOT_PROVEN');
    report.readOnlyDdlNegative = true; report.passed = report.queries.every(query => query.passed);
    return report;
  } finally {
    if (connected) await client.end(); else await client.end().catch(() => {});
    report.cleanup = 'connection-closed-temp-relations-discarded';
    report.report = privateReport(`${runId}.json`, report);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const { mode } = argumentsOf(process.argv.slice(2)); const report = await runSql(mode); console.info(JSON.stringify(report)); if (!report.passed) process.exitCode = 1; }
  catch { console.error('CAPSTONE_SQL_FAILED；不输出私有配置，不重置业务数据。'); process.exitCode = 1; }
}
