import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArguments, validateSourceConfig } from '../../scripts/data-backup-restore.mjs';

test('恢复工具仅接受显式test源和全新命名空间名称', () => {
  assert.deepEqual(parseArguments(['--source', 'test', '--target', 'researchdesk_restore_demo']), { database: 'researchdesk_restore_demo', role: 'researchdesk_restore_demo_owner' });
  for (const args of [[], ['--source','dev','--target','researchdesk_restore_demo'], ['--source','test','--target','researchdesk_dev'],
    ['--source','test','--target','researchdesk_test'], ['--source','test','--target','researchdesk_restore_1bad'],
    ['--source','test','--target','researchdesk_restore_demo;DROP'], ['--source','test','--target','researchdesk_restore_demo','--force']]) assert.throws(() => parseArguments(args));
});

test('恢复源连接不接受dev、错误角色、query覆盖和通用回退', () => {
  const values = { BACKEND_ENV: 'test', DATABASE_URL: 'postgresql://researchdesk_test_app:localtest@127.0.0.1:15433/researchdesk_test',
    MIGRATION_DATABASE_URL: 'postgresql://researchdesk_test_migrator:localtest@127.0.0.1:15433/researchdesk_test' };
  assert.equal(validateSourceConfig(values), true);
  for (const changed of [{ BACKEND_ENV: 'dev' }, { DATABASE_URL: values.DATABASE_URL + '?host=/tmp' },
    { DATABASE_URL: values.DATABASE_URL.replace('15433','15432') }, { MIGRATION_DATABASE_URL: values.MIGRATION_DATABASE_URL.replace('test_migrator','test_app') },
    { DATABASE_URL: undefined }]) assert.throws(() => validateSourceConfig({ ...values, ...changed }));
});
