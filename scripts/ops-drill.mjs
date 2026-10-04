import { existsSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { local, digest, safePath, writePrivate, verifyManifest, idPattern, argumentsOf, entry, failClosed } from '../environments/ops/lib.mjs';
import { loadRun, restartStack, freezeStack, safeFailureClass } from '../environments/ops/native-ops-control.mjs';
import { metricRun } from '../environments/ops/metrics-runtime.mjs';
import { fullPassed, assertSchemaCompatible, releaseLock, assertRunOwner, rollbackRun } from './ops-release.mjs';

const serverPath = 'projects/researchdesk/backend/dist/src/server.js';
export function restartFailureReceipt(error, observedReleaseId, candidateId) {
  if (!idPattern.test(observedReleaseId) || !idPattern.test(candidateId)) throw new Error('DRILL_RESTART_RECEIPT');
  const receipt = { restartFailureClass: safeFailureClass(error), restartObservedReleaseId: observedReleaseId,
    restartStage: ['candidate-materialization', 'baseline-freeze', 'candidate-start'].includes(error?.restartStage)
      ? error.restartStage : observedReleaseId === candidateId ? 'candidate-configure-or-start' : 'baseline-before-switch' };
  for (const [source, target] of [['originalFailureCode', 'restartOriginalFailureClass'], ['cleanupFailureCode', 'restartCleanupFailureClass']])
    if (error?.[source] !== undefined) receipt[target] = safeFailureClass({ message: error[source] });
  return receipt;
}
export function badManifest(base, candidateId, serverBytes) {
  if (!idPattern.test(candidateId) || !candidateId.startsWith('bad-') || candidateId === base.releaseId) throw new Error('DRILL_CANDIDATE_ID');
  const manifest = structuredClone(base), item = manifest.files.find(f => f.path === serverPath);
  if (!item || !serverBytes.toString().startsWith('process.exit(42);\n')) throw new Error('DRILL_BAD_FIXTURE');
  item.sha256 = digest(serverBytes); item.size = Buffer.byteLength(serverBytes);
  manifest.releaseId = candidateId; manifest.createdAt = new Date().toISOString();
  manifest.coreHash = digest(JSON.stringify(manifest.files)); manifest.gateStatus = 'synthetic-bad-startup-not-fullpassed';
  manifest.rollbackTarget = base.releaseId; manifest.syntheticBadStartup = true; manifest.syntheticBaseReleaseId = base.releaseId;
  assertSchemaCompatible(manifest, base); return manifest;
}
export function createBadCandidate(base, candidateId) {
  const source = safePath(resolve(local, 'releases', base.releaseId)), destination = safePath(resolve(local, 'releases', candidateId));
  if (existsSync(destination)) throw new Error('DRILL_CANDIDATE_EXISTS');
  const verified = verifyManifest(source, { materialized: true });
  if (verified.coreHash !== base.coreHash || verified.sourceTreeHash !== base.sourceTreeHash) throw new Error('DRILL_BASELINE_DRIFT');
  base = verified; // Copy only the independently verified manifest allowlist, never arbitrary supplied paths.
  const bytes = Buffer.concat([Buffer.from('process.exit(42);\n'), readFileSync(resolve(source, serverPath))]);
  const manifest = badManifest(base, candidateId, bytes);
  mkdirSync(destination, { mode: 0o700 });
  for (const item of base.files) {
    const from = safePath(resolve(source, item.path)), to = safePath(resolve(destination, item.path));
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    if (item.path === serverPath) writePrivate(to, bytes.toString(), true);
    else copyFileSync(from, to);
  }
  // Only a new explicit candidate artifact is changed; no source/env/DB/node_modules copy.
  writePrivate(resolve(destination, 'manifest.json'), manifest, true);
  verifyManifest(destination); return manifest;
}
export async function drill({ runId, previousReleaseId, candidateId = `bad-${randomUUID()}`, mode = 'learner' } = {}) {
  if (mode !== 'reference') throw new Error('LEARNER_DRILL_TODO');
  if (!idPattern.test(runId) || !idPattern.test(previousReleaseId) || !idPattern.test(candidateId)
    || !candidateId.startsWith('bad-')) throw new Error('DRILL_PROFILE');
  return releaseLock(async () => {
    const started = performance.now(), startedAt = new Date().toISOString();
    const report = { kind: 'ops-drill-v1', runId, previousReleaseId, candidateId, startedAt, passed: false,
      injectedExitCode: 42, actualExitCode: null, noAutomaticMigration: true, candidateIsFullPassed: false,
      claim: 'synthetic-startup-failure-stop-start-recovery-not-zero-downtime', artifactRetained: true };
    let baselineValidated = false;
    try {
      const { record } = metricRun(runId); assertRunOwner(record);
      if (record.releaseId !== previousReleaseId) throw new Error('DRILL_BASELINE_RUN');
      const { manifest: previous } = fullPassed(previousReleaseId);
      baselineValidated = true;
      const candidate = createBadCandidate(previous, candidateId); assertSchemaCompatible(candidate, previous);
      let failure;
      try { await restartStack(runId, candidateId); } catch (error) { failure = error; }
      if (!failure) throw new Error('DRILL_CANDIDATE_DID_NOT_FAIL');
      const failed = loadRun(runId);
      Object.assign(report, restartFailureReceipt(failure, failed.releaseId, candidateId));
      if (failed.releaseId !== candidateId || !['CHILD_EXIT', 'STACK_CHILD_EXIT'].includes(failure.message)) throw new Error('DRILL_CANDIDATE_FAILURE_NOT_OBSERVED');
      report.candidateFailureObserved = true; report.failureClass = failure.message;
      report.candidateFailureAt = new Date().toISOString();
      const expectedBackend = resolve(local, 'releases', candidateId, 'projects/researchdesk/backend');
      const api = failed.processes.find(p => p.component === 'api' && p.cwd === expectedBackend)
        ?? failed.failedChildren?.findLast(p => p.component === 'api' && p.cwd === expectedBackend);
      if (api?.exitCode === undefined) throw new Error('DRILL_EXIT_CODE_MISSING');
      report.actualExitCode = api.exitCode; if (api.exitCode !== 42) throw new Error('DRILL_EXIT_CODE_MISMATCH');
      await freezeStack(runId); report.candidateFrozen = true;
      const recovery = await rollbackRun(runId, previousReleaseId, { locked: true });
      report.recoveredReleaseId = recovery.pointer.releaseId; report.rollback = recovery.report;
      report.recoveredAt = new Date().toISOString(); report.elapsedMs = performance.now() - started;
      report.passed = recovery.report.passed && recovery.pointer.releaseId === previousReleaseId;
      console.info(JSON.stringify(report)); return report;
    } catch (error) {
      report.failureClass = /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'DRILL_FAILED';
      // Even an unexpected candidate outcome must not leave that candidate serving.
      // Recovery is attempted once, only after the exact historical baseline was verified.
      if (baselineValidated) try {
        const current = loadRun(runId);
        if (current.releaseId === candidateId) {
          await freezeStack(runId); report.candidateFrozen = true;
          const recovery = await rollbackRun(runId, previousReleaseId, { locked: true });
          report.emergencyRecovery = recovery.report; report.recoveredReleaseId = recovery.pointer.releaseId;
        }
      } catch (recoveryError) {
        report.recoveryFailureClass = /^[A-Z_]+$/.test(recoveryError?.message ?? '') ? recoveryError.message : 'RECOVERY_FAILED';
      }
      throw error;
    } finally {
      report.elapsedMs ??= performance.now() - started; report.completedAt = new Date().toISOString();
      writePrivate(resolve(local, 'runs', runId, `drill-${randomUUID()}.json`), report, true);
      writePrivate(resolve(local, 'runs', runId, 'drill-latest.json'), report);
    }
  });
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['reference', 'run-id', 'previous', 'candidate-id']);
  if (args.reference !== true) throw new Error('EXPLICIT_REFERENCE_REQUIRED');
  await drill({ runId: args['run-id'], previousReleaseId: args.previous, candidateId: args['candidate-id'], mode: 'reference' });
} catch (error) { failClosed(error); }
