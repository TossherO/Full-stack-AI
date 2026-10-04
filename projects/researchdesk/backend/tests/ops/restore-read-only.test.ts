import { expect, test, vi } from 'vitest';
import type { Pool } from 'pg';
import { inspectRepositories } from '../../src/ops/restore/read-only.js';
const owner = '00000000-0000-4000-8000-000000000001';
function mockPool(database = 'researchdesk_test', role = 'researchdesk_test_app', readonly = 'on', markerOwner = owner) {
  const query = vi.fn(async (sql: string) => {
    if (sql.startsWith('SHOW')) return { rows: [{ default_transaction_read_only: readonly }] };
    if (sql.includes('current_database()')) return { rows: [{ database, role }] };
    if (sql.includes('ops_restore_meta.environment')) return { rows: [{ project: 'fullstack-ai/researchdesk/ops/restore/v1', source_target: 'test', source_owner: markerOwner, implementation: 'reference', target_database: database, version: 1 }] };
    return { rows: [] };
  });
  return { pool: { query } as unknown as Pool, query };
}
test('source repository inspector accepts only fixed test app and read-only connection', async () => { const { pool, query } = mockPool(); expect(await inspectRepositories(pool, owner, 'reference')).toMatchObject({ documents: [], aiTasks: [], sources: [] }); expect(query.mock.calls.every(call => /^(SELECT|SHOW)\b/.test(call[0]))).toBe(true); });
test('restore repository inspector requires separate database/reader/marker', async () => { const { pool } = mockPool('researchdesk_ops_restore_unit', 'researchdesk_ops_restore_unit_reader'); expect(await inspectRepositories(pool, owner, 'reference')).toMatchObject({ approvals: [] }); });
test('read-write pool denied before any business SQL', async () => { const { pool, query } = mockPool('researchdesk_test', 'researchdesk_test_app', 'off'); await expect(inspectRepositories(pool, owner, 'reference')).rejects.toThrow('只读'); expect(query).toHaveBeenCalledTimes(1); });
test('dev or superuser source is not a restore bypass', async () => { for (const [database, role] of [['researchdesk_dev', 'researchdesk_dev_app'], ['researchdesk_test', 'hello']]) { const { pool } = mockPool(database, role); await expect(inspectRepositories(pool, owner, 'reference')).rejects.toThrow(); } });
test('restore reader role must match database', async () => { const { pool } = mockPool('researchdesk_ops_restore_unit', 'researchdesk_test_app'); await expect(inspectRepositories(pool, owner, 'reference')).rejects.toThrow(); });
test('marker owner or namespace mismatch cannot read synthetic objects', async () => { const { pool } = mockPool('researchdesk_ops_restore_unit', 'researchdesk_ops_restore_unit_reader', 'on', '00000000-0000-4000-8000-000000000099'); await expect(inspectRepositories(pool, owner, 'reference')).rejects.toThrow('marker'); });
