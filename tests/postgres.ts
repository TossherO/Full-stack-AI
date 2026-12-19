// A fresh cluster on a private Unix socket. Never uses RD_DATABASE_URL or an existing data directory.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect } from '../apps/api/database.ts';
import { exercise } from './common.ts';
import { store } from '../apps/api/store.ts';
const bin = process.env.RD_PG_BIN;
if (!bin) throw new Error('请设置 RD_PG_BIN 为本机 PostgreSQL 18 的 bin 绝对路径');
const dir = mkdtempSync('/tmp/rd-pg-');
const data = join(dir, 'cluster');
const run = (tool: string, ...args: string[]) =>
  execFileSync(join(bin, tool), args, {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      LD_LIBRARY_PATH: join(bin, '..', 'lib'),
      LC_ALL: 'C',
      PGHOST: dir,
      PGPORT: '5432',
      PGUSER: 'rdtest',
      PGDATABASE: 'postgres',
    },
  });
const url = (db: string) => 'postgresql://rdtest@localhost/' + db + '?host=' + encodeURIComponent(dir);
let started = false;
try {
  run('initdb', '-U', 'rdtest', '-A', 'trust', '--no-locale', '-E', 'UTF8', '-D', data);
  run(
    'pg_ctl',
    '-D',
    data,
    '-l',
    join(dir, 'pg.log'),
    '-o',
    "-c listen_addresses='' -k " + dir,
    '-w',
    'start',
  );
  started = true;
  const first = await connect('', url('postgres')),
    second = await connect('', url('postgres'));
  try {
    await exercise(first, second);
    console.log('PostgreSQL ✓ 双连接争用、租约回收、账户隔离、版本冲突与审批');
    await first.tx(async (q) => {
      const sql = readFileSync(new URL('../labs/advanced/index.sql', import.meta.url), 'utf8');
      for (const statement of sql.split(';').filter((s) => s.trim())) {
        const rows = await q(statement);
        if (rows[0]?.['QUERY PLAN']) {
          const plan = rows[0]['QUERY PLAN'][0].Plan;
          assert.equal(plan['Actual Rows'], 12);
          console.log(
            '5 万行分页',
            plan.Plans[0]['Node Type'],
            '· buffer hits',
            plan['Shared Hit Blocks'] + plan['Local Hit Blocks'],
          );
        }
      }
      const items = await q(
        'SELECT id FROM sample_notes WHERE owner_id=9 AND id<45009 ORDER BY id DESC LIMIT 12',
      );
      assert.equal(items[0].id, 44909);
    });
    await first.tx(async (q) => {
      if (process.env.RD_TEST_VECTOR !== '1') {
        console.log('未运行 pgvector，设置 RD_TEST_VECTOR=1 后可测');
        return;
      }
      await q('CREATE EXTENSION vector');
      await q('CREATE TEMP TABLE spans(owner TEXT,id INTEGER,embedding vector(3))');
      await q(
        "INSERT INTO spans VALUES ('bob',1,'[1,0,0]'),('alice',2,'[1,1,0]'),('alice',3,'[0,1,0]')",
      );
      const hits = await q(
        'SELECT id FROM spans WHERE owner=? ORDER BY embedding <=> ?::vector LIMIT 1',
        'alice',
        '[1,0,0]',
      );
      assert.equal(hits[0].id, 2);
      console.log('pgvector ✓ 带归属过滤的精确最近邻');
    });
    run('pg_dump', '-Fc', '-f', join(dir, 'fixture.dump'), 'postgres');
    run('createdb', 'restored');
    run('pg_restore', '--exit-on-error', '-d', 'restored', join(dir, 'fixture.dump'));
    const restored = await connect('', url('restored'));
    try {
      for (const table of ['rd_docs', 'rd_jobs', 'rd_notes', 'rd_feedback']) {
        const rows = (db: typeof first) => db.tx((q) => q('SELECT * FROM ' + table + ' ORDER BY 1,2,3'));
        assert.deepEqual(await rows(restored), await rows(first));
      }
      assert.deepEqual(await store(restored).notes('alice'), await store(first).notes('alice'));
      console.log('恢复 ✓ 独立数据库逐表内容与笔记读取一致');
    } finally {
      await restored.close();
    }
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
} finally {
  if (started) run('pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop');
  rmSync(dir, { recursive: true, force: true });
}
