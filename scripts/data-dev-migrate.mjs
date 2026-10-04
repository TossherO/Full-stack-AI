import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chmod, mkdir, readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

// 只追加已发布迁移，不reset、不seed、不更新既有资料；先保存私有schema归档。
if (process.argv.slice(2).join(' ') !== '--target dev') throw new Error('必须显式 --target dev；不接受回退目标');
const root = fileURLToPath(new URL('../', import.meta.url));
const at = name => import(pathToFileURL(resolve(root, 'projects/researchdesk/backend/dist/src', name)).href);
const { createPool } = await at('infrastructure/database.js');
const { databaseStatus, migrateDatabase } = await at('infrastructure/migrations.js');
const file = resolve(root, 'environments/backend/.env.dev');
assert.equal(await realpath(file), file); assert.equal((await stat(file)).mode & 0o077, 0);
const configuration = parseEnv(await readFile(file, 'utf8'));
assert.equal(configuration.BACKEND_ENV, 'dev');
const pool = createPool(configuration.MIGRATION_DATABASE_URL);
async function snapshot() {
  const documents = (await pool.query("SELECT to_jsonb(d)-'version' value FROM documents d ORDER BY id")).rows;
  const notes = (await pool.query("SELECT to_jsonb(n)-'version' value FROM notes n ORDER BY id")).rows;
  const users = (await pool.query('SELECT id,username,created_at FROM users ORDER BY id')).rows;
  const sessions = Number((await pool.query('SELECT count(*) n FROM session')).rows[0].n);
  return { counts: { documents: documents.length, notes: notes.length, users: users.length, sessions },
    digest: createHash('sha256').update(JSON.stringify({ documents, notes, users })).digest('hex') };
}
try {
  const beforeStatus = await databaseStatus(pool);
  assert.equal(beforeStatus.target, 'dev'); assert.equal(beforeStatus.role, 'researchdesk_dev_migrator');
  const before = await snapshot();
  let archive;
  if (beforeStatus.pending.length) {
    const dataRoot = resolve(root, '.local/data');
    assert.equal(await realpath(dataRoot), dataRoot);
    const backups = resolve(dataRoot, 'backups');
    await mkdir(backups, { recursive: true, mode: 0o700 });
    assert.equal(await realpath(backups), backups); assert.equal((await stat(backups)).mode & 0o077, 0);
    const directory = resolve(root, '.local/data/backups', `dev-schema-before-migration-${randomUUID()}`);
    await mkdir(directory, { recursive: false, mode: 0o700 });
    assert.equal(await realpath(directory), directory);
    archive = resolve(directory, 'schema.dump');
    const url = new URL(configuration.MIGRATION_DATABASE_URL);
    const binary = resolve(root, '.local/backend/postgresql-18.6/bin/pg_dump');
    const code = await new Promise((done, reject) => {
      const child = spawn(binary, ['--schema-only', '--format=custom', '--compress=0', '--no-owner', '--no-acl', '--file', archive], {
        env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port, PGDATABASE: url.pathname.slice(1), PGUSER: decodeURIComponent(url.username),
          PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '3', PGOPTIONS: '-c statement_timeout=30000' },
        stdio: ['ignore', 'ignore', 'ignore'],
      });
      child.once('exit', done); child.once('error', reject);
    });
    assert.equal(code, 0, '私有schema备份失败，拒绝继续迁移');
    assert.ok((await stat(archive)).size > 0);
    await chmod(archive, 0o600);
  }
  await migrateDatabase(pool);
  const after = await snapshot(); assert.deepEqual(after, before, '既有资料/笔记/账号或会话数发生变化，需检查私有备份');
  const status = await databaseStatus(pool); assert.equal(status.pending.length, 0);
  console.info(JSON.stringify({ action: 'dev-additive-migration', applied: status.applied, legacyDataPreserved: true, counts: after.counts,
    archive: archive ? archive.slice(root.length) : '无新迁移，不再生成归档' }));
} finally { await pool.end(); }
