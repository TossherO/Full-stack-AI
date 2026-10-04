import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { dataTestScope } from '../../src/data/infrastructure/runtime.js';
import { ReferenceDataRepository } from '../../src/data/reference/repository.js';
import { cleanupDataFixtures } from '../data/fixtures.js';

describe('data test scope guards without services', () => {
  it('requires paired random queue and owner only on test', () => {
    const owner = randomUUID(), env = { DATA_TEST_QUEUE_NAME: `test-${randomUUID()}`, DATA_TEST_SCOPE_OWNER: owner };
    expect(dataTestScope('test', env)).toBe(owner); expect(dataTestScope('dev', {})).toBeUndefined();
    for (const invalid of [{ DATA_TEST_QUEUE_NAME: env.DATA_TEST_QUEUE_NAME }, { DATA_TEST_SCOPE_OWNER: owner },
      { ...env, DATA_TEST_QUEUE_NAME: 'text-statistics' }, { ...env, DATA_TEST_SCOPE_OWNER: 'wrong' },
      { DATA_TEST_QUEUE_NAME: '', DATA_TEST_SCOPE_OWNER: '' }]) expect(() => dataTestScope('test', invalid)).toThrow('同时匹配');
    expect(() => dataTestScope('dev', env)).toThrow('同时匹配');
  });
  it('rejects direct repository scope without a test target or UUID', () => {
    expect(() => new ReferenceDataRepository({} as Pool, { testScopeOwner: randomUUID() })).toThrow('test UUID');
    expect(() => new ReferenceDataRepository({} as Pool, { target: 'test', testScopeOwner: 'wrong' })).toThrow('test UUID');
  });
  it('dispatch, execution and both recovery scans carry the same owner predicate', async () => {
    const owner = randomUUID(), calls: { text: string; values?: unknown[] }[] = [];
    const client = { query: vi.fn(async (text: string, values?: unknown[]) => { calls.push({ text, values }); return { rows: [], rowCount: 0 }; }), release: vi.fn() };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const repository = new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: owner });
    await repository.claimDispatch(); await repository.claimTask(randomUUID(), 1); await repository.recover();
    const mutations = calls.filter(call => call.text.includes('processing_tasks'));
    expect(mutations).toHaveLength(4);
    for (const call of mutations) { expect(call.text).toMatch(/owner_id=\$[34]/); expect(call.values).toContain(owner); }
  });
  it('token-based actions cannot escape the selected owner scope', async () => {
    const owner = randomUUID(), calls: { text: string; values?: unknown[] }[] = [];
    const client = { query: vi.fn(async (text: string, values?: unknown[]) => { calls.push({ text, values }); return { rows: [], rowCount: 0 }; }), release: vi.fn() };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const repository = new ReferenceDataRepository(pool, { target: 'test', testScopeOwner: owner });
    const dispatch = { taskId: randomUUID(), generation: 1, dispatchToken: randomUUID(), jobId: 'synthetic' };
    const claim = { taskId: dispatch.taskId, generation: 1, fencingToken: 1, inputText: 'synthetic', inputSha256: 'a'.repeat(64), documentId: randomUUID(), documentVersion: 1, processorVersion: 'fake-v1' as const, attempt: 1, run: 1 };
    expect(await repository.markDispatched(dispatch)).toBe(false); expect(await repository.failDispatch(dispatch)).toBe(false);
    expect(await repository.renewTask(claim)).toBe(false); expect(await repository.failTask(claim, { code: 'PROCESSOR_FAILED', message: 'synthetic' })).toBe(false);
    expect(await repository.completeTask(claim, { characterCount: 9, wordCount: 1, lineCount: 1, paragraphCount: 1, inputSha256: claim.inputSha256 })).toBe(false);
    const mutations = calls.filter(call => call.text.includes('processing_tasks'));
    expect(mutations).toHaveLength(5);
    for (const call of mutations) { expect(call.text).toMatch(/owner_id=\$[456]/); expect(call.values).toContain(owner); }
  });
  it('scoped cleanup still refuses a dev target before acquiring a connection', async () => {
    const connect = vi.fn();
    const pool = { options: { connectionString: 'postgresql://researchdesk_dev_migrator:synthetic@127.0.0.1:15432/researchdesk_dev' }, connect } as unknown as Pool;
    await expect(cleanupDataFixtures(pool, [randomUUID()])).rejects.toThrow('拒绝开发数据库');
    expect(connect).not.toHaveBeenCalled();
  });
});
