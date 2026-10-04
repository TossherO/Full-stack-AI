import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { backendProjectRoot } from './roots.js';
export { backendProjectRoot } from './roots.js';
import type { Pool, PoolClient } from 'pg';
import { hashPassword } from './password.js';

export type DatabaseTarget = 'dev' | 'test';
const PROJECT = 'fullstack-ai/researchdesk';
const migrationDirectory = pathToFileURL(`${resolve(backendProjectRoot(), 'migrations')}/`);
const ROLE = /^researchdesk_(dev|test)_(app|migrator)$/;

function connectionTarget(pool: Pool): { target: DatabaseTarget; role: string } {
  const value = pool.options.connectionString;
  if (typeof value !== 'string') throw new Error('数据库工具需要显式连接串，不采用环境变量回退。');
  const url = new URL(value);
  const role = decodeURIComponent(url.username);
  const match = ROLE.exec(role);
  if (!match || !['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || url.search || url.hash) {
    throw new Error('数据库工具只接受本项目 loopback 专用角色。');
  }
  const target = match[1] as DatabaseTarget;
  if (Number(url.port) !== (target === 'dev' ? 15432 : 15433) || url.pathname !== `/researchdesk_${target}`) {
    throw new Error('数据库工具目标的角色/端口/数据库不一致。');
  }
  return { target, role };
}

async function assertMarker(client: PoolClient, expected: { target: DatabaseTarget; role: string }): Promise<void> {
  const identity = await client.query<{ database: string; role: string }>('SELECT current_database() AS database, current_user AS role');
  if (identity.rows[0]?.database !== `researchdesk_${expected.target}` || identity.rows[0]?.role !== expected.role) {
    throw new Error('实际数据库或当前角色不匹配，拒绝修改。');
  }
  const marker = await client.query<{ project: string; target: string; version: number }>('SELECT project,target,version FROM backend_meta.environment');
  if (marker.rowCount !== 1 || marker.rows[0]?.project !== PROJECT || marker.rows[0]?.target !== expected.target || marker.rows[0]?.version !== 1) {
    throw new Error('数据库内环境标记不匹配，拒绝修改或清理。');
  }
}

async function checkedClient(pool: Pool): Promise<{ client: PoolClient; expected: { target: DatabaseTarget; role: string } }> {
  const expected = connectionTarget(pool);
  const client = await pool.connect();
  try { await assertMarker(client, expected); return { client, expected }; }
  catch (cause) { client.release(true); throw cause; }
}

async function migrationFiles(): Promise<{ name: string; sql: string; checksum: string }[]> {
  const names = (await readdir(migrationDirectory)).filter((name) => /^\d{4}_[a-z_]+\.sql$/.test(name)).sort();
  if (!names.length) throw new Error('迁移文件缺失。');
  if (new Set(names.map((name) => name.slice(0, 4))).size !== names.length) throw new Error('迁移版本号重复，拒绝执行。');
  return Promise.all(names.map(async (name) => {
    const sql = await readFile(new URL(name, migrationDirectory), 'utf8');
    return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }));
}

async function verifiedHistory(client: PoolClient) {
  const files = await migrationFiles();
  const applied = await client.query<{ name: string; checksum: string }>('SELECT name,checksum FROM backend_meta.migrations ORDER BY name');
  for (const record of applied.rows) {
    const file = files.find((entry) => entry.name === record.name);
    if (!file || record.checksum !== file.checksum) throw new Error(`已应用迁移缺失或被修改：${record.name}`);
  }
  if (applied.rows.some((record, index) => files[index]?.name !== record.name)) {
    throw new Error('已应用迁移不是当前迁移序列的完整前缀；拒绝补插历史版本。');
  }
  const appliedNames = new Set(applied.rows.map((record) => record.name));
  return { files, applied: applied.rows, pending: files.filter((file) => !appliedNames.has(file.name)) };
}

export async function databaseStatus(pool: Pool) {
  const { client, expected } = await checkedClient(pool);
  try {
    const history = await verifiedHistory(client);
    return { target: expected.target, database: `researchdesk_${expected.target}`, role: expected.role,
      applied: history.applied.map((entry) => entry.name), pending: history.pending.map((entry) => entry.name) };
  } finally { client.release(); }
}

export async function migrateDatabase(pool: Pool): Promise<void> {
  const { client, expected } = await checkedClient(pool);
  let locked = false;
  let destroy = false;
  try {
    if (!expected.role.endsWith('_migrator')) throw new Error('迁移必须使用专用迁移角色。');
    const lock = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(684112301) AS locked');
    locked = lock.rows[0]?.locked === true;
    if (!locked) throw new Error('另一迁移正在运行，停止本次操作。');
    const history = await verifiedHistory(client);
    for (const file of history.pending) {
      await client.query('BEGIN');
      try {
        await client.query(file.sql);
        await client.query('INSERT INTO backend_meta.migrations(name,checksum) VALUES($1,$2)', [file.name, file.checksum]);
        await client.query('COMMIT');
      } catch (cause) {
        try { await client.query('ROLLBACK'); } catch { destroy = true; }
        throw cause;
      }
    }
    // 权限属于可重验的运行合同，不修改已经应用的 SQL 文件/摘要。
    // 即使没有新迁移，重跑仍撤销历史过宽授权，然后应用固定白名单。
    const appRole = `researchdesk_${expected.target}_app`;
    await client.query('BEGIN');
    try {
      await client.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM ${appRole}`);
      await client.query(`GRANT SELECT ON public.users TO ${appRole}`);
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents, public.notes, public.session, public.processing_tasks, public.processing_results, public.data_requests TO ${appRole}`);
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_source_versions, public.ai_chunks, public.ai_tasks, public.ai_task_sources, public.ai_results, public.ai_requests, public.ai_approvals, public.ai_document_flags, public.ai_call_reservations TO ${appRole}`);
      await client.query('COMMIT');
    } catch (cause) {
      try { await client.query('ROLLBACK'); } catch { destroy = true; }
      throw cause;
    }
  } finally {
    if (locked && !destroy) {
      try { await client.query('SELECT pg_advisory_unlock(684112301)'); } catch { destroy = true; }
    }
    client.release(destroy);
  }
}

export async function assertTestDatabase(pool: Pool): Promise<void> {
  const expected = connectionTarget(pool);
  if (expected.target !== 'test') throw new Error('测试清理拒绝开发数据库。');
  const { client } = await checkedClient(pool);
  client.release();
}

export async function resetTestDatabase(pool: Pool): Promise<void> {
  await assertTestDatabase(pool);
  const { client, expected } = await checkedClient(pool);
  let destroy = false;
  try {
    if (expected.role !== 'researchdesk_test_migrator') throw new Error('测试清理必须使用专用测试迁移角色。');
    await client.query('BEGIN');
    await assertMarker(client, expected);
    // 固定白名单、正确外键顺序；不 CASCADE、不 DROP，也不清环境标记/迁移历史。
    await client.query('DELETE FROM public.session');
    // AI-specific FK cycle is DEFERRABLE; remove flags/resume link first. No checkpoint schema reset.
    await client.query('DELETE FROM public.ai_document_flags');
    await client.query('UPDATE public.ai_tasks SET resume_approval_id=NULL');
    await client.query('DELETE FROM public.ai_call_reservations');
    await client.query('DELETE FROM public.ai_results');
    await client.query('DELETE FROM public.ai_requests');
    await client.query('DELETE FROM public.ai_approvals');
    await client.query('DELETE FROM public.ai_task_sources');
    await client.query('DELETE FROM public.ai_tasks');
    await client.query('DELETE FROM public.ai_chunks');
    await client.query('DELETE FROM public.ai_source_versions');
    await client.query('DELETE FROM public.data_requests');
    await client.query('DELETE FROM public.processing_results');
    await client.query('DELETE FROM public.processing_tasks');
    await client.query('DELETE FROM public.notes');
    await client.query('DELETE FROM public.documents');
    await client.query('DELETE FROM public.users');
    await client.query('COMMIT');
  } catch (cause) {
    try { await client.query('ROLLBACK'); } catch { destroy = true; }
    throw cause;
  } finally { client.release(destroy); }
}

/** 只补齐公开合成账号/资料；不更新已有密码、资料或用户练习。 */
export async function seedDatabase(pool: Pool, password: string): Promise<void> {
  if (!password || Buffer.byteLength(password, 'utf8') > 128) throw new Error('缺少或无效的教学种子密码。');
  const records = [];
  for (const username of ['alice', 'bob']) records.push({ username, record: await hashPassword(password) });
  const { client } = await checkedClient(pool);
  let destroy = false;
  try {
    await client.query('BEGIN');
    for (const { username, record } of records) {
      await client.query('INSERT INTO public.users(id,username,password_hash) VALUES($1,$2,$3) ON CONFLICT(username) DO NOTHING', [randomUUID(), username, record]);
      const user = await client.query<{ id: string }>('SELECT id FROM public.users WHERE username=$1', [username]);
      const owner = user.rows[0]?.id;
      if (!owner) throw new Error('未找到种子账号。');
      const id = username === 'alice' ? 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' : 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      await client.query(`INSERT INTO public.documents(id,owner_id,title,source_url,tags,content)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING`,
      [id, owner, `${username} 的自造研究资料`, `https://example.invalid/${username}`, ['教学', '自造'], '人工编造的本地教学内容，不含真实研究或公司资料。']);
    }
    await client.query('COMMIT');
  } catch (cause) {
    try { await client.query('ROLLBACK'); } catch { destroy = true; }
    throw cause;
  } finally { client.release(destroy); }
}
