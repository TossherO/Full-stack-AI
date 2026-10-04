import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, writeFileSync, symlinkSync, lstatSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, releaseProject, artifactPathAllowed, percentile, argumentsOf, nodeCheck, sourceTreeHash, prepare, digest, writePrivate, verifyManifest, dependencyTreeHash, safePath } from '../environments/ops/lib.mjs';
import { liveEvidence } from '../environments/ops/native-ops-control.mjs';
import { operationLabel } from '../projects/researchdesk/backend/dist/src/ops/infrastructure/observability.js';
function cleanOwnFixtureAfter(t, directory) {
  const created = lstatSync(directory);
  t.after(() => {
    safePath(directory);
    const current = lstatSync(directory);
    assert.ok(current.isDirectory() && !current.isSymbolicLink(), 'fixture root must remain a regular directory');
    assert.equal(current.uid, process.getuid(), 'fixture root ownership changed');
    assert.equal(current.dev, created.dev, 'fixture root device changed');
    assert.equal(current.ino, created.ino, 'fixture root identity changed');
    // The exact fresh UUID tree is ours; rm removes internal symlinks without following their targets.
    rmSync(directory, { recursive: true, force: false });
  });
}
test('fixed Node, bounded CLI and no silent profile fallback', () => {
  nodeCheck(); assert.deepEqual(argumentsOf(['--reference', '--run-id=run-example'], ['reference', 'run-id']), { reference: true, 'run-id': 'run-example' });
  for (const args of [['--bad'], ['--reference', '--reference'], ['--reference=false'], ['run-example']]) assert.throws(() => argumentsOf(args, ['reference']));
});
test('artifact whitelist excludes secrets, private inputs, tests and dependency directories', () => {
  for (const path of ['.env', 'temp/秋招简历.pdf', 'environments/backend/.env.test', '../README.md', 'projects/researchdesk/backend/dist/tests/fake.js', 'projects/researchdesk/backend/node_modules/index.js', 'projects/researchdesk/frontend/dist/.env', 'projects/researchdesk/frontend/dist/assets/test.js/../../secret']) assert.equal(artifactPathAllowed(path), false, path);
  for (const path of ['.nvmrc', 'projects/researchdesk/frontend/dist/ai-reference.html', 'projects/researchdesk/backend/dist/src/ai/worker.js', 'projects/researchdesk/backend/migrations/0004_ai_tasks.sql', 'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py', 'environments/ops/Caddyfile.reference']) assert.equal(artifactPathAllowed(path), true, path);
});
test('nearest-rank quantiles define empty/one sample and reject invalid numbers', () => {
  assert.equal(percentile([], .95), null); assert.equal(percentile([4], .95), 4); assert.equal(percentile([1, 9, 2, 8, 3], .5), 3);
  assert.throws(() => percentile([NaN], .95)); assert.throws(() => percentile([-1], .95));
});
test('operation labels never contain user IDs or query data', () => {
  assert.equal(operationLabel('/api/ai/v1/tasks/private-owner'), 'ai-task'); assert.equal(operationLabel('/api/not-known?password=secret'), 'other');
});
test('source identity is deterministic without reading env/temp/installed artifacts', () => {
  const first = sourceTreeHash(); assert.match(first, /^[a-f0-9]{64}$/); assert.equal(sourceTreeHash(), first);
});
test('Caddy explicitly binds loopback, preserves API paths and keeps admin off', () => {
  for (const mode of ['learner', 'reference']) {
    const text = readFileSync(resolve(root, `environments/ops/Caddyfile.${mode}`), 'utf8');
    for (const fragment of ['admin off', 'auto_https off', 'bind 127.0.0.1', 'handle /api/*', 'file_server']) assert.ok(text.includes(fragment));
    assert.equal(/handle_path|0\.0\.0\.0|flush_interval|try_files/.test(text), false);
  }
});
test('restore implementation is separate from reset/old six-table evidence', () => {
  assert.ok(existsSync(resolve(root, 'scripts/ops-restore.mjs')));
  const text = readFileSync(resolve(root, 'scripts/ops-restore.mjs'), 'utf8');
  assert.ok(text.includes('pg_export_snapshot') || text.includes('snapshot = await freeze'));
  assert.ok(text.includes('NOLOGIN')); assert.ok(text.includes('repositoryReadOnlyEqual'));
  assert.equal(text.includes('resetTestDatabase'), false);
});
test('manifest tampering, missing history and unexpected runtime files fail closed', t => {
  prepare(); const releaseId = `release-unit-${randomUUID()}`, directory = resolve(local, 'releases', releaseId);
  mkdirSync(directory, { mode: 0o700 });
  cleanOwnFixtureAfter(t, directory);
  const paths = ['.nvmrc', 'projects/researchdesk/backend/package-lock.json', 'projects/researchdesk/backend/dist/src/server.js', 'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py',
    ...['index', 'reference', 'integration', 'integration-reference', 'data', 'data-reference', 'ai', 'ai-reference'].map(n => `projects/researchdesk/frontend/dist/${n}.html`),
    ...['0001_business', '0002_sessions', '0003_data_tasks', '0004_ai_tasks'].map(n => `projects/researchdesk/backend/migrations/${n}.sql`)];
  const files = paths.sort().map(path => { const file = resolve(directory, path); mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); const body = 'synthetic structure only; never runnable\n'; writeFileSync(file, body, { mode: 0o600 }); return { path, size: Buffer.byteLength(body), sha256: digest(body) }; });
  const manifest = { schemaVersion: 1, project: releaseProject, releaseId, mode: 'reference', target: 'test', node: process.version, sourceTreeHash: '0'.repeat(64), coreHash: digest(JSON.stringify(files)), files, syntheticStructureTest: true, gateStatus: 'not-run' };
  const save = value => writePrivate(resolve(directory, 'manifest.json'), value);
  save(manifest); assert.equal(verifyManifest(directory).releaseId, releaseId);
  save({ ...manifest, coreHash: 'f'.repeat(64) }); assert.throws(() => verifyManifest(directory), /MANIFEST_CORE_HASH/);
  const missing = files.filter(f => !f.path.endsWith('0004_ai_tasks.sql'));
  save({ ...manifest, files: missing, coreHash: digest(JSON.stringify(missing)) }); assert.throws(() => verifyManifest(directory), /MIGRATION_HISTORY_REQUIRED/);
  save(manifest); writeFileSync(resolve(directory, 'unexpected.log'), 'own unit runtime fixture', { mode: 0o600 }); assert.throws(() => verifyManifest(directory), /ARTIFACT_EXTRA_FILE/);
  writeFileSync(resolve(directory, files[0].path), 'tampered own unit fixture', { mode: 0o600 }); assert.throws(() => verifyManifest(directory), /ARTIFACT_HASH/);
});
test('production dependency digest detects drift and rejects escaping links', t => {
  prepare(); const directory = resolve(local, 'tools', `dependency-unit-${randomUUID()}`); mkdirSync(directory, { mode: 0o700 });
  cleanOwnFixtureAfter(t, directory);
  const file = resolve(directory, 'module.js'); writeFileSync(file, 'fixture v1', { mode: 0o600 });
  const first = dependencyTreeHash(directory); assert.equal(dependencyTreeHash(directory), first);
  writeFileSync(file, 'fixture v2', { mode: 0o600 }); assert.notEqual(dependencyTreeHash(directory), first);
  symlinkSync(resolve(root, '.nvmrc'), resolve(directory, 'escape')); assert.throws(() => dependencyTreeHash(directory), /DEPENDENCY_LINK_BOUNDARY/);
});
test('an unrelated live PID is refused without sending a signal', () => {
  assert.throws(() => liveEvidence({ pid: process.pid, startTicks: '0', binary: '/not-our-process', argv: [], cwd: root }), /PID_OWNERSHIP/);
});
test('fixed licenses, upstream hashes and reference exercises are executable contracts', () => {
  for (const path of ['resources/ops/verify.mjs', 'labs/ops/check.mjs', 'projects/researchdesk/e2e/package-lock.json', 'environments/ops/tools.lock.json', '.github/workflows/ops-reference.yml']) assert.ok(existsSync(resolve(root, path)), path);
  const workflow = readFileSync(resolve(root, '.github/workflows/ops-reference.yml'), 'utf8');
  assert.ok(workflow.includes('contents: read')); assert.equal(/pull_request_target|workflow_run|services:|container:/.test(workflow), false);
  for (const match of workflow.matchAll(/uses:\s+[^\s@]+@([^\s]+)/g)) assert.match(match[1], /^[a-f0-9]{40}$/);
  assert.ok(workflow.includes('ops-ci-public/summary.json'));
});
