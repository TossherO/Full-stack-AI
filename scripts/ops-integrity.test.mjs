import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, chmodSync, symlinkSync, unlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { local, releaseProject, prepare, publicFiles, digest, writePrivate, verifyManifest, dependencyTreeHash } from '../environments/ops/lib.mjs';
import { assertSourceStable } from './ops-build-release.mjs';
import { artifactBinding, assertArtifactBinding, assertEvidenceBinding, assertFullGateEvidence, requiredFullChecks } from './ops-check.mjs';

// Exact, newly-created synthetic artifacts only. No service, config, PG or process control.
function withArtifact(body) {
  prepare();
  const releaseId = `release-integrity-${randomUUID()}`, directory = resolve(local, 'releases', releaseId);
  mkdirSync(directory, { mode: 0o700 });
  try {
    const paths = ['.nvmrc', 'projects/researchdesk/backend/package-lock.json', 'projects/researchdesk/backend/dist/src/server.js',
      'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py',
      ...['index', 'reference', 'integration', 'integration-reference', 'data', 'data-reference', 'ai', 'ai-reference'].map(n => `projects/researchdesk/frontend/dist/${n}.html`),
      ...['0001_business', '0002_sessions', '0003_data_tasks', '0004_ai_tasks'].map(n => `projects/researchdesk/backend/migrations/${n}.sql`)];
    const files = paths.sort().map(path => {
      const file = resolve(directory, path), bytes = 'non-runnable synthetic integrity fixture\n';
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); writeFileSync(file, bytes, { mode: 0o600 });
      return { path, size: Buffer.byteLength(bytes), sha256: digest(bytes) };
    });
    const manifest = { schemaVersion: 1, project: releaseProject, releaseId, node: process.version, target: 'test', mode: 'reference',
      sourceTreeHash: 'a'.repeat(64), coreHash: digest(JSON.stringify(files)), files, syntheticStructureTest: true };
    writePrivate(resolve(directory, 'manifest.json'), manifest, true);
    return body({ directory, manifest, marker: resolve(directory, 'materialization.json'), deps: resolve(directory, 'projects/researchdesk/backend/node_modules') });
  } finally { rmSync(directory, { recursive: true, force: true }); }
}
function installFixture({ deps, marker, manifest }) {
  mkdirSync(deps, { mode: 0o700 }); writeFileSync(resolve(deps, 'index.js'), 'synthetic dependency v1', { mode: 0o600 });
  writePrivate(marker, { releaseId: manifest.releaseId, node: process.version,
    lockHash: manifest.files.find(f => f.path.endsWith('backend/package-lock.json')).sha256, dependencyHash: dependencyTreeHash(deps) }, true);
}

