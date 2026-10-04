import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, backend, frontend, aiPython, prepare, command, digest, privateFile, idPattern, sourceTreeHash, verifyManifest, writePrivate, readPrivate, argumentsOf, entry, failClosed } from '../environments/ops/lib.mjs';
import { loadRun } from '../environments/ops/native-ops-control.mjs';

export const requiredFullChecks = Object.freeze(['artifact-http-smoke', 'browser-three-runs', 'synthetic-ai-restore', 'scoped-pg-data-ai', 'python-pg', 'finite-observability', 'bounded-load']);
export function artifactBinding(directory, manifest) {
  const bytes = readFileSync(privateFile(resolve(directory, 'manifest.json')));
  if (JSON.stringify(JSON.parse(bytes)) !== JSON.stringify(manifest)) throw new Error('GATE_ARTIFACT_DRIFT');
  return { releaseId: manifest.releaseId, coreHash: manifest.coreHash, sourceTreeHash: manifest.sourceTreeHash, manifestHash: digest(bytes) };
}
export function assertArtifactBinding(expected, actual) {
  if (!expected || !actual || !idPattern.test(expected.releaseId)
    || ['coreHash', 'sourceTreeHash', 'manifestHash'].some(key => !/^[a-f0-9]{64}$/.test(expected[key]))
    || ['releaseId', 'coreHash', 'sourceTreeHash', 'manifestHash'].some(key => expected[key] !== actual[key])) throw new Error('GATE_ARTIFACT_DRIFT');
  return actual;
}
export function assertEvidenceBinding(evidence, binding, runId) {
  if (!evidence || evidence.passed !== true || !idPattern.test(runId) || evidence.runId !== runId
    || ['releaseId', 'coreHash', 'sourceTreeHash'].some(key => evidence[key] !== binding[key])) throw new Error('GATE_EVIDENCE_BINDING');
  return evidence;
}
export function assertFullGateEvidence(full, binding, mode) {
  if (full?.schemaVersion !== 1 || full.level !== 'full' || full.mode !== mode || full.passed !== true
    || ['releaseId', 'coreHash', 'sourceTreeHash', 'manifestHash'].some(key => full[key] !== binding[key])
    || !Array.isArray(full.checks) || full.checks.some(c => c.status !== 'passed')
    || requiredFullChecks.some(name => !full.checks.some(c => c.name === name))) throw new Error('RELEASE_GATE_REJECTED');
  return full;
}
export async function check({ level = 'fast', mode = 'learner', runId, releaseId } = {}) {
  prepare(); if (!['fast', 'full', 'release'].includes(level) || !['reference', 'learner'].includes(mode)) throw new Error('GATE_PROFILE');
  const report = { schemaVersion: 1, reportId: randomUUID(), level, mode, releaseId: releaseId ?? null, sourceTreeHash: sourceTreeHash(), startedAt: new Date().toISOString(), checks: [], passed: false, excluded: ['legacy-fixed-seed-contract', 'legacy-reset-data-http-smoke'], remoteCI: 'not-run' };
  const reference = mode === 'reference';
  const step = (name, binary, args, opts = {}) => { try { command(binary, args, opts); report.checks.push({ name, status: 'passed' }); } catch (e) { report.checks.push({ name, status: 'failed' }); throw e; } };
  const suffix = reference ? 'reference' : 'learner';
  let binding, fullRun, directory;
  try {
    if (command('npm', ['--version'], { quiet: true }) !== '11.19.0') throw new Error('NPM_VERSION');
    report.checks.push({ name: 'fixed-node-npm', status: 'passed' });
    if (level !== 'fast') {
      if (!idPattern.test(releaseId)) throw new Error('GATE_PROFILE');
      if (level === 'full') {
        fullRun = loadRun(runId);
        if (fullRun.mode !== mode || fullRun.releaseId !== releaseId) throw new Error('GATE_ARTIFACT_DRIFT');
      }
      directory = resolve(local, 'releases', releaseId);
      const manifest = verifyManifest(directory, { materialized: true });
      if (manifest.mode !== mode || manifest.target !== 'test' || manifest.sourceTreeHash !== report.sourceTreeHash) throw new Error('GATE_ARTIFACT_DRIFT');
      binding = artifactBinding(directory, manifest); report.coreHash = binding.coreHash; report.manifestHash = binding.manifestHash;
    }
    if (level !== 'release') {
      step('backend-types', 'npm', ['run', 'typecheck'], { cwd: backend });
      step('backend-pure', process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/unit', 'tests/data/contracts.test.ts', 'tests/ai/contracts.test.ts', 'tests/ops'], { cwd: backend, env: { DATA_IMPLEMENTATION: suffix, AI_IMPLEMENTATION: suffix } });
      step('backend-build', 'npm', ['run', 'build'], { cwd: backend });
      step('ops-structure', process.execPath, ['--test', '--test-isolation=none', 'scripts/ops-package.test.mjs'], { cwd: root });
      step('ops-release-safety', process.execPath, ['--test', 'scripts/ops-release.test.mjs']);
      step('ops-integrity-safety', process.execPath, ['--test', 'scripts/ops-integrity.test.mjs']);
      step('ops-controller-safety', process.execPath, ['--test', 'environments/ops/native-ops-control.test.mjs']);
      step('ops-ci-guard', process.execPath, ['--test', 'scripts/ops-ci-run.test.mjs']);
      step('ops-aggregate-safety', process.execPath, ['--test', 'scripts/ops-verify.test.mjs']);
      step('restore-pure', process.execPath, ['scripts/ops-restore.test.mjs'], { cwd: root });
      step('ops-upstream-integrity', process.execPath, ['resources/ops/verify.mjs']);
      step('browser-types', 'npm', ['run', 'typecheck'], { cwd: resolve(root, 'projects/researchdesk/e2e') });
      step('browser-report-contract', process.execPath, ['--test', 'projects/researchdesk/e2e/tests/report-contract.test.mjs']);
      step('ops-exercises', process.execPath, ['labs/ops/check.mjs', ...(reference ? ['--reference'] : [])]);
      step('redis-controller-pure', process.execPath, ['--test', 'environments/data/native-redis-control.test.mjs']);
      step('frontend-types', 'npm', ['run', 'typecheck'], { cwd: frontend });
      for (const name of ['test:' + (reference ? 'reference' : 'run'), 'test:integration', `test:data:${suffix}`, `test:ai:${suffix}`]) step(`frontend-${name}`, 'npm', ['run', name], { cwd: frontend });
      step('python-pure', process.execPath, [resolve(root, 'scripts/ai-python-tests.mjs'), ...(reference ? ['--reference'] : [])]);
      step('python-ruff', aiPython, ['-m', 'ruff', 'check', 'src', 'tests'], { cwd: resolve(root, 'projects/researchdesk/ai-service') });
      step('fake-evaluation', process.execPath, [resolve(root, 'scripts/ops-eval.mjs')]);
      step('metrics-pure', process.execPath, ['--test', 'environments/ops/metrics.test.mjs']);
      step('frontend-build', 'npm', ['run', 'build'], { cwd: frontend, env: { VITE_BACKEND_MODE: mode } });
    }
    if (level === 'full') {
      const run = fullRun;
      step('scoped-pg-data-ai', process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/integration/api.test.ts', 'tests/data', 'tests/ai'], { cwd: backend, env: { BACKEND_TEST_IMPLEMENTATION: suffix, DATA_IMPLEMENTATION: suffix, AI_IMPLEMENTATION: suffix }, timeout: 180000 });
      step('python-pg', process.execPath, [resolve(root, 'scripts/ai-python-tests.mjs'), ...(reference ? ['--reference'] : []), '--postgres'], { timeout: 120000 });
      for (const [name, filename, validate] of [
        ['artifact-http-smoke', 'http-smoke.json', r => r.passed === true && r.releaseId === releaseId],
        ['browser-three-runs', 'browser-summary.json', r => r.passed === true && r.rounds === 3 && r.retries === 0 && r.negativeFailed === true && r.releaseId === releaseId],
        ['synthetic-ai-restore', 'restore-summary.json', r => r.passed === true && r.actualPostgresSaver === true && r.repositoryReadOnlyEqual === true && r.releaseId === releaseId],
        ['finite-observability', 'observe-latest.json', r => r.passed === true && r.releaseId === releaseId && r.runId === runId],
        ['bounded-load', 'load-latest.json', r => r.passed === true && r.releaseId === releaseId && r.runId === runId],
      ]) {
        const file = resolve(local, 'runs', runId, filename); const evidence = existsSync(file) ? readPrivate(file) : null;
        const ok = evidence !== null && validate(evidence); report.checks.push({ name, status: ok ? 'passed' : 'pending' });
        if (!ok) throw new Error('GATE_REQUIRED_PENDING');
        assertEvidenceBinding(evidence, binding, run.runId);
        if (name === 'browser-three-runs') (await import('./ops-e2e.mjs')).validateAggregate(evidence, releaseId, { client: evidence.client });
      }
    }
    if (level === 'release') {
      const full = readPrivate(resolve(local, 'reports', `full-${releaseId}.json`));
      assertFullGateEvidence(full, binding, mode);
      report.checks.push({ name: 'same-manifest-full', status: 'passed' });
    }
    if (sourceTreeHash() !== report.sourceTreeHash) throw new Error('SOURCE_DRIFT_DURING_GATE');
    if (binding) assertArtifactBinding(binding, artifactBinding(directory, verifyManifest(directory, { materialized: true })));
    report.passed = true;
    console.info(JSON.stringify({ level, mode, passed: true, checks: report.checks.length, pg: level === 'fast' ? 'not-run' : 'see-full-gate', browser: level === 'fast' ? 'not-run' : 'see-browser-summary' }));
    return report;
  } finally {
    report.completedAt = new Date().toISOString();
    writePrivate(resolve(local, 'reports', `gate-${level}-${mode}-${report.reportId}.json`), report, true);
    writePrivate(resolve(local, 'reports', `gate-${level}-${mode}.json`), report);
    if (report.passed && level === 'full') writePrivate(resolve(local, 'reports', `full-${releaseId}.json`), report);
  }
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['reference', 'level', 'run-id', 'release-id']);
  await check({ level: args.level ?? 'fast', mode: args.reference ? 'reference' : 'learner', runId: args['run-id'], releaseId: args['release-id'] });
} catch (e) { failClosed(e); }
