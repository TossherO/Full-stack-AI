import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv, isDeepStrictEqual } from 'node:util';
import { validateSourceConfig } from './data-backup-restore.mjs';
import { safePath } from '../environments/data/native-redis-control.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'projects/researchdesk/backend/package.json'));
const { Client } = require('pg');
const labs = resolve(root, 'labs/data');
const project = 'fullstack-ai/researchdesk';

export function parseArguments(args) {
  if (args.length !== 6 || args[0] !== '--target' || args[1] !== 'test' || args[2] !== '--mode'
    || !['learner', 'reference'].includes(args[3]) || args[4] !== '--lab' || !['sql', 'indexes'].includes(args[5])) {
    throw new Error('用法：node scripts/data-sql-labs.mjs --target test --mode learner|reference --lab sql|indexes；拒绝dev/缺省目标。');
  }
  return { target: 'test', mode: args[3], lab: args[5] };
}

export function selectOnly(sql) {
  if (typeof sql !== 'string' || sql.length > 8000 || !/^\s*(SELECT|WITH)\b/i.test(sql)
    || /;\s*\S/.test(sql) || /\b(?:public|backend_meta|data_restore_meta)\s*\./i.test(sql)) throw new Error('查询必须是有界单条SELECT/WITH，不能访问业务schema。');
  for (const match of sql.matchAll(/\b(?:FROM|JOIN)\s+([A-Za-z_][A-Za-z_0-9]*)\s*\./gi)) {
    if (match[1] !== 'pg_temp') throw new Error('只允许本client隔离的TEMP教学关系。');
  }
  return sql;
}

async function checkedClient(runId) {
  const path = resolve(root, 'environments/backend/.env.test'); safePath(path);
  if (!existsSync(path) || !lstatSync(path).isFile() || (lstatSync(path).mode & 0o077)) throw new Error('需要600权限专用test配置。');
  const values = parseEnv(readFileSync(path, 'utf8')); validateSourceConfig(values);
  const cluster = resolve(root, '.local/backend/clusters/test'); safePath(cluster);
  if (readFileSync(resolve(cluster, '.project'), 'utf8').trim() !== `${project}/test/v1`) throw new Error('test cluster标记不符。');
  const client = new Client({ connectionString: values.MIGRATION_DATABASE_URL, connectionTimeoutMillis: 1500,
    statement_timeout: 30_000, lock_timeout: 1000, query_timeout: 35_000, idle_in_transaction_session_timeout: 5000,
    application_name: `researchdesk-data-lab-${runId}` });
  client.on('error', () => { /* 记录里不输出数据库原始配置或错误。 */ });
  try {
    await client.connect();
    const found = (await client.query(`SELECT current_database() AS database,current_user AS role,pg_backend_pid() AS pid`)).rows[0];
    if (found.database !== 'researchdesk_test' || found.role !== 'researchdesk_test_migrator') throw new Error('实际数据库/角色不是专用test迁移角色。');
    const marker = await client.query('SELECT project,target,version FROM backend_meta.environment');
    if (marker.rowCount !== 1 || marker.rows[0].project !== project || marker.rows[0].target !== 'test' || marker.rows[0].version !== 1) throw new Error('实际数据库环境marker不符。');
    await client.query(`SET TIME ZONE 'UTC'; SET search_path=pg_temp,pg_catalog;`);
    return { client, pid: found.pid };
  } catch (cause) { await client.end().catch(() => {}); throw cause; }
}

async function readQuery(client, sql, values = []) {
  selectOnly(sql);
  await client.query('BEGIN READ ONLY');
  try {
    const result = await client.query(sql, values);
    await client.query('ROLLBACK');
    return result.rows;
  } catch (cause) { await client.query('ROLLBACK').catch(() => {}); throw cause; }
}

