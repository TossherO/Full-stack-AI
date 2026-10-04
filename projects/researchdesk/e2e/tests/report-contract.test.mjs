import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePlaywrightReport, validateDescriptorScope } from '../fixtures/report-contract.mjs';
const titles = ['01 login, rotation, refresh and logout', '02 documents, notes and version conflict', '03 two browser contexts enforce ownership', '04 real data task, visible AI phases, citations and refresh', '05 unsubscribe, cancel acknowledgement and fenced result', '06 rejection, approval and repeated decision'];
const identity = { runId: 'run-synthetic-unit', releaseId: 'release-synthetic-unit', mode: 'reference', client: 'windows' };
const annotation = () => [{ type: 'actual-browser-version', description: '154.0.4258.48' }, { type: 'chromium-sandbox', description: 'true' }, { type: 'actual-browser-binary', description: JSON.stringify({ sha256: 'a'.repeat(64), kind: 'machine-msedge', revision: 'rolling-existing-stable' }) }];
function report(negative = false) {
  return {
    config: { version: '1.63.0', workers: 1, fullyParallel: false, projects: [{ name: 'edge', retries: 0 }], metadata: { ...identity, platform: 'win32', testImplementation: negative ? 'negative' : 'reference', nodeVersion: 'v24.21.0', playwrightVersion: '1.63.0', chromiumSandbox: true, osRelease: '10.0.26200' } },
    errors: [], stats: { duration: 1000, expected: negative ? 0 : 6, unexpected: negative ? 1 : 0, skipped: 0, flaky: 0 },
    suites: [{ specs: (negative ? ['teaching negative: accepted 202 is deliberately mistaken for finished'] : titles).map(title => ({ title, file: negative ? 'tests/negative.spec.ts' : 'tests/journeys.spec.ts', tests: [{ expectedStatus: 'passed', status: negative ? 'unexpected' : 'expected', annotations: [...annotation(), ...(negative ? [{ type: 'deliberate-negative', description: 'accepted-202-is-not-terminal' }] : [])], results: [{ status: negative ? 'failed' : 'passed', retry: 0, errors: negative ? [{ message: 'expect(received).toBe(expected)\nExpected: 1\nReceived: 0' }] : [], attachments: negative ? [{ name: 'trace', contentType: 'application/zip', path: 'private-trace.zip' }] : [] }] }] })) }],
  };
}
test('six actual single-attempt test records are required', () => {
  assert.equal(validatePlaywrightReport(report(), identity).testCount, 6);
  const missing = report(); missing.suites[0].specs.pop(); assert.throws(() => validatePlaywrightReport(missing, identity));
  const retry = report(); retry.suites[0].specs[0].tests[0].results[0].retry = 1; assert.throws(() => validatePlaywrightReport(retry, identity));
  const skip = report(); skip.stats.skipped = 1; assert.throws(() => validatePlaywrightReport(skip, identity));
  const flaky = report(); flaky.stats.flaky = 1; assert.throws(() => validatePlaywrightReport(flaky, identity));
});
test('startup failure and stale identity never count as browser completion', () => {
  const startup = report(); startup.errors.push({ message: 'Unsupported OS' }); assert.throws(() => validatePlaywrightReport(startup, identity));
  const stale = report(); stale.config.metadata.releaseId = 'old'; assert.throws(() => validatePlaywrightReport(stale, identity));
  const unsafe = report(); unsafe.config.metadata.chromiumSandbox = false; assert.throws(() => validatePlaywrightReport(unsafe, identity));
});
test('negative must fail the exact deliberate post-202 assertion and retain trace', () => {
  assert.equal(validatePlaywrightReport(report(true), { ...identity, negative: true }).negativeFailed, true);
  const accidental = report(true); accidental.suites[0].specs[0].tests[0].results[0].errors[0].message = 'Browser executable not found'; assert.throws(() => validatePlaywrightReport(accidental, { ...identity, negative: true }));
  const unmarked = report(true); unmarked.suites[0].specs[0].tests[0].annotations = annotation(); assert.throws(() => validatePlaywrightReport(unmarked, { ...identity, negative: true }));
  const noTrace = report(true); noTrace.suites[0].specs[0].tests[0].results[0].attachments = []; assert.throws(() => validatePlaywrightReport(noTrace, { ...identity, negative: true }));
});
test('descriptor must match the precise run and synthetic account/document scope before writes', () => {
  const documents = ['doc-a1', 'doc-a2', 'doc-b1'];
  const run = { ...identity, target: 'test', fixture: { marker: 'synthetic-ops-v1', accountPrefix: 'ops_abcdef123456', owner: 'owner-a', owners: ['owner-a', 'owner-b'], documents } };
  const descriptor = { ...identity, target: 'test', baseURL: 'http://127.0.0.1:4173', accounts: { alice: { username: 'ops_abcdef123456_alice', password: 'SyntheticOps-00000000-0000-4000-8000-000000000001!' }, bob: { username: 'ops_abcdef123456_bob', password: 'SyntheticOps-00000000-0000-4000-8000-000000000001!' } }, documents: { alice: [{ id: documents[0] }, { id: documents[1] }], bob: [{ id: documents[2] }] } };
  assert.equal(validateDescriptorScope(descriptor, run), true);
  assert.throws(() => validateDescriptorScope({ ...descriptor, runId: 'another-run' }, run));
  assert.throws(() => validateDescriptorScope({ ...descriptor, releaseId: 'another-release' }, run));
  const wrongAccount = structuredClone(descriptor); wrongAccount.accounts.alice.username = 'real-user'; assert.throws(() => validateDescriptorScope(wrongAccount, run));
  const wrongDocument = structuredClone(descriptor); wrongDocument.documents.alice[0].id = documents[2]; assert.throws(() => validateDescriptorScope(wrongDocument, run));
});
