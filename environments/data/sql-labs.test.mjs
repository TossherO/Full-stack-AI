import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArguments, selectOnly, assertIndexDefinitions } from '../../scripts/data-sql-labs.mjs';

test('SQL实验拒绝缺省目标/dev/未知模式和实验', () => {
  assert.deepEqual(parseArguments(['--target','test','--mode','reference','--lab','sql']), { target: 'test', mode: 'reference', lab: 'sql' });
  for (const args of [[], ['--target','dev','--mode','reference','--lab','sql'], ['--target','test','--mode','auto','--lab','sql'],
    ['--target','test','--mode','reference','--lab','all']]) assert.throws(() => parseArguments(args));
});

test('查询仅接受有限单条读取、不允许指向业务schema', () => {
  assert.equal(selectOnly('SELECT d.id FROM lab_documents d WHERE d.owner_id=$1'), 'SELECT d.id FROM lab_documents d WHERE d.owner_id=$1');
  assert.doesNotThrow(() => selectOnly('WITH mine AS (SELECT * FROM lab_documents) SELECT * FROM mine'));
  for (const sql of ['DELETE FROM documents', 'SELECT 1; DELETE FROM lab_documents', 'SELECT * FROM public.users',
    'SELECT * FROM backend_meta.environment', 'SELECT * FROM unknown.documents', 'SELECT ' + 'x'.repeat(8001)]) assert.throws(() => selectOnly(sql));
});

test('同名但列/排序/partial条件错误的索引不能冒充通关', () => {
  const definitions = [{ indexname: 'lab_recent_documents', indexdef: 'CREATE INDEX lab_recent_documents ON pg_temp.lab_index_documents USING btree (owner_id, created_at DESC, id DESC)' },
    { indexname: 'lab_due_dispatch', indexdef: "CREATE INDEX lab_due_dispatch ON pg_temp.lab_index_tasks USING btree (next_dispatch_at, id) WHERE (state = 'pending'::text)" }];
  assert.doesNotThrow(() => assertIndexDefinitions(definitions));
  assert.throws(() => assertIndexDefinitions([]));
  assert.throws(() => assertIndexDefinitions([{ ...definitions[0], indexdef: definitions[0].indexdef.replace('created_at DESC','created_at') }, definitions[1]]));
  assert.throws(() => assertIndexDefinitions([definitions[0], { ...definitions[1], indexdef: definitions[1].indexdef.replace('pending','succeeded') }]));
});
