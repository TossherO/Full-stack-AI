import test from 'node:test';
import assert from 'node:assert/strict';
import { assertBrowserSummary } from './ops-verify.mjs';
test('same artifact aggregate needs three real rounds, no retry and genuine negative assertion', () => {
  const manifest = { releaseId: 'release-test', coreHash: 'a'.repeat(64), sourceTreeHash: 'b'.repeat(64) };
  const report = { ...manifest, passed: true, rounds: 3, retries: 0, negativeFailed: true };
  assert.equal(assertBrowserSummary(report, manifest), report);
  for (const change of [{ passed: false }, { rounds: 2 }, { retries: 1 }, { negativeFailed: false }, { releaseId: 'another' }, { sourceTreeHash: 'c'.repeat(64) }, { coreHash: 'd'.repeat(64) }]) assert.throws(() => assertBrowserSummary({ ...report, ...change }, manifest), /BROWSER_AGGREGATE_REQUIRED/);
  assert.throws(() => assertBrowserSummary(null, manifest), /BROWSER_AGGREGATE_REQUIRED/);
});
