import assert from 'node:assert/strict';
const names = ['01-browser-journeys', '02-release-and-proxy', '03-quality-gates', '04-observe-and-load', '05-rollback-and-restore'];
const argv = process.argv.slice(2); const reference = argv.includes('--reference');
if (argv.some(x => x !== '--reference' && !/^--stage=0[1-5]$/.test(x)) || new Set(argv).size !== argv.length || argv.filter(x => x.startsWith('--stage=')).length > 1) throw new Error('Use [--reference] [--stage=01..05].');
const selected = argv.find(x => x.startsWith('--stage='))?.slice(-2);
const hash = 'a'.repeat(64), other = 'b'.repeat(64);
const manifest = () => ({ releaseId: 'exercise-release', mode: 'reference', target: 'test', node: '24.21.0', files: ['projects/researchdesk/frontend/dist/ai-reference.html', 'projects/researchdesk/backend/dist/src/server.js', 'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py', ...[1, 2, 3, 4].map(n => `projects/researchdesk/backend/migrations/000${n}_test.sql`)].map(path => ({ path, sha256: hash })) });
const report = () => ({ level: 'full', releaseId: 'exercise-release', sourceTreeHash: hash, artifactHash: other, checks: ['type', 'unit', 'build', 'pg', 'redis', 'browser', 'restore'].map(name => ({ name, status: 'passed', releaseId: 'exercise-release', sourceTreeHash: hash, artifactHash: other })) });
let failures = 0;
for (const name of names.filter(x => !selected || x.startsWith(selected))) {
  try {
    const m = await import(new URL(`./${name}/${reference ? 'solution' : 'starter'}.mjs`, import.meta.url));
    if (name.startsWith('01')) {
      const task = { id: 'synthetic-task', status: 'succeeded', revision: 9, generation: 2 }, result = { taskId: task.id, revision: 9, generation: 2 };
      assert.equal(m.canPublishResult(task, result), true);
      for (const status of ['running', 'queued', 'cancel_requested', 'cancelled', 'failed']) assert.equal(m.canPublishResult({ ...task, status }, result), false);
      for (const patch of [{ taskId: 'other' }, { revision: 8 }, { generation: 1 }]) assert.equal(m.canPublishResult(task, { ...result, ...patch }), false);
      assert.equal(m.canPublishResult(null, result), false);
    } else if (name.startsWith('02')) {
      assert.equal(m.validateManifest(manifest()), true);
      for (const path of ['/etc/passwd', '../secret', 'projects/researchdesk/frontend/dist/.env', 'projects/researchdesk/backend/node_modules/a.js', 'projects/researchdesk/frontend/dist/assets/../secret', 'projects\\researchdesk\\backend\\dist\\src\\server.js']) { const v = manifest(); v.files.push({ path, sha256: hash }); assert.throws(() => m.validateManifest(v)); }
      const duplicate = manifest(); duplicate.files.push(duplicate.files[0]); assert.throws(() => m.validateManifest(duplicate));
      const missing = manifest(); missing.files.pop(); assert.throws(() => m.validateManifest(missing));
      assert.throws(() => m.validateManifest({ ...manifest(), target: 'dev' })); assert.throws(() => m.validateManifest({ ...manifest(), node: '20.20.2' }));
    } else if (name.startsWith('03')) {
      assert.equal(m.decideGate(report()).ready, true);
      const missing = report(); missing.checks.pop(); assert.deepEqual(m.decideGate(missing).missing, ['restore']);
      for (const status of ['failed', 'skipped', 'not-run']) { const v = report(); v.checks[5].status = status; assert.equal(m.decideGate(v).ready, false); }
      const foreign = report(); foreign.checks[0].releaseId = 'other'; assert.equal(m.decideGate(foreign).ready, false);
      const duplicate = report(); duplicate.checks.push(duplicate.checks[0]); assert.throws(() => m.decideGate(duplicate));
    } else if (name.startsWith('04')) {
      const samples = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(durationMs => ({ status: 'succeeded', durationMs })); samples.push({ status: 'timeout', durationMs: 9000 }, { status: 'failed', durationMs: 100 });
      const v = m.summarize(samples); assert.equal(v.total, 12); assert.equal(v.counts.succeeded, 10); assert.equal(v.errorRate, 2 / 12); assert.equal(v.p50, 5); assert.equal(v.p95, 10);
      assert.equal(m.summarize([]).p95, null); assert.equal(m.summarize([{ status: 'failed', durationMs: 10 }]).p50, null);
      for (const durationMs of [-1, NaN, Infinity]) assert.throws(() => m.summarize([{ status: 'succeeded', durationMs }]));
      assert.throws(() => m.summarize(Array.from({ length: 201 }, () => ({ status: 'succeeded', durationMs: 1 }))));
    } else {
      const active = { target: 'test', mode: 'reference', node: '24.21.0', lockHash: hash, schemaDigest: other }, candidate = { ...active, compatibleSchemaDigests: [other] };
      assert.equal(m.canRollback(active, candidate), true); assert.equal(m.canRollback(active, { ...candidate, compatibleSchemaDigests: [hash] }), false); assert.equal(m.canRollback(active, { ...candidate, lockHash: other }), false); assert.equal(m.canRollback(active, { ...candidate, target: 'dev' }), false);
      const expected = { users: 1, documents: 2, tasks: 3, sources: 2, checkpoints: 3, pendingWrites: 1, contentHash: hash };
      assert.equal(m.restorationMatches(expected, { ...expected }), true);
      assert.equal(m.restorationMatches(expected, { ...expected, contentHash: other }), false); assert.equal(m.restorationMatches(expected, { ...expected, pendingWrites: 0 }), false);
      assert.throws(() => m.restorationMatches(expected, { ...expected, privateConfig: 'forbidden' })); assert.throws(() => m.restorationMatches(expected, { ...expected, tasks: -1 }));
    }
    console.info(`${name}: passed (${reference ? 'explicit reference' : 'learner'})`);
  } catch (error) { failures++; console.error(`${name}: failed — ${error instanceof Error ? error.message : 'unknown'}`); }
}
if (failures) process.exitCode = 1;
