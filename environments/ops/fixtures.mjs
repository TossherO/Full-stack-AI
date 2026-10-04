import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { root, moduleAt, backendConfig, privateFile, uuidPattern, digest } from './lib.mjs';

export async function pools() {
  const { createPool } = await moduleAt('infrastructure/database.js');
  const cfg = backendConfig('test');
  const path = privateFile(resolve(root, 'environments/ai/.setup.test'));
  const setup = parseEnv(readFileSync(path, 'utf8'));
  if (setup.AI_ENV !== 'test' || setup.AI_PROJECT !== 'fullstack-ai/researchdesk/ai/v1') throw new Error('SETUP_MARKER');
  const url = new URL(setup.AI_SETUP_DSN_REFERENCE);
  if (url.hostname !== '127.0.0.1' || url.port !== '15433' || url.pathname !== '/researchdesk_test' || decodeURIComponent(url.username) !== 'researchdesk_test_ai_reference_setup') throw new Error('SETUP_ROLE');
  return { admin: createPool(cfg.MIGRATION_DATABASE_URL), app: createPool(cfg.DATABASE_URL), setup: createPool(setup.AI_SETUP_DSN_REFERENCE) };
}
export async function snapshot(pool, owners) {
  if (owners.some(o => !uuidPattern.test(o))) throw new Error('OWNER_UUID');
  const filters = {
    users: 'NOT (id=ANY($1::uuid[]))', documents: 'NOT (owner_id=ANY($1::uuid[]))',
    notes: 'document_id IN (SELECT id FROM documents WHERE NOT (owner_id=ANY($1::uuid[])))',
    session: "NOT(coalesce(sess->'passport'->>'user','')=ANY($1::text[]))",
    processing_tasks: 'NOT (owner_id=ANY($1::uuid[]))',
    processing_results: 'task_id IN (SELECT id FROM processing_tasks WHERE NOT (owner_id=ANY($1::uuid[])))',
    data_requests: 'NOT (owner_id=ANY($1::uuid[]))',
    ai_tasks: 'NOT (owner_id=ANY($1::uuid[]))', ai_source_versions: 'NOT (owner_id=ANY($1::uuid[]))',
    ai_chunks: 'source_version_id IN (SELECT id FROM ai_source_versions WHERE NOT(owner_id=ANY($1::uuid[])))',
    ai_task_sources: 'task_id IN (SELECT id FROM ai_tasks WHERE NOT(owner_id=ANY($1::uuid[])))',
    ai_requests: 'NOT (owner_id=ANY($1::uuid[]))', ai_results: 'task_id IN (SELECT id FROM ai_tasks WHERE NOT(owner_id=ANY($1::uuid[])))',
    ai_approvals: 'NOT (owner_id=ANY($1::uuid[]))', ai_document_flags: 'NOT (owner_id=ANY($1::uuid[]))',
    ai_call_reservations: 'task_id IN (SELECT id FROM ai_tasks WHERE NOT(owner_id=ANY($1::uuid[])))',
  };
  const result = {};
  for (const [table, filter] of Object.entries(filters)) {
    const rows = await pool.query(`SELECT coalesce(jsonb_agg(row ORDER BY row::text),'[]') value FROM (SELECT to_jsonb(t) row FROM public.${table} t WHERE ${filter}) s`, [owners]);
    const value = rows.rows[0].value;
    result[table] = { count: value.length, hash: digest(JSON.stringify(value)) };
  }
  return result; // Never publish these hashes or original row content.
}
export async function assertFixtureDatabase() {
  const connections = await pools();
  try {
    const { assertTestDatabase, databaseStatus } = await moduleAt('infrastructure/migrations.js');
    await assertTestDatabase(connections.admin); const status = await databaseStatus(connections.admin);
    if (status.target !== 'test' || status.role !== 'researchdesk_test_migrator' || status.pending.length) throw new Error('FIXTURE_DB_NOT_READY');
  } finally { await Promise.all(Object.values(connections).map(p => p.end())); }
}
export async function createFixture(runId, releaseId, mode) {
  if (mode !== 'reference') throw new Error('FIXTURE_REFERENCE_REQUIRED');
  const { hashPassword } = await moduleAt('infrastructure/password.js');
  const { assertTestDatabase } = await moduleAt('infrastructure/migrations.js');
  const connections = await pools(); const owners = [randomUUID(), randomUUID()];
  try {
    await assertTestDatabase(connections.admin);
    const before = await snapshot(connections.admin, owners), prefix = `ops_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const password = `SyntheticOps-${randomUUID()}!`, hash = await hashPassword(password);
    const fixture = { owner: owners[0], owners, documents: [], marker: 'synthetic-ops-v1', accountPrefix: prefix, before };
    const descriptor = { schemaVersion: 1, target: 'test', mode, runId, releaseId, baseURL: 'http://127.0.0.1:4173', accounts: { alice: { username: `${prefix}_alice`, password }, bob: { username: `${prefix}_bob`, password } }, documents: { alice: [], bob: [] } };
    const client = await connections.admin.connect();
    try {
      await client.query('BEGIN');
      for (const [index, name] of ['alice', 'bob'].entries()) {
        await client.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3)', [owners[index], descriptor.accounts[name].username, hash]);
        for (let n = 0; n < (name === 'alice' ? 2 : 1); n++) {
          const id = randomUUID(), title = `OPS ${name} 合成资料 ${n + 1}`;
          const content = n === 0 ? '检索之前先过滤本人资料权限，再进行候选排序。原文😀\r\n保留换行与版本。' : '资料版本与审批建议绑定，不能删除原文。检索之前先过滤本人资料权限。';
          await client.query('INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5)', [id, owners[index], title, 'https://example.invalid/ops', content]);
          if (name === 'alice' && n === 0) await client.query('INSERT INTO notes(id,document_id,text) VALUES($1,$2,$3)', [randomUUID(), id, '本轮合成笔记：资料可恢复，审批不能重复执行。']);
          fixture.documents.push(id); descriptor.documents[name].push({ id, title, content, version: 1 });
        }
      }
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    return { fixture, descriptor };
  } finally { await Promise.all(Object.values(connections).map(p => p.end())); }
}
export async function cleanupFixture(record) {
  if (record.target !== 'test' || record.mode !== 'reference' || !record.frozen || record.fixture?.marker !== 'synthetic-ops-v1' || record.processes.some(p => !p.stopped)) throw new Error('FIXTURE_NOT_FROZEN');
  const { admin, app, setup } = await pools();
  try {
    const { assertTestDatabase, databaseStatus } = await moduleAt('infrastructure/migrations.js');
    await assertTestDatabase(admin); const status = await databaseStatus(admin);
    if (status.target !== 'test' || status.role !== 'researchdesk_test_migrator' || status.pending.length) throw new Error('FIXTURE_DB_NOT_READY');
    const owners = record.fixture.owners;
    const identities = await admin.query('SELECT id,username FROM users WHERE id=ANY($1::uuid[])', [owners]);
    if (identities.rows.some(u => !u.username.startsWith(record.fixture.accountPrefix + '_'))) throw new Error('FIXTURE_IDENTITY');
    const threads = (await admin.query('SELECT thread_id FROM ai_tasks WHERE owner_id=ANY($1::uuid[])', [owners])).rows.map(t => t.thread_id);
    const tasks = (await admin.query('SELECT id FROM ai_tasks WHERE owner_id=ANY($1::uuid[])', [owners])).rows.map(t => t.id);
    const ck = await setup.connect();
    try { await ck.query('BEGIN'); await ck.query('DELETE FROM ai_call_consumptions WHERE task_id=ANY($1::uuid[])', [tasks]);
      for (const table of ['checkpoint_writes', 'checkpoint_blobs', 'checkpoints']) await ck.query(`DELETE FROM ${table} WHERE thread_id=ANY($1::text[])`, [threads]);
      await ck.query('COMMIT');
    } catch (e) { await ck.query('ROLLBACK'); throw e; } finally { ck.release(); }
    const client = await admin.connect();
    try { await client.query('BEGIN');
      await client.query("DELETE FROM session WHERE sess->'passport'->>'user'=ANY($1::text[])", [owners]);
      // Explicit session IDs collected from this run's temporary browser contexts only.
      if (record.sessionIds?.length) await client.query('DELETE FROM session WHERE sid=ANY($1::text[]) AND (sess->\'passport\'->>\'user\' IS NULL OR sess->\'passport\'->>\'user\'=ANY($2::text[]))', [record.sessionIds, owners]);
      await client.query('DELETE FROM ai_document_flags WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('UPDATE ai_tasks SET resume_approval_id=NULL WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM ai_approvals WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM ai_tasks WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM processing_results WHERE task_id IN(SELECT id FROM processing_tasks WHERE owner_id=ANY($1::uuid[]))', [owners]);
      await client.query('DELETE FROM data_requests WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM processing_tasks WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM notes WHERE document_id IN(SELECT id FROM documents WHERE owner_id=ANY($1::uuid[]))', [owners]);
      await client.query('DELETE FROM documents WHERE owner_id=ANY($1::uuid[])', [owners]);
      await client.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    const after = await snapshot(admin, owners);
    if (JSON.stringify(after) !== JSON.stringify(record.fixture.before)) throw new Error('UNRELATED_DATA_CHANGED');
    return { fixtureRemoved: true, unrelatedDataPreserved: true };
  } finally { await Promise.all([admin.end(), app.end(), setup.end()]); }
}