test('public source enumeration never descends hidden directories or hidden symlinks', () => {
  const directory = mkdtempSync(resolve(tmpdir(), 'researchdesk-public-enumeration-'));
  try {
    mkdirSync(resolve(directory, '.private'), { mode: 0o700 }); writeFileSync(resolve(directory, '.private', 'not-public.txt'), 'synthetic private sentinel');
    mkdirSync(resolve(directory, 'public')); writeFileSync(resolve(directory, 'public', 'source.js'), 'synthetic source');
    writeFileSync(resolve(directory, '.env.test'), 'synthetic excluded fixture');
    symlinkSync(resolve(directory, 'public'), resolve(directory, '.hidden-link'));
    assert.deepEqual(publicFiles(directory), ['public/source.js']);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('manifest permissions and symlink boundary are checked before parsing its content', () => withArtifact(({ directory }) => {
  const path = resolve(directory, 'manifest.json');
  chmodSync(path, 0o644); assert.throws(() => verifyManifest(directory), /PRIVATE_FILE/); chmodSync(path, 0o600);
  const sentinel = resolve(directory, 'invalid-private-sentinel'); writeFileSync(sentinel, 'not JSON, never parse', { mode: 0o600 });
  unlinkSync(path); symlinkSync(sentinel, path); assert.throws(() => verifyManifest(directory), /PATH_SYMLINK/);
}));

test('materialized verification requires both dependencies and private receipt; only installer preflight accepts neither', () => withArtifact(fixture => {
  assert.equal(verifyManifest(fixture.directory).releaseId, fixture.manifest.releaseId);
  assert.throws(() => verifyManifest(fixture.directory, { materialized: true }), /MATERIALIZATION_REQUIRED/);
  assert.equal(verifyManifest(fixture.directory, { materialized: true, allowUnmaterialized: true }).releaseId, fixture.manifest.releaseId);
  assert.throws(() => verifyManifest(fixture.directory, { allowUnmaterialized: true }), /MATERIALIZATION_OPTION/);
  mkdirSync(fixture.deps, { mode: 0o700 });
  assert.throws(() => verifyManifest(fixture.directory, { materialized: true, allowUnmaterialized: true }), /MATERIALIZATION_INCOMPLETE/);
  rmSync(fixture.deps, { recursive: true }); writePrivate(fixture.marker, { synthetic: true }, true);
  assert.throws(() => verifyManifest(fixture.directory, { materialized: true, allowUnmaterialized: true }), /MATERIALIZATION_INCOMPLETE/);
}));

test('direct release verification and installer preflight both detect installed dependency drift', () => withArtifact(fixture => {
  installFixture(fixture);
  assert.equal(verifyManifest(fixture.directory, { materialized: true }).releaseId, fixture.manifest.releaseId);
  writeFileSync(resolve(fixture.deps, 'index.js'), 'synthetic dependency v2', { mode: 0o600 });
  for (const options of [{ materialized: true }, { materialized: true, allowUnmaterialized: true }]) assert.throws(() => verifyManifest(fixture.directory, options), /DEPENDENCY_DRIFT/);
}));

test('installed receipt must stay private and cannot be an escaping or content-read symlink', () => withArtifact(fixture => {
  installFixture(fixture);
  chmodSync(fixture.marker, 0o644); assert.throws(() => verifyManifest(fixture.directory, { materialized: true }), /PRIVATE_FILE/);
  chmodSync(fixture.marker, 0o600); unlinkSync(fixture.marker);
  symlinkSync(resolve(fixture.directory, 'manifest.json'), fixture.marker);
  assert.throws(() => verifyManifest(fixture.directory, { materialized: true }), /ARTIFACT_SYMLINK|PATH_SYMLINK/);
}));

test('build source identity must be fixed before compilation and identical after copying', () => {
  const before = 'a'.repeat(64); assert.equal(assertSourceStable(before, before), before);
  for (const after of ['b'.repeat(64), '', undefined]) assert.throws(() => assertSourceStable(before, after), /BUILD_SOURCE_DRIFT/);
  assert.throws(() => assertSourceStable('invalid', 'invalid'), /BUILD_SOURCE_DRIFT/);
});

test('gate binds exact manifest bytes as well as core and source throughout execution', () => withArtifact(({ directory, manifest }) => {
  const before = artifactBinding(directory, manifest); assert.equal(assertArtifactBinding(before, artifactBinding(directory, manifest)).manifestHash, before.manifestHash);
  writeFileSync(resolve(directory, 'manifest.json'), JSON.stringify(manifest) + '\n\n', { mode: 0o600 });
  const after = artifactBinding(directory, verifyManifest(directory)); assert.notEqual(after.manifestHash, before.manifestHash);
  assert.throws(() => assertArtifactBinding(before, after), /GATE_ARTIFACT_DRIFT/);
  for (const key of ['coreHash', 'sourceTreeHash', 'releaseId']) assert.throws(() => assertArtifactBinding(before, { ...before, [key]: 'changed' }), /GATE_ARTIFACT_DRIFT/);
}));

test('every HTTP/browser/restore/observe/load receipt must bind exact run/core/source/release', () => {
  const binding = { releaseId: 'release-fixture-123', coreHash: 'a'.repeat(64), sourceTreeHash: 'b'.repeat(64), manifestHash: 'c'.repeat(64) };
  const evidence = { ...binding, runId: 'run-fixture-123', passed: true };
  assert.equal(assertEvidenceBinding(evidence, binding, evidence.runId), evidence);
  for (const patch of [{ passed: false }, { coreHash: 'd'.repeat(64) }, { sourceTreeHash: 'e'.repeat(64) }, { releaseId: 'release-other-123' }, { runId: 'run-other-123' }]) assert.throws(() => assertEvidenceBinding({ ...evidence, ...patch }, binding, evidence.runId), /GATE_EVIDENCE_BINDING/);
});

test('release gate requires immutable full identity and every scoped/browser/O4/restoration check', () => {
  const binding = { releaseId: 'release-fixture-123', coreHash: 'a'.repeat(64), sourceTreeHash: 'b'.repeat(64), manifestHash: 'c'.repeat(64) };
  const full = { ...binding, schemaVersion: 1, level: 'full', mode: 'reference', passed: true, checks: requiredFullChecks.map(name => ({ name, status: 'passed' })) };
  assert.equal(assertFullGateEvidence(full, binding, 'reference'), full);
  for (const patch of [{ manifestHash: 'd'.repeat(64) }, { checks: full.checks.slice(0, -1) }, { checks: [...full.checks, { name: 'incomplete', status: 'pending' }] }, { mode: 'learner' }, { passed: false }]) assert.throws(() => assertFullGateEvidence({ ...full, ...patch }, binding, 'reference'), /RELEASE_GATE_REJECTED/);
});