async function assertConstraints(client) {
  const attempts = [
    ['duplicate-document-id', "INSERT INTO lab_documents(id,owner_id,title,created_at) VALUES(1,1,'duplicate',now())", '23505'],
    ['missing-document', "INSERT INTO lab_notes VALUES(999,999,'fake')", '23503'],
    ['zero-version', "INSERT INTO lab_documents(id,owner_id,title,created_at,version) VALUES(999,1,'fake',now(),0)", '23514'],
    ['invalid-task-status', "INSERT INTO lab_tasks VALUES(999,1,'unknown')", '23514'],
  ];
  const observations = [];
  await client.query('BEGIN');
  try {
    for (const [id, sql, expected] of attempts) {
      await client.query('SAVEPOINT data_constraint');
      let actual;
      try { await client.query(sql); } catch (cause) { actual = cause.code; }
      await client.query('ROLLBACK TO SAVEPOINT data_constraint');
      if (actual !== expected) throw new Error(`约束反例${id}未得到规定SQLSTATE。`);
      observations.push({ id, sqlState: actual, passed: true });
    }
    await client.query('ROLLBACK');
  } catch (cause) { await client.query('ROLLBACK').catch(() => {}); throw cause; }
  return observations;
}

async function sqlLab(client, mode) {
  const folder = resolve(labs, '01-sql-and-constraints');
  await client.query(readFileSync(resolve(folder, 'fixture.sql'), 'utf8'));
  // 只按显式mode导入一侧，learner没有solution兜底。
  const { queries } = await import(pathToFileURL(resolve(folder, mode === 'reference' ? 'solution/queries.mjs' : 'starter/queries.mjs')).href);
  const expected = JSON.parse(readFileSync(resolve(folder, 'expected.json'), 'utf8'));
  if (queries.length !== 8 || new Set(queries.map((entry) => entry.id)).size !== 8) throw new Error('D1必须保留8个独立查询合同。');
  const reports = [];
  for (const item of queries) {
    try {
      const sql = item.sql();
      const rows = await readQuery(client, sql, item.values);
      if (!isDeepStrictEqual(rows, expected[item.id])) throw new Error('查询结果与预测合同不同。');
      reports.push({ id: item.id, passed: true, rowCount: rows.length });
    } catch { reports.push({ id: item.id, passed: false, reason: mode === 'learner' ? 'TODO或SQL未满足合同' : '参考SQL未满足合同' }); }
  }
  const constraints = await assertConstraints(client);
  return { queries: reports, constraints, passed: reports.every((entry) => entry.passed) };
}

function flattenPlan(plan, output = []) {
  output.push({ node: plan['Node Type'], relation: plan['Relation Name'] ?? null, index: plan['Index Name'] ?? null,
    estimatedRows: plan['Plan Rows'], actualRows: plan['Actual Rows'], loops: plan['Actual Loops'],
    removedByFilter: plan['Rows Removed by Filter'] ?? 0,
    sharedHitBlocks: plan['Shared Hit Blocks'] ?? 0, sharedReadBlocks: plan['Shared Read Blocks'] ?? 0,
    localHitBlocks: plan['Local Hit Blocks'] ?? 0, localReadBlocks: plan['Local Read Blocks'] ?? 0 });
  for (const child of plan.Plans ?? []) flattenPlan(child, output);
  return output;
}

export function assertIndexDefinitions(indexDefs) {
  const recent = indexDefs.find((entry) => entry.indexname === 'lab_recent_documents')?.indexdef;
  const due = indexDefs.find((entry) => entry.indexname === 'lab_due_dispatch')?.indexdef;
  if (!recent || !/\(owner_id,\s*created_at DESC,\s*id DESC\)/.test(recent)
    || !due || !/\(next_dispatch_at,\s*id\)/.test(due) || !/WHERE.*state\s*=\s*'pending'/.test(due)) {
    throw new Error('TODO D2：两个索引的列顺序/排序/partial条件尚未满足合同。');
  }
}

