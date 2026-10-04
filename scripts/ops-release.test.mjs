import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { backend, digest, project, releaseProject } from '../environments/ops/lib.mjs';
import { assertFullPassed, migrationPaths, migrationContract, assertSchemaCompatible, validatePointer, pointerSemantics, gatedActivation } from './ops-release.mjs';
import { badManifest, restartFailureReceipt } from './ops-drill.mjs';

const manifest = () => ({ schemaVersion: 1, project: releaseProject, releaseId: 'release-previous-123', target: 'test', mode: 'reference',
  coreHash: 'a'.repeat(64), sourceTreeHash: 'b'.repeat(64), files: [
    { path: 'projects/researchdesk/backend/dist/src/server.js', sha256: 'c'.repeat(64), size: 100 },
    ...migrationPaths.map(path => ({ path, sha256: 'd'.repeat(64), size: 10 })),
  ] });
const full = base => ({ schemaVersion: 1, level: 'full', mode: 'reference', passed: true, releaseId: base.releaseId,
  coreHash: base.coreHash, sourceTreeHash: base.sourceTreeHash,
  checks: ['artifact-http-smoke', 'browser-three-runs', 'synthetic-ai-restore', 'scoped-pg-data-ai', 'python-pg', 'finite-observability', 'bounded-load'].map(name => ({ name, status: 'passed' })) });

test('historical full binds release/core/source/schema and rejects a probe or synthetic failed candidate', () => {
  const base = manifest(), report = full(base); assert.equal(assertFullPassed(base, report), report);
  assert.throws(() => assertFullPassed({ ...base, releaseId: 'release-ops-probe' }, undefined), /HISTORICAL_FULL_REQUIRED/);
  for (const patch of [{ level: 'fast' }, { passed: false }, { releaseId: 'release-other-123' }, { coreHash: 'e'.repeat(64) },
    { sourceTreeHash: 'f'.repeat(64) }, { checks: [] }, { checks: [...report.checks, { name: 'negative', status: 'pending' }] }]) assert.throws(() => assertFullPassed(base, { ...report, ...patch }), /HISTORICAL_FULL_REQUIRED/);
  for (const patch of [{ mode: 'learner' }, { target: 'dev' }, { syntheticBadStartup: true }, { coreHash: undefined }]) assert.throws(() => assertFullPassed({ ...base, ...patch }, report), /HISTORICAL_FULL_REQUIRED/);
});

test('rollback requires all0001–0004 migration bytes exactly equal, no missing/extra/drifted schema', () => {
  const base = manifest(); assert.equal(migrationContract(base).length, 4); assert.doesNotThrow(() => assertSchemaCompatible(base, structuredClone(base)));
  const drift = structuredClone(base); drift.files[2].sha256 = 'e'.repeat(64);
  assert.throws(() => assertSchemaCompatible(base, drift), /ROLLBACK_SCHEMA_INCOMPATIBLE/);
  for (const files of [base.files.slice(0, -1), [...base.files, { path: 'projects/researchdesk/backend/migrations/0005_new.sql', sha256: 'd'.repeat(64) }]]) assert.throws(() => migrationContract({ ...base, files }), /ROLLBACK_SCHEMA_CONTRACT/);
});

test('bad startup is only a cloned new artifact exit42; source/base/full status stays untouched', () => {
  const base = manifest(), unchanged = structuredClone(base), bytes = Buffer.from('process.exit(42);\nconsole.info("synthetic original");\n');
  const candidate = badManifest(base, 'bad-candidate-123', bytes);
  assert.deepEqual(base, unchanged); assert.equal(candidate.syntheticBadStartup, true);
  assert.equal(candidate.gateStatus, 'synthetic-bad-startup-not-fullpassed'); assert.equal(candidate.rollbackTarget, base.releaseId);
  assert.equal(candidate.sourceTreeHash, base.sourceTreeHash); assert.equal(candidate.files[0].sha256, digest(bytes));
  assert.equal(candidate.files[0].size, bytes.length); assert.equal(candidate.coreHash, digest(JSON.stringify(candidate.files)));
  assert.doesNotThrow(() => assertSchemaCompatible(base, candidate));
  assert.throws(() => assertFullPassed(candidate, full(candidate)), /HISTORICAL_FULL_REQUIRED/);
  for (const id of [base.releaseId, 'release-new-123', '../../source', 'bad']) assert.throws(() => badManifest(base, id, bytes), /DRILL_CANDIDATE_ID/);
  assert.throws(() => badManifest(base, 'bad-candidate-123', Buffer.from('safe source')), /DRILL_BAD_FIXTURE/);
});

