import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { cleanupDataFixtures, rememberSession } from '../data/fixtures.js';

vi.mock('../../src/infrastructure/migrations.js', () => ({
  assertTestDatabase: vi.fn(async () => {}),
  databaseStatus: vi.fn(async () => ({ role: 'researchdesk_test_migrator', pending: [] })),
}));

describe('scoped HTTP fixture sessions without services', () => {
  it('remembers only observed ResearchDesk SIDs, never Cookie signatures or unrelated cookies', () => {
    const sessions = new Set<string>(), anonymous = 'anonymousSID000000000001', authenticated = 'authenticatedSID000000001';
    rememberSession({ 'set-cookie': [
      `researchdesk.sid=${encodeURIComponent(`s:${anonymous}.private-signature`)}; Path=/; HttpOnly`,
      `researchdesk.reference.sid=${encodeURIComponent(`s:${authenticated}.private-signature`)}; Path=/`,
      'other.sid=s:unrelatedSID000000000001.signature; Path=/',
      'researchdesk.sid=%malformed; Path=/',
      'researchdesk.sid=; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ] }, sessions);
    expect([...sessions]).toEqual([anonymous, authenticated]);
    expect([...sessions].join()).not.toContain('signature');
  });
  it('session deletion is bounded by explicit owner or observed SID, preserving all others', async () => {
    const owners = [randomUUID(), randomUUID()], sessions = new Set(['anonymousSID000000000001']);
    const calls: { text: string; values?: unknown[] }[] = [];
    const client = { query: vi.fn(async (text: string, values?: unknown[]) => { calls.push({ text, values }); return { rows: [], rowCount: 0 }; }), release: vi.fn() };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    await cleanupDataFixtures(pool, owners, sessions);
    const deletion = calls.find(call => call.text.startsWith('DELETE FROM session'))!;
    expect(deletion.text).toBe("DELETE FROM session WHERE sess->'passport'->>'user'=ANY($1::text[]) OR sid=ANY($2::text[])");
    expect(deletion.values).toEqual([owners, [...sessions]]);
    expect(calls.every(call => !/TRUNCATE|CASCADE/.test(call.text))).toBe(true);
    expect(calls.filter(call => call.text.startsWith('DELETE')).every(call => call.text.includes('WHERE'))).toBe(true);
    expect(calls.at(-1)?.text).toBe('COMMIT'); expect(client.release).toHaveBeenCalledOnce();
  });
});
