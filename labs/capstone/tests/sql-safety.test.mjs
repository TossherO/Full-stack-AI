import test from 'node:test';
import assert from 'node:assert/strict';
import { argumentsOf, selectOnly } from '../tools/sql-exercises.mjs';
import { queries } from '../exercises/reference/queries.mjs';
test('SQL只接受显式test与单侧mode', () => {
  assert.deepEqual(argumentsOf(['--target=test', '--mode=reference']), { target: 'test', mode: 'reference' });
  for (const args of [[], ['--target=dev','--mode=reference'], ['--target=test','--mode=auto'], ['--target=test','--mode=reference','--reset']]) assert.throws(() => argumentsOf(args));
});
test('四条读取合同不因防护误拒绝', () => {
  for (const query of queries) assert.equal(selectOnly(query.sql()), query.sql());
});
test('拒绝写/多语句/schema/目录/注释/未知关系', () => {
  for (const sql of ['DELETE FROM lab_tasks', 'SELECT 1; DELETE FROM lab_tasks', 'SELECT * FROM public.users', 'SELECT * FROM backend_meta.environment', 'SELECT * FROM secret.users', 'SELECT * FROM users', 'SELECT pg_read_file(\'/etc/passwd\')', 'SELECT lo_import(\'/tmp/none\')', 'WITH x AS (DELETE FROM lab_tasks RETURNING *) SELECT * FROM x', 'SELECT * FROM lab_tasks -- bypass', 'SELECT "users" FROM lab_tasks', 'SELECT ' + 'x'.repeat(8001)]) assert.throws(() => selectOnly(sql));
});
test('拒绝动态SQL/配置/序列函数，不把readonly当仅TEMP授权', () => {
  for (const sql of ['SELECT query_to_xml($1,false,true,\'\')', 'SELECT set_config($1,$2,true)', 'SELECT nextval($1)', 'SELECT unknown_reader($1)']) assert.throws(() => selectOnly(sql));
});
