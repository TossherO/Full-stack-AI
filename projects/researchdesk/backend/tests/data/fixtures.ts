import type { Pool } from 'pg';
import { idSchema } from '../../src/contracts/index.js';
import { assertTestDatabase, databaseStatus } from '../../src/infrastructure/migrations.js';

/** Setup is explicit elsewhere; tests never migrate or reset the shared test DB. */
export async function assertReadyTestDatabase(pool: Pool) {
  await assertTestDatabase(pool);
  const status = await databaseStatus(pool);
  if (status.role !== 'researchdesk_test_migrator' || status.pending.length)
    throw new Error('scoped测试需要已迁移的专用test环境；不自动迁移/reset');
}
export function rememberSession(headers: Record<string, unknown>, sessions: Set<string>) {
  const values = headers['set-cookie'];
  for (const raw of Array.isArray(values) ? values : typeof values === 'string' ? [values] : []) {
    if (typeof raw !== 'string') continue;
    const match = /^researchdesk(?:\.reference)?\.sid=([^;]+)/.exec(raw);
    if (!match) continue;
    let signed: string;
    try { signed = decodeURIComponent(match[1]!); } catch { continue; }
    const sid = /^s:([A-Za-z0-9_-]{16,100})\./.exec(signed)?.[1];
    if (sid) sessions.add(sid);
  }
}
export async function cleanupDataFixtures(pool: Pool, owners: string[], sessions: Set<string> = new Set(), removeUsers = true) {
  if (!owners.length || owners.length > 10 || owners.some(owner => !idSchema.safeParse(owner).success)
    || [...sessions].some(sid => !/^[A-Za-z0-9_-]{16,100}$/.test(sid))) throw new Error('只允许本批明确UUID/SID的测试清理');
  await assertReadyTestDatabase(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("DELETE FROM session WHERE sess->'passport'->>'user'=ANY($1::text[]) OR sid=ANY($2::text[])", [owners, [...sessions]]);
    await client.query('DELETE FROM data_requests WHERE owner_id=ANY($1::uuid[])', [owners]);
    await client.query('DELETE FROM processing_results WHERE task_id IN (SELECT id FROM processing_tasks WHERE owner_id=ANY($1::uuid[]))', [owners]);
    await client.query('DELETE FROM processing_tasks WHERE owner_id=ANY($1::uuid[])', [owners]);
    await client.query('DELETE FROM notes WHERE document_id IN (SELECT id FROM documents WHERE owner_id=ANY($1::uuid[]))', [owners]);
    await client.query('DELETE FROM documents WHERE owner_id=ANY($1::uuid[])', [owners]);
    if (removeUsers) await client.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [owners]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
