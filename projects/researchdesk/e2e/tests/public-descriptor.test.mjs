import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePublicDescriptor } from '../fixtures/public-descriptor.mjs';
const fixture = () => ({ schemaVersion: 1, target: 'test', mode: 'reference', runId: 'fixture0001', releaseId: 'r1', baseURL: 'http://127.0.0.1:4173', accounts: { alice: { username: 'ops_alice', password: 'synthetic-pass' }, bob: { username: 'ops_bob', password: 'synthetic-pass' } }, documents: { alice: [1, 2].map(i => ({ id: `00000000-0000-4000-8000-00000000000${i}`, title: `合成资料${i}`, content: '仅使用人工合成内容。', version: 1 })), bob: [{ id: '00000000-0000-4000-8000-000000000003', title: 'Bob资料', content: '独立的合成资料范围。', version: 1 }] } });
test('public descriptor accepts synthetic two-user contract', () => assert.equal(validatePublicDescriptor(fixture()).target, 'test'));
test('private config fields and remote origins are rejected', () => {
  assert.throws(() => validatePublicDescriptor({ ...fixture(), DATABASE_URL: 'must-not-read' }));
  assert.throws(() => validatePublicDescriptor({ ...fixture(), baseURL: 'http://example.com' }));
  assert.throws(() => validatePublicDescriptor({ ...fixture(), target: 'dev' }));
});
test('identity and document aliasing fail closed', () => {
  const x = fixture(); x.accounts.bob.username = x.accounts.alice.username; assert.throws(() => validatePublicDescriptor(x));
  const y = fixture(); y.documents.bob[0].id = y.documents.alice[0].id; assert.throws(() => validatePublicDescriptor(y));
});