test('historical rollback does not require todays mutable source hash, while artifact full hash stays bound', () => {
  const base = manifest(), report = full(base), currentSourceTree = 'f'.repeat(64);
  assert.notEqual(base.sourceTreeHash, currentSourceTree);
  assert.doesNotThrow(() => assertFullPassed(base, report));
  assert.throws(() => assertFullPassed({ ...base, sourceTreeHash: currentSourceTree }, report), /HISTORICAL_FULL_REQUIRED/);
});
test('drill preserves safe original restart/cleanup cause and stage even when candidate failure classification rejects', () => {
  const error = Object.assign(new Error('STACK_FAILURE_CLEANUP_FAILED'), { restartStage: 'candidate-start', originalFailureCode: 'STACK_CHILD_EXIT', cleanupFailureCode: 'PID_OWNERSHIP' });
  const receipt = restartFailureReceipt(error, 'bad-candidate-123', 'bad-candidate-123');
  assert.deepEqual(receipt, { restartFailureClass: 'STACK_FAILURE_CLEANUP_FAILED', restartObservedReleaseId: 'bad-candidate-123', restartStage: 'candidate-start',
    restartOriginalFailureClass: 'STACK_CHILD_EXIT', restartCleanupFailureClass: 'PID_OWNERSHIP' });
  assert.equal(restartFailureReceipt(Object.assign(new Error('PID_OWNERSHIP'), { restartStage: 'baseline-freeze' }), 'release-previous-123', 'bad-candidate-123').restartStage, 'baseline-freeze');
  const privateError = Object.assign(new Error('postgresql://private:secret@127.0.0.1/test'), { restartStage: 'private details', cleanupFailureCode: 'secret/path' });
  assert.deepEqual(restartFailureReceipt(privateError, 'release-previous-123', 'bad-candidate-123'), {
    restartFailureClass: 'STACK_FAILURE', restartObservedReleaseId: 'release-previous-123', restartStage: 'baseline-before-switch', restartCleanupFailureClass: 'STACK_FAILURE' });
});

test('private current pointer requires project/version/migration identity and reference test only', () => {
  const base = manifest(), pointer = { schemaVersion: 1, project, runId: 'run-previous-123', releaseId: base.releaseId,
    acceptedRunId: 'run-previous-123', semantics: pointerSemantics,
    target: 'test', mode: 'reference', action: 'release', coreHash: base.coreHash, migrations: migrationContract(base) };
  assert.equal(validatePointer(pointer), pointer);
  for (const patch of [{ project: 'unknown' }, { runId: '../unknown' }, { releaseId: 'bad' }, { target: 'dev' }, { mode: 'learner' },
    { action: 'force' }, { coreHash: 'changed' }, { migrations: [] }, { semantics: 'live' }, { acceptedRunId: 'run-unrelated-123' }]) assert.throws(() => validatePointer({ ...pointer, ...patch }), /CURRENT_POINTER/);
  assert.equal(validatePointer({ ...pointer, frozen: true, cleaned: true }).semantics, pointerSemantics);
});

test('real TypeScript failure fixture exits nonzero and the protected activation leaves current pointer byte-identical', async () => {
  const directory = mkdtempSync(resolve(tmpdir(), 'researchdesk-release-type-failure-'));
  const pointer = resolve(directory, 'current.json'), fixture = resolve(directory, 'intentional-error.ts');
  try {
    writeFileSync(pointer, JSON.stringify({ synthetic: true, releaseId: 'release-retained-123' }) + '\n', { mode: 0o600 });
    writeFileSync(fixture, 'const intentional: number = "synthetic-type-error";\nexport {};\n', { mode: 0o600 });
    const before = readFileSync(pointer);
    let observed;
    await assert.rejects(gatedActivation(async () => {
      observed = spawnSync(process.execPath, [resolve(backend, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
        '--skipLibCheck', '--target', 'ES2023', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', fixture],
      { cwd: directory, timeout: 15000, encoding: 'utf8', env: { PATH: process.env.PATH, LANG: 'C.UTF-8' } });
      assert.equal(observed.error, undefined); assert.notEqual(observed.status, 0);
      assert.match(observed.stdout, /TS2322/); // Real type mismatch, not a missing compiler/service/config.
      throw new Error('TYPECHECK_FAILED');
    }, () => writeFileSync(pointer, 'unreachable replacement', { mode: 0o600 })), /TYPECHECK_FAILED/);
    assert.deepEqual(readFileSync(pointer), before);
    assert.ok(observed.status > 0);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