async function indexLab(client, mode, runId, pid) {
  const folder = resolve(labs, '02-indexes-and-pagination');
  await client.query(readFileSync(resolve(folder, 'fixture.sql'), 'utf8'));
  const { queries } = await import(pathToFileURL(resolve(folder, 'queries.mjs')).href);
  const counts = (await client.query('SELECT (SELECT count(*)::int FROM lab_index_documents) AS documents,(SELECT count(*)::int FROM lab_index_tasks) AS tasks')).rows[0];
  if (counts.documents !== 50000 || counts.tasks !== 50000) throw new Error('索引夹具必须各50000条。');
  const runExplain = async (item) => {
    selectOnly(item.sql);
    await client.query('BEGIN READ ONLY');
    try {
      const raw = (await client.query(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ${item.sql}`, item.values)).rows[0]['QUERY PLAN'][0];
      await client.query('ROLLBACK');
      return { raw, nodes: flattenPlan(raw.Plan), planningMs: raw['Planning Time'], executionMs: raw['Execution Time'] };
    } catch (cause) { await client.query('ROLLBACK').catch(() => {}); throw cause; }
  };
  const before = {};
  for (const item of queries) before[item.id] = { rows: await readQuery(client, item.sql, item.values), plan: await runExplain(item) };
  await client.query(readFileSync(resolve(folder, mode === 'reference' ? 'solution/indexes.sql' : 'starter/indexes.sql'), 'utf8'));
  const indexDefs = (await client.query(`SELECT indexname,indexdef FROM pg_indexes WHERE schemaname=(SELECT nspname FROM pg_namespace WHERE oid=pg_my_temp_schema()) ORDER BY indexname`)).rows;
  const required = ['lab_recent_documents', 'lab_due_dispatch'];
  if (!required.every((name) => indexDefs.some((entry) => entry.indexname === name))) throw new Error('TODO D2：两个对应索引尚未实现；不会用未改变的执行计划冒充通过。');
  assertIndexDefinitions(indexDefs);
  const after = {};
  for (const item of queries) {
    after[item.id] = { rows: await readQuery(client, item.sql, item.values), plan: await runExplain(item) };
    if (!isDeepStrictEqual(before[item.id].rows, after[item.id].rows)) throw new Error('索引前后结果不同。');
  }
  const sizes = (await client.query(`SELECT c.relname AS name,pg_relation_size(c.oid)::int AS bytes FROM pg_class c WHERE c.relnamespace=pg_my_temp_schema() AND c.relkind IN ('r','i') ORDER BY c.relname`)).rows;
  const isolatedTempSchema = (await client.query('SELECT nspname FROM pg_namespace WHERE oid=pg_my_temp_schema()')).rows[0]?.nspname;
  const report = { runId, pid, isolatedTempSchema, target: 'test', mode, fixtureCounts: counts, indexDefinitions: indexDefs, relationSizes: sizes,
    before, after, sourceSha256: Object.fromEntries(['fixture.sql','queries.mjs','solution/indexes.sql'].map((file) => [file,createHash('sha256').update(readFileSync(resolve(folder,file))).digest('hex')])), passed: true };
  if (mode === 'reference') writePlans(report);
  return { passed: true, fixtureCounts: counts, queryIds: queries.map((entry) => entry.id), indexCount: required.length };
}

function writePlans(report) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(report.runId)) throw new Error('执行计划runId必须是本次UUID。');
  for (const name of ['.local', '.local/data', '.local/data/sql-labs']) {
    const directory = resolve(root, name); safePath(directory);
    if (!existsSync(directory)) mkdirSync(directory, { mode: 0o700 });
    const info = lstatSync(directory);
    if (!info.isDirectory() || info.uid !== process.getuid() || info.mode & 0o077) throw new Error('执行计划需要本仓库700权限私有目录。');
  }
  const privateDirectory = resolve(root, `.local/data/sql-labs/${report.runId}`); safePath(privateDirectory);
  // UUID运行目录必须全新，不覆盖旧报告，也不改其权限。
  mkdirSync(privateDirectory, { mode: 0o700 });
  const jsonPath = resolve(privateDirectory, 'query-plans.json'); safePath(jsonPath);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  const lines = ['# 索引与真实执行计划', '', `采集时间：${new Date().toISOString()}。只含固定合成夹具。`, '',
    `目标：researchdesk_test；显式reference模式；run \`${report.runId}\`；backend PID ${report.pid}；实际TEMP schema \`${report.isolatedTempSchema}\`。同一dedicated client建表与跑题，结束连接即移除；未reset test/dev。`, '',
    '规模：资料50000条、任务50000条；100个owner；时间戳含平局；任务约1/101为pending。建表后与索引后均ANALYZE。', '',
    '方法：同一连接运行只读SELECT的EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON)，索引前后输出完整比对。不是性能基准；后一次可能受缓存影响，不强制必须走索引。', '',
    '| 查询 | 阶段 | 执行ms | 规划ms | 节点 / 估算行 / 实际行 / loops |', '| --- | --- | --- | --- | --- |'];
  for (const id of report.after ? Object.keys(report.after) : []) {
    for (const stage of ['before','after']) {
      const plan = report[stage][id].plan;
      lines.push(`| ${id} | ${stage} | ${plan.executionMs} | ${plan.planningMs} | ${plan.nodes.map((node) => `${node.node}${node.index ? `(${node.index})` : ''} / ${node.estimatedRows} / ${node.actualRows} / ${node.loops}`).join('<br>')} |`);
    }
  }
  lines.push('', '## BUFFERS与过滤观察', '', '| 查询 | 阶段/节点 | shared hit/read | local hit/read | 过滤行 |', '| --- | --- | --- | --- | --- |');
  for (const id of Object.keys(report.after)) for (const stage of ['before','after']) for (const node of report[stage][id].plan.nodes) {
    lines.push(`| ${id} | ${stage}/${node.node} | ${node.sharedHitBlocks}/${node.sharedReadBlocks} | ${node.localHitBlocks}/${node.localReadBlocks} | ${node.removedByFilter} |`);
  }
  lines.push('', 'TEMP关系使用本地buffer，shared不代表全部I/O。父节点buffer可能包含子节点工作量，不能逐节点相加当总数。', '', '## 空间与取舍', '', '| 关系/索引 | bytes |', '| --- | --- |');
  for (const item of report.relationSizes) lines.push(`| ${item.name} | ${item.bytes} |`);
  lines.push('', '联合索引支持owner等值加时间/id顺序，减少排序与扫描；partial索引只覆盖pending，到期查询利用时间/id顺序。额外索引消耗上述空间，每次相关写入都需维护；任务状态进出pending会维护partial索引。不据本次单次时间声称缓存或索引一定更快。', '',
    '## 完整JSON和复现', '', '完整原始计划、行结果、DDL与文件SHA-256：[私有本次JSON](query-plans.json)。本次Markdown和JSON均保存在私有运行目录，不改写课程文档。', '',
    '```bash', 'node scripts/data-sql-labs.mjs --target test --mode reference --lab indexes', '```', '', '未运行：生产数据基准、并发写吞吐、冷磁盘对照、远程机器与MySQL实装。', '');
  const markdownPath = resolve(privateDirectory, 'query-plans.md'); safePath(markdownPath);
  writeFileSync(markdownPath, lines.join('\n'), { flag: 'wx', mode: 0o600 });
}

export async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('node scripts/data-sql-labs.mjs --target test --mode learner|reference --lab sql|indexes\n显式test专用迁移连接，独立client TEMP schema；8查询与约束反例/5万索引前后真实计划。默认不兜底reference，学员TODO故意失败。'); return;
  }
  const options = parseArguments(args), runId = randomUUID();
  const { client, pid } = await checkedClient(runId);
  try {
    const report = options.lab === 'sql' ? await sqlLab(client, options.mode) : await indexLab(client, options.mode, runId, pid);
    const tempSchema = (await client.query('SELECT nspname FROM pg_namespace WHERE oid=pg_my_temp_schema()')).rows[0]?.nspname;
    console.log(JSON.stringify({ runId, target: 'test', mode: options.mode, lab: options.lab, backendPid: pid, isolatedTempSchema: tempSchema, ...report }, null, 2));
    if (!report.passed) process.exitCode = 1;
  } finally { await client.end(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch((cause) => { console.error(cause instanceof Error && /^(用法|查询必须|只允许|TODO D2|实际数据库|实际数据库环境|需要600|test cluster)/.test(cause.message) ? cause.message : 'SQL实验未通过；检查专用test环境和练习合同，未打印原始SQL/连接串。'); process.exitCode = 1; });
}
