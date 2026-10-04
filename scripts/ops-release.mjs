import { existsSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { local, project, releaseProject, prepare, readPrivate, writePrivate, verifyManifest, idPattern, uuidPattern, argumentsOf, entry, failClosed } from '../environments/ops/lib.mjs';
import { loadRun, restartStack } from '../environments/ops/native-ops-control.mjs';
import { metricRun } from '../environments/ops/metrics-runtime.mjs';
import { check } from './ops-check.mjs';
import { smoke } from './ops-http-smoke.mjs';

export const migrationPaths = Object.freeze(['0001_business', '0002_sessions', '0003_data_tasks', '0004_ai_tasks'].map(name => `projects/researchdesk/backend/migrations/${name}.sql`));
export const pointerSemantics = 'last-accepted-release-not-live-state';
export function migrationContract(manifest) {
  const files = manifest.files?.filter(f => f.path.startsWith('projects/researchdesk/backend/migrations/')).sort((a, b) => a.path.localeCompare(b.path));
  if (!files || JSON.stringify(files.map(f => f.path)) !== JSON.stringify(migrationPaths) || files.some(f => !/^[a-f0-9]{64}$/.test(f.sha256))) throw new Error('ROLLBACK_SCHEMA_CONTRACT');
  return files.map(f => ({ path: f.path, sha256: f.sha256 }));
}
export function assertSchemaCompatible(current, previous) {
  if (JSON.stringify(migrationContract(current)) !== JSON.stringify(migrationContract(previous))) throw new Error('ROLLBACK_SCHEMA_INCOMPATIBLE');
}
export function assertFullPassed(manifest, full) {
  const required = ['artifact-http-smoke', 'browser-three-runs', 'synthetic-ai-restore', 'scoped-pg-data-ai', 'python-pg', 'finite-observability', 'bounded-load'];
  if (manifest.project !== releaseProject || manifest.schemaVersion !== 1 || manifest.target !== 'test' || manifest.mode !== 'reference'
    || !idPattern.test(manifest.releaseId) || manifest.syntheticBadStartup || full?.schemaVersion !== 1 || full.level !== 'full'
    || !/^[a-f0-9]{64}$/.test(manifest.coreHash) || !/^[a-f0-9]{64}$/.test(manifest.sourceTreeHash)
    || full.mode !== 'reference' || full.passed !== true || full.releaseId !== manifest.releaseId
    || full.coreHash !== manifest.coreHash || full.sourceTreeHash !== manifest.sourceTreeHash
    || !Array.isArray(full.checks) || full.checks.some(c => c.status !== 'passed')
    || required.some(name => !full.checks.some(c => c.name === name))) throw new Error('HISTORICAL_FULL_REQUIRED');
  migrationContract(manifest);
  return full;
}
export function fullPassed(releaseId) {
  if (!idPattern.test(releaseId)) throw new Error('RELEASE_ID');
  const manifest = verifyManifest(resolve(local, 'releases', releaseId), { materialized: true });
  const full = readPrivate(resolve(local, 'reports', `full-${releaseId}.json`));
  assertFullPassed(manifest, full); return { manifest, full };
}
export function validatePointer(pointer) {
  if (pointer?.schemaVersion !== 1 || pointer.project !== project || !idPattern.test(pointer.releaseId)
    || !idPattern.test(pointer.runId) || pointer.target !== 'test' || pointer.mode !== 'reference'
    || pointer.semantics !== pointerSemantics || pointer.acceptedRunId !== pointer.runId
    || !/^[a-f0-9]{64}$/.test(pointer.coreHash) || !['release', 'rollback'].includes(pointer.action)
    || !Array.isArray(pointer.migrations) || JSON.stringify(pointer.migrations.map(f => f.path)) !== JSON.stringify(migrationPaths)
    || pointer.migrations.some(f => !/^[a-f0-9]{64}$/.test(f.sha256))) throw new Error('CURRENT_POINTER');
  return pointer;
}
export function currentPointer() {
  // This is an acceptance-history pointer. A stopped/cleaned acceptance run is valid;
  // actual online status is exclusively derived from the active run and liveEvidence.
  const path = resolve(local, 'current.json');
  if (!existsSync(path)) return null;
  const pointer = validatePointer(readPrivate(path)), { manifest } = fullPassed(pointer.releaseId);
  if (pointer.coreHash !== manifest.coreHash || JSON.stringify(pointer.migrations) !== JSON.stringify(migrationContract(manifest))) throw new Error('CURRENT_POINTER_DRIFT');
  return pointer;
}
export async function releaseLock(work) {
  prepare(); const path = resolve(local, 'release-operation-lock.json'), nonce = randomUUID();
  if (existsSync(path)) throw new Error('RELEASE_OPERATION_LOCKED');
  writePrivate(path, { project, pid: process.pid, nonce }, true);
  try { return await work(); } finally {
    const lock = readPrivate(path);
    if (lock.project !== project || lock.pid !== process.pid || lock.nonce !== nonce) throw new Error('RELEASE_LOCK_OWNER');
    unlinkSync(path); // Only this operation's exact exclusively-created ephemeral lock.
  }
}
export function assertRunOwner(record) {
  const lock = readPrivate(resolve(local, 'test-run-lock.json'));
  if (lock.project !== project || lock.runId !== record.runId || record.target !== 'test' || record.mode !== 'reference'
    || record.cleaned || record.fixture?.marker !== 'synthetic-ops-v1' || !uuidPattern.test(record.fixture.owner)) throw new Error('RELEASE_RUN_OWNER');
}
export function activatePointer(record, manifest, action, previous, recoveredFrom = null) {
  const pointer = { schemaVersion: 1, project, runId: record.runId, releaseId: manifest.releaseId,
    acceptedRunId: record.runId, semantics: pointerSemantics,
    target: 'test', mode: 'reference', coreHash: manifest.coreHash, migrations: migrationContract(manifest),
    action, previousReleaseId: previous?.releaseId ?? null, recoveredFrom, activatedAt: new Date().toISOString(),
    gate: action === 'release' ? 'same-manifest-current-source-full' : 'historical-same-manifest-full-compatible-schema',
    downtimeClaim: 'local-stop-start-not-zero-downtime' };
  validatePointer(pointer); writePrivate(resolve(local, 'current.json'), pointer); return pointer;
}
export async function gatedActivation(gate, activate) {
  const result = await gate();
  if (result?.passed !== true) throw new Error('RELEASE_GATE_REJECTED');
  return activate();
}
export async function release({ runId, releaseId, mode = 'learner' } = {}) {
  if (mode !== 'reference') throw new Error('LEARNER_RELEASE_TODO');
  return releaseLock(async () => {
    const { record } = metricRun(runId);
    if (record.releaseId !== releaseId) throw new Error('RELEASE_RUN_VERSION');
    const previous = currentPointer();
    const pointer = await gatedActivation(() => check({ level: 'release', mode, runId, releaseId }), () => {
      const { manifest } = fullPassed(releaseId); return activatePointer(record, manifest, 'release', previous);
    });
    console.info(JSON.stringify({ runId, releaseId, activated: true, previousReleaseId: pointer.previousReleaseId,
      basedOn: 'same-manifest-full', schema: '0001-0004', noAutomaticMigration: true }));
    return pointer;
  });
}
/** Historical rollback deliberately does not compare the present mutable source tree. */
export async function rollbackRun(runId, releaseId, { locked = false } = {}) {
  const work = async () => {
    const record = loadRun(runId); assertRunOwner(record);
    const current = verifyManifest(resolve(local, 'releases', record.releaseId), { materialized: true });
    const { manifest } = fullPassed(releaseId); assertSchemaCompatible(current, manifest);
    const previous = currentPointer(), started = performance.now();
    const recovered = await restartStack(runId, releaseId), readyMs = performance.now() - started;
    const business = await smoke(runId);
    if (!business.passed || business.releaseId !== releaseId) throw new Error('ROLLBACK_SMOKE_FAILED');
    const pointer = activatePointer(recovered, manifest, 'rollback', previous, current.releaseId);
    const report = { kind: 'ops-rollback-v1', runId, releaseId, failedOrPreviousReleaseId: current.releaseId, passed: true,
      readyMs, businessRecoveryMs: performance.now() - started, noAutomaticMigration: true,
      schema: '0001-0004-same-paths-and-SHA', currentSourceRequired: false, downtime: 'measured-stop-start-window-not-zero-downtime' };
    writePrivate(resolve(local, 'runs', runId, 'rollback-latest.json'), report);
    console.info(JSON.stringify(report)); return { pointer, report };
  };
  return locked ? work() : releaseLock(work);
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['reference', 'run-id', 'release-id', 'rollback']);
  if (args.reference !== true) throw new Error('EXPLICIT_REFERENCE_REQUIRED');
  if (args.rollback) {
    if (args['release-id']) throw new Error('ARGUMENTS'); await rollbackRun(args['run-id'], args.rollback);
  } else await release({ runId: args['run-id'], releaseId: args['release-id'], mode: 'reference' });
} catch (error) { failClosed(error); }
