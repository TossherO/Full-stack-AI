import test from 'node:test';
import assert from 'node:assert/strict';
import filesystem, { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync, readdirSync, openSync, closeSync, chmodSync, lstatSync, constants } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { Script } from 'node:vm';
import pathModule from 'node:path';
import crypto from 'node:crypto';
import { createServer } from 'node:net';
import { project, gib, sha, allowedPublic, safePath, publicFiles, sourceIdentity, sourceRows, exportRows, documentFiles, validateRows, validateManifest, resourceCheck, treeBytes, testPgSocketPath, postgresSocketClaim, validateOutputSocketClaims, rebuildErrorEvidence, validateLock, processBirth, assertFreePorts, assertStopClaim, assertOwnedTool, assertScopedOpsRun, scopedOpsRunClosed, npmShimSource, pipCommandArguments, windowsNpmArchives, verifyWindowsNpmArchive, retryWindowsTgz35, boundedWindowsTgzTransfer, assertNewWindowsCacheOwner, windowsOfflineNpmrc, windowsCacacheImporterSource, windowsOfflineCachePowerShell } from '../tools/rebuild-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
test('C4 public positive allowlist denies private/build/history paths and traversal', () => {
  for (const path of ['.local/backend/data', 'temp/秋招简历.pdf', 'projects/researchdesk/backend/node_modules/pg.js', 'environments/ai/.env.test', 'environments/backend/.setup.test', 'projects/researchdesk/ai-service/__pycache__/a.pyc', '../.nvmrc', 'scripts/../../temp/a', 'scripts/a.log', '/scripts/a.mjs', 'scripts\\a.mjs', '.git/config', 'projects/researchdesk/e2e/test-results/a.json', 'docs/my-private-notes.md', 'docs/capstone/README.md']) assert.equal(allowedPublic(path), false, path);
  for (const path of ['.nvmrc', '.github/workflows/ops-reference.yml', 'scripts/ops-verify.mjs', 'projects/researchdesk/backend/tests/ai/contract.test.ts', 'resources/ops/verify.mjs', 'labs/capstone/tools/rebuild.mjs', ...documentFiles]) assert.equal(allowedPublic(path), true, path);
});
test('C4 export includes only the twelve declared central documents, without traversing user notes', () => {
  const tmp = mkdtempSync('/tmp/rd-capstone-docs-test-');
  mkdirSync(resolve(tmp, 'docs'));
  mkdirSync(resolve(tmp, 'resources/ops'), { recursive: true });
  writeFileSync(resolve(tmp, '.nvmrc'), 'v24.21.0\n');
  for (const path of documentFiles) writeFileSync(resolve(tmp, path), `# ${path}\n\npublic\n`);
  writeFileSync(resolve(tmp, 'docs/my-private-notes.md'), 'not for export');
  symlinkSync('/tmp', resolve(tmp, 'docs/additional-user-tree'));
  const rows = exportRows(tmp);
  assert.equal(documentFiles.length, 12);
  assert.deepEqual(rows.filter(row => row.path.startsWith('docs/')).map(row => row.path), [...documentFiles].sort());
  assert.equal(rows.some(row => row.path.includes('private') || row.path.includes('additional-user-tree')), false);
  assert.deepEqual(sourceRows(tmp).map(([path]) => path), ['.nvmrc']);
  assert.deepEqual(validateRows(rows), rows);
});
test('C4 traversal validates expected SHA/bytes and refuses duplicate rows', () => {
  const row = { path: '.nvmrc', sha256: 'a'.repeat(64), bytes: 10 };
  assert.deepEqual(validateRows([row]), [row]);
  for (const value of [[], [row, row], [{ ...row, sha256: 'hash' }], [{ ...row, bytes: -1 }], [{ ...row, path: 'temp/private.pdf' }]]) assert.throws(() => validateRows(value), /REBUILD_EXPORT_ROWS/);
});
test('C4 source identity matches public ops algorithm exactly without services/env', async () => {
  const { sourceTreeHash } = await import('../../../environments/ops/lib.mjs');
  assert.equal(sourceIdentity(root), sourceTreeHash()); assert.ok(sourceRows(root).length > 100);
});
test('C4 source export refuses visible symlinks, never descends hidden private fixture trees', () => {
  const tmp = mkdtempSync('/tmp/rd-capstone-test-');
  mkdirSync(resolve(tmp, 'scripts')); mkdirSync(resolve(tmp, 'scripts/.private'));
  writeFileSync(resolve(tmp, 'scripts/a.mjs'), 'public');
  symlinkSync('/tmp', resolve(tmp, 'scripts/.private/ignored'));
  assert.deepEqual(publicFiles(tmp, 'scripts'), ['scripts/a.mjs']);
  symlinkSync(resolve(tmp, 'scripts/a.mjs'), resolve(tmp, 'scripts/visible-link'));
  assert.throws(() => publicFiles(tmp, 'scripts'), /REBUILD_PATH_SYMLINK/);
  // Exact tiny synthetic fixtures retained for review; no recursive temp deletion.
});
test('C4 path contract denies sibling-prefix escape and symlinked ancestor', () => {
  const tmp = mkdtempSync('/tmp/rd-capstone-path-test-');
  assert.throws(() => safePath(tmp + '-outside/a', tmp), /REBUILD_PATH_BOUNDARY/);
  assert.throws(() => safePath(resolve(tmp, '../outside'), tmp), /REBUILD_PATH_BOUNDARY/);
  symlinkSync('/tmp', resolve(tmp, 'link'));
  assert.throws(() => safePath(resolve(tmp, 'link/a'), tmp), /REBUILD_PATH_SYMLINK/);
});
test('C4 marker is bound to new workspace/source/uid and cannot claim remote/public/real proof', () => {
  const m = { schemaVersion: 1, project, level: 'R2', runId: 'rebuild-12345678-1234-4234-8234-123456789012', workspace: '/tmp/rd-capstone-ABC123', uid: 1000, sourceTreeHash: 'a'.repeat(64),
    status: 'pending', byteLimit: 4 * gib, reused: ['same OS'], hostFresh: false, remoteCI: 'not-run', publication: 'not-run', realAI: 'not-run', publicFiles: [{ path: '.nvmrc', sha256: 'b'.repeat(64), bytes: 10 }] };
  const context = { workspace: m.workspace, uid: 1000, sourceHash: m.sourceTreeHash };
  assert.equal(validateManifest(m, context), m);
  for (const patch of [{ workspace: root }, { sourceTreeHash: 'c'.repeat(64) }, { uid: 0 }, { hostFresh: true }, { remoteCI: 'passed' }, { publication: 'passed' }, { realAI: 'passed' }, { level: 'R1' }, { status: 'green' }, { byteLimit: 9 * gib }]) assert.throws(() => validateManifest({ ...m, ...patch }, context), /REBUILD_MANIFEST_IDENTITY/);
});
test('C4 resource minimum and material upper bound fail closed', () => {
  assert.equal(resourceCheck({ availableDisk: 7 * gib, availableMemory: 3 * gib, bytes: 1 * gib }).byteLimit, 4 * gib);
  for (const patch of [{ availableDisk: 5 * gib }, { availableMemory: gib }, { bytes: 4 * gib + 1 }, { bytes: -1 }, { availableDisk: NaN }]) assert.throws(() => resourceCheck({ availableDisk: 7 * gib, availableMemory: 3 * gib, bytes: 0, ...patch }), /REBUILD_RESOURCE_BUDGET/);
});
test('C4 descriptor scanner actually counts a directory tree beyond Linux PATH_MAX and closes every descriptor', () => {
  const tmp = mkdtempSync('/tmp/rd-capstone-deep-test-'), flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  let fd = openSync(tmp, flags), logical = tmp;
  try {
    for (let depth = 0; depth < 650; depth++) {
      const path = `/proc/self/fd/${fd}/confdir3`; mkdirSync(path, { mode: 0o700 });
      const next = openSync(path, flags); closeSync(fd); fd = next; logical += '/confdir3';
    }
    writeFileSync(`/proc/self/fd/${fd}/counted.bin`, Buffer.alloc(12345), { mode: 0o600 });
  } finally { closeSync(fd); }
  assert.ok(logical.length > 4096);
  assert.throws(() => filesystem.lstatSync(logical), error => error.code === 'ENAMETOOLONG');
  const descriptors = readdirSync('/proc/self/fd').length;
  assert.equal(treeBytes(tmp), 12345);
  assert.equal(readdirSync('/proc/self/fd').length, descriptors);
  // Tiny actual long-directory fixture is retained, not recursively removed.
});
test('C4 runtime output links remain bounded, including canonical intermediary escapes; safety failure closes FDs', () => {
  const tmp = mkdtempSync('/tmp/rd-capstone-scan-test-');
  mkdirSync(resolve(tmp, 'safe')); writeFileSync(resolve(tmp, 'safe/count.bin'), 'count');
  symlinkSync('safe/count.bin', resolve(tmp, 'internal')); symlinkSync('safe/missing.bin', resolve(tmp, 'dangling'));
  assert.equal(treeBytes(tmp), 5);
  symlinkSync('/dev/null', resolve(tmp, 'outside'));
  const descriptors = readdirSync('/proc/self/fd').length;
  for (let attempt = 0; attempt < 3; attempt++) assert.throws(() => treeBytes(tmp), /REBUILD_OUTPUT_LINK_ESCAPE/);
  assert.equal(readdirSync('/proc/self/fd').length, descriptors);
  const indirect = mkdtempSync('/tmp/rd-capstone-indirect-test-');
  mkdirSync(resolve(indirect, 'scan')); symlinkSync('/tmp', resolve(indirect, 'bridge'));
  symlinkSync('../bridge', resolve(indirect, 'scan/internal-looking'));
  // The scanner never visits bridge directly here: only canonical resolution
  // detects that an apparently internal target escapes via its intermediary.
  assert.throws(() => treeBytes(resolve(indirect, 'scan'), indirect), /REBUILD_OUTPUT_LINK_ESCAPE/);
});
test('C4 transient readlink/realpath disappearance is skipped, while access and symlink loops still fail closed', t => {
  for (const operation of ['readlinkSync', 'realpathSync']) {
    const tmp = mkdtempSync('/tmp/rd-capstone-race-test-');
    writeFileSync(resolve(tmp, 'count.bin'), '1234567'); symlinkSync('count.bin', resolve(tmp, 'link'));
    const original = filesystem[operation];
    try {
      t.mock.method(filesystem, operation, function(path, ...args) {
        if (String(path).endsWith('/link')) throw Object.assign(new Error('synthetic producer removed temporary link'), { code: 'ENOENT', syscall: operation });
        return original.call(this, path, ...args);
      });
      syncBuiltinESMExports(); assert.equal(treeBytes(tmp), 7);
    } finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
  }
  for (const code of ['EACCES', 'ELOOP']) {
    const tmp = mkdtempSync('/tmp/rd-capstone-fail-test-'); symlinkSync('missing', resolve(tmp, 'link'));
    const original = filesystem.readlinkSync;
    try {
      t.mock.method(filesystem, 'readlinkSync', function(path, ...args) {
        if (String(path).endsWith('/link')) throw Object.assign(new Error('synthetic non-transient filesystem failure'), { code });
        return original.call(this, path, ...args);
      });
      syncBuiltinESMExports(); assert.throws(() => treeBytes(tmp), error => error.code === code);
    } finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
  }
});
test('C4 resource evidence preserves actual safe filesystem classification rather than inventing budget failure', () => {
  const workspace = '/tmp/rd-capstone-ABC123';
  const error = Object.assign(new Error('ENAMETOOLONG: private raw details'), { code: 'ENAMETOOLONG', syscall: 'lstat', path: workspace + '/.local/backend/build/deep' });
  assert.deepEqual(rebuildErrorEvidence(error, workspace), { code: 'ENAMETOOLONG', category: 'filesystem-or-system', systemCode: 'ENAMETOOLONG', syscall: 'lstat', path: '.local/backend/build/deep' });
  assert.equal(rebuildErrorEvidence(new Error('REBUILD_RESOURCE_BUDGET'), workspace).category, 'resource-budget');
  assert.equal(rebuildErrorEvidence(new Error('REBUILD_OUTPUT_LINK_ESCAPE'), workspace).category, 'output-safety');
  assert.deepEqual(rebuildErrorEvidence(Object.assign(new Error('secret DSN'), { code: 'EACCES', path: '/outside/private' }), workspace), { code: 'EACCES', category: 'filesystem-or-system', systemCode: 'EACCES' });
  assert.deepEqual(rebuildErrorEvidence(new Error('non-public token'), workspace), { code: 'REBUILD_TOOL_FAILED', category: 'tool' });
  const runner = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  assert.ok(runner.includes('record.resourceError = record.resourceErrorEvidence.code'));
  assert.equal(runner.includes("record.resourceError = 'REBUILD_RESOURCE_BUDGET'"), false);
});
test('C4 PG socket claim requires exact marker/version/PID lock/process birth/UID/executable and startup argv', () => {
  const workspace = '/tmp/rd-capstone-ABC123', uid = process.getuid(), data = resolve(workspace, '.local/backend/clusters/test/data'), socket = dirname(testPgSocketPath(workspace)), executable = resolve(workspace, '.local/backend/postgresql-18.6/bin/postgres');
  // Pure entity metadata fixture, not an assertion that a PostgreSQL ran here.
  const entity = { workspace, uid, marker: 'fullstack-ai/researchdesk/test/v1', version: '18', pidLines: ['12345', data, '1791080000', '15433', socket, '127.0.0.1'], socketLockLines: ['12345', data, '1791080000', '15433', socket],
    evidence: { kind: 'postgres', pid: 12345, startTicks: '56789', executable }, processUid: uid, freshBirth: '56789', argv: [executable, '-D', data, '-c', 'port=15433', '-c', 'listen_addresses=127.0.0.1', '-c', `unix_socket_directories=${socket}`],
    stat: { isSocket: () => true, uid, mode: 0o140700, dev: 2049, ino: 99 } };
  assert.equal(postgresSocketClaim(entity).path, testPgSocketPath(workspace));
  assert.equal(postgresSocketClaim({ ...entity, pidLines: entity.pidLines.slice(0, 4) }).ino, 99); // Complete socket.lock proves documented partial PIDfile row.
  for (const patch of [
    { workspace: root }, { uid: 0 }, { marker: 'fullstack-ai/researchdesk/dev/v1' }, { version: '17' }, { processUid: 0 }, { freshBirth: '56790' },
    { evidence: { ...entity.evidence, pid: 999 } }, { evidence: { ...entity.evidence, executable: '/outside/postgres' } },
    { pidLines: ['12345', data, '1791080000', '15432', socket] }, { pidLines: [...entity.pidLines.slice(0, 4), '/outside/socket'] },
    { socketLockLines: ['99999', data, '1791080000', '15433', socket] }, { socketLockLines: ['12345', data, '1791080000', '15433', '/outside/socket'] },
    { argv: [executable, '-D', data, '-c', 'port=15433'] }, { argv: entity.argv.map(v => v === 'port=15433' ? 'port=15432' : v) },
    { stat: { ...entity.stat, uid: 0 } }, { stat: { ...entity.stat, mode: 0o140777 } }, { stat: { ...entity.stat, isSocket: () => false } },
  ]) assert.throws(() => postgresSocketClaim({ ...entity, ...patch }), /REBUILD_PG_SOCKET_ENTITY/);
});
test('C4 real Unix socket is rejected by default and counted only for exact owned inode/path; foreign socket/FIFO/device/link remain rejected', async () => {
  const workspace = mkdtempSync('/tmp/rd-capstone-'), socket = testPgSocketPath(workspace);
  writeFileSync(resolve(workspace, '.project'), 'fullstack-ai/researchdesk/capstone/socket-scanner-probe/v1\n', { flag: 'wx', mode: 0o600 });
  mkdirSync(dirname(socket), { recursive: true, mode: 0o700 });
  writeFileSync(resolve(workspace, 'count.bin'), '1234567', { flag: 'wx', mode: 0o600 });
  const server = createServer(), other = createServer(); let otherListening = false;
  await new Promise((done, reject) => { server.once('error', reject); server.listen(socket, done); });
  try {
    chmodSync(socket, 0o700); const stat = lstatSync(socket);
    const claim = { project: 'fullstack-ai/researchdesk/capstone/test-pg-socket/v1', path: socket, uid: process.getuid(), dev: stat.dev, ino: stat.ino, pid: process.pid, startTicks: processBirth(process.pid) };
    assert.throws(() => treeBytes(workspace), /REBUILD_OUTPUT_SPECIAL_FILE/);
    const expected = readFileSync(resolve(workspace, '.project')).length + 7 + stat.size;
    assert.equal(treeBytes(workspace, workspace, { allowedSockets: [claim] }), expected);
    for (const patch of [{ path: socket + '-unknown' }, { path: '/outside/.s.PGSQL.15433' }, { uid: 0 }, { project: 'another-project' }]) assert.throws(() => validateOutputSocketClaims([{ ...claim, ...patch }], workspace), /REBUILD_OUTPUT_SOCKET_ALLOWLIST/);
    assert.throws(() => treeBytes(workspace, workspace, { allowedSockets: [{ ...claim, ino: claim.ino + 1 }] }), /REBUILD_OUTPUT_SPECIAL_FILE/);
    for (const changedType of ['foreign-uid', 'symlink']) {
      const original = filesystem.lstatSync;
      try {
        filesystem.lstatSync = function(path, ...args) {
          const actual = original.call(this, path, ...args);
          if (!String(path).endsWith('/.s.PGSQL.15433')) return actual;
          const changed = Object.assign(Object.create(Object.getPrototypeOf(actual)), actual);
          if (changedType === 'foreign-uid') changed.uid = 0;
          else changed.isSymbolicLink = () => true;
          return changed;
        };
        syncBuiltinESMExports();
        assert.throws(() => treeBytes(workspace, workspace, { allowedSockets: [claim] }), changedType === 'foreign-uid' ? /REBUILD_OUTPUT_SPECIAL_FILE/ : /REBUILD_OUTPUT_SOCKET_CHANGED/);
      } finally { filesystem.lstatSync = original; syncBuiltinESMExports(); }
    }
    const otherSocket = resolve(dirname(socket), 'unknown.sock');
    await new Promise((done, reject) => { other.once('error', reject); other.listen(otherSocket, () => { otherListening = true; done(); }); });
    assert.throws(() => treeBytes(workspace, workspace, { allowedSockets: [claim] }), /REBUILD_OUTPUT_SPECIAL_FILE/);
    await new Promise(done => other.close(done)); otherListening = false;
    const fifo = resolve(workspace, 'unexpected-fifo'), created = spawnSync('mkfifo', [fifo], { encoding: 'utf8', timeout: 10000 });
    assert.equal(created.error, undefined); assert.equal(created.status, 0, created.stderr);
    assert.throws(() => treeBytes(workspace, workspace, { allowedSockets: [claim] }), /REBUILD_OUTPUT_SPECIAL_FILE/);
    const linkRoot = mkdtempSync('/tmp/rd-capstone-'); symlinkSync('/dev/null', resolve(linkRoot, 'device-link'));
    assert.throws(() => treeBytes(linkRoot), /REBUILD_OUTPUT_LINK_ESCAPE/);
    // Real device input is never traversed through a link; the generic special
    // branch also rejects a non-socket device stat rather than a blanket skip.
    const deviceRoot = mkdtempSync('/tmp/rd-capstone-'); writeFileSync(resolve(deviceRoot, 'device-fixture'), 'ordinary fixture');
    const original = filesystem.lstatSync;
    try {
      filesystem.lstatSync = function(path, ...args) { if (String(path).endsWith('/device-fixture')) return { isSymbolicLink: () => false, isDirectory: () => false, isFile: () => false, isSocket: () => false }; return original.call(this, path, ...args); };
      syncBuiltinESMExports(); assert.throws(() => treeBytes(deviceRoot), /REBUILD_OUTPUT_SPECIAL_FILE/);
    } finally { filesystem.lstatSync = original; syncBuiltinESMExports(); }
  } finally {
    if (otherListening) await new Promise(done => other.close(done));
    await new Promise(done => server.close(done));
  }
});
test('C4 socket resource claim revalidates entities independently of late ledger while partial-start cleanup still tracks', () => {
  const runner = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  assert.ok(runner.includes('let claims = resourceSocketClaims()'));
  assert.ok(runner.includes('socketLockLines:'));
  assert.ok(runner.includes("finally { track('postgres'); }"));
  assert.ok(runner.includes('REBUILD_PG_SOCKET_CHANGED_DURING_SCAN'));
  assert.ok(runner.includes("if (claims.length || error.message !== 'REBUILD_OUTPUT_SPECIAL_FILE'")); // Never refresh an already claimed inode replacement.
  const claimFunction = runner.slice(runner.indexOf('function resourceSocketClaims()'), runner.indexOf('function track(kind)'));
  assert.equal(claimFunction.includes('manifest.services'), false);
});
test('C4 cleanup lock cannot be reused by a stale/recycled PID or other workspace owner', () => {
  const expected = { project, uid: 1000, pid: 123, startTicks: '999', token: 'exact-owner-token' };
  assert.equal(validateLock(expected, expected), expected);
  for (const patch of [{ pid: 999 }, { startTicks: '1000' }, { token: 'someone-else' }, { uid: 0 }, { project: 'old-project' }]) assert.throws(() => validateLock({ ...expected, ...patch }, expected), /REBUILD_LOCK_OWNER/);
  assert.match(processBirth(process.pid), /^\d+$/);
});
test('C4 never probes/remaps arbitrary ports or signals unknown port occupants', async () => {
  await assert.rejects(() => assertFreePorts([80]), /REBUILD_PORT_ALLOWLIST/);
  const code = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-lib.mjs'), 'utf8');
  assert.ok(code.includes('REBUILD_FIXED_PORT_BUSY'));
  assert.equal(/lsof|fuser|killall|pkill|SIGKILL/.test(code), false);
});
test('C4 bootstrap preserves input locks, rejects CI impersonation and has no global installer', () => {
  const source = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  assert.equal(source.includes('install-ai-env.sh'), false); assert.equal(source.includes('ops-ci-bootstrap.sh'), false);
  for (const expected of ['pipCommandArguments', '--no-default-packages', 'CONDA_REGISTER_ENVS', 'BACKEND_BUILD_JOBS', 'DATA_BUILD_JOBS', 'PYTHONDONTWRITEBYTECODE', 'preparePrivateNpm', 'actual-bad-candidate-and-recovery', 'REBUILD_NEW_RECEIPT_REQUIRED', 'keepServices: true']) assert.ok(source.includes(expected), expected);
  assert.equal(/resetTestDatabase|conda init|apt install|sudo |rm -rf|localStorage/.test(source), false);
});
test('C4 running resource sample and cancellation never imply continuous peaks or cleanup success', () => {
  const runner = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  const lib = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-lib.mjs'), 'utf8');
  for (const marker of ['intervalMs: 5000', 'isContinuousPeakMeasurement: false', 'REBUILD_OPERATOR_CANCELLED', 'stopRetainedTools', 'explicitStopLock', 'releasable: allOwnedWorkStopped']) assert.ok(runner.includes(marker), marker);
  for (const marker of ['REBUILD_COORDINATION_CLEANUP_PENDING_LOCK_RETAINED', 'exact-owned-child-or-service-still-running']) assert.ok(lib.includes(marker), marker);
  assert.equal(runner.includes("process.kill(-p.pid, 'SIGKILL')"), false);
});
test('C4 explicit stop cannot take over another workspace lock or signal a recycled tool birth', () => {
  const claim = { project, uid: 1000, workspace: '/tmp/rd-capstone-ABC123', pid: 123, startTicks: '999', token: '12345678-1234-4234-8234-123456789012' };
  assert.equal(assertStopClaim(claim, { workspace: claim.workspace, uid: 1000 }), claim);
  for (const patch of [{ workspace: '/tmp/rd-capstone-DEF456' }, { uid: 0 }, { token: 'short' }, { pid: 0 }]) assert.throws(() => assertStopClaim({ ...claim, ...patch }, { workspace: claim.workspace, uid: 1000 }), /REBUILD_STOP_LOCK_NOT_THIS_WORKSPACE/);
  const expected = { startTicks: '1234', executable: '/tmp/rd-capstone-ABC123/tool', cwd: '/tmp/rd-capstone-ABC123', uid: 1000 };
  assert.deepEqual(assertOwnedTool(expected, expected), expected);
  for (const patch of [{ startTicks: '1235' }, { executable: '/usr/bin/another-tool' }, { cwd: root }, { uid: 0 }]) assert.throws(() => assertOwnedTool(expected, { ...expected, ...patch }), /REBUILD_RETAINED_TOOL_OWNER/);
});
test('C4 browser-round orphan belongs only to this release/source/new operation, never copied or foreign runs', () => {
  const scope = { workspace: '/tmp/rd-capstone-ABC123', releaseId: 'release-rebuild-12345678-1234-4234-8234-123456789012', sourceTreeHash: 'a'.repeat(64), createdAfter: '2026-10-04T00:00:00.000Z', preexistingRunIds: [] };
  const run = { schemaVersion: 1, project: 'fullstack-ai/researchdesk/ops/v1', runId: 'run-browser-22345678-1234-4234-8234-123456789012', releaseId: scope.releaseId,
    target: 'test', mode: 'reference', implementation: 'reference', createdAt: '2026-10-04T00:00:01.000Z', processes: [{ stopped: false }], frozen: false, cleaned: false,
    fixture: { marker: 'synthetic-ops-v1', owner: '32345678-1234-4234-8234-123456789012', owners: ['32345678-1234-4234-8234-123456789012', '42345678-1234-4234-8234-123456789012'], accountPrefix: 'ops_123456789abc' } };
  const artifact = { project: 'fullstack-ai/researchdesk/ops/release/v1', releaseId: scope.releaseId, target: 'test', mode: 'reference', sourceTreeHash: scope.sourceTreeHash, coreHash: 'b'.repeat(64) };
  assert.equal(assertScopedOpsRun(run, artifact, scope), run);
  assert.equal(scopedOpsRunClosed(run), false); // Native/tools stopped cannot hide browser orphan.
  assert.equal(scopedOpsRunClosed({ ...run, frozen: true, cleaned: true, processes: [{ stopped: false }] }), false);
  assert.equal(scopedOpsRunClosed({ ...run, frozen: true, cleaned: true, processes: [{ stopped: true }] }), true);
  for (const patch of [{ mode: 'learner' }, { target: 'dev' }, { createdAt: '2026-10-03T23:59:59.000Z' }, { runId: 'run-copied-history' }, { releaseId: 'release-another-workspace' }]) assert.throws(() => assertScopedOpsRun({ ...run, ...patch }, artifact, scope), /REBUILD_OPS_RUN_SCOPE/);
  assert.throws(() => assertScopedOpsRun(run, { ...artifact, sourceTreeHash: 'c'.repeat(64) }, scope), /REBUILD_OPS_RUN_SCOPE/);
  assert.throws(() => assertScopedOpsRun(run, artifact, { ...scope, preexistingRunIds: [run.runId] }), /REBUILD_OPS_RUN_SCOPE/);
  assert.throws(() => assertScopedOpsRun(run, artifact, scope, { runId: run.runId, createdAt: run.createdAt, fixtureOwner: 'another-owner', fixtureOwners: run.fixture.owners }), /REBUILD_OPS_RUN_OWNER_CHANGED/);
  assert.throws(() => assertScopedOpsRun({ ...run, fixture: { ...run.fixture, marker: 'daily-real-data' } }, artifact, scope), /REBUILD_OPS_FIXTURE_OWNER/);
});
test('C4 drill bad-prefix alone cannot authorize cleanup without exact synthetic base artifact', () => {
  const scope = { workspace: '/tmp/rd-capstone-ABC123', releaseId: 'release-rebuild-12345678-1234-4234-8234-123456789012', sourceTreeHash: 'a'.repeat(64), createdAfter: '2026-10-04T00:00:00.000Z', preexistingRunIds: [] };
  const run = { schemaVersion: 1, project: 'fullstack-ai/researchdesk/ops/v1', runId: 'run-22345678-1234-4234-8234-123456789012', releaseId: 'bad-32345678-1234-4234-8234-123456789012',
    target: 'test', mode: 'reference', implementation: 'reference', createdAt: '2026-10-04T00:00:01.000Z', fixture: null, processes: [] };
  const artifact = { project: 'fullstack-ai/researchdesk/ops/release/v1', releaseId: run.releaseId, target: 'test', mode: 'reference', sourceTreeHash: scope.sourceTreeHash, coreHash: 'b'.repeat(64), syntheticBadStartup: true, syntheticBaseReleaseId: scope.releaseId, rollbackTarget: scope.releaseId };
  assert.equal(assertScopedOpsRun(run, artifact, scope), run);
  for (const patch of [{ syntheticBaseReleaseId: 'release-unrelated' }, { rollbackTarget: 'release-unrelated' }, { syntheticBadStartup: false }]) assert.throws(() => assertScopedOpsRun(run, { ...artifact, ...patch }, scope), /REBUILD_OPS_RUN_SCOPE/);
  assert.equal(scopedOpsRunClosed({ ...run, frozen: true }), false); // Partial start is not silently marked cleaned.
  const runner = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  for (const marker of ['collectOwnedOpsRuns', 'preexistingRunIds', 'REBUILD_OPS_RUN_NOT_CLEANED', 'REBUILD_PIPELINE_TOOL_STILL_RUNNING', 'ownedOpsRuns:', 'const ownedIds = new Set']) assert.ok(runner.includes(marker));
  assert.equal(runner.includes("run.releaseId.startsWith('bad-')"), false);
});
function syntheticNpmShim() {
  const directory = mkdtempSync('/tmp/rd-capstone-npm-test-');
  const fixture = resolve(directory, 'synthetic-cli.mjs'), wrapper = resolve(directory, 'npm');
  const config = { node: process.execPath, npmCli: fixture, cache: resolve(directory, 'private-cache'), userConfig: resolve(directory, 'private-userconfig'), globalConfig: resolve(directory, 'private-globalconfig') };
  writeFileSync(fixture, [
    "const args=process.argv.slice(2);",
    "console.log(JSON.stringify({args, cache:process.env.npm_config_cache,userConfig:process.env.npm_config_userconfig,globalConfig:process.env.npm_config_globalconfig,inherited:process.env.CAPSTONE_SYNTHETIC_MARKER,node:process.version}));",
    "const code=args.find(a=>a.startsWith('--fixture-exit='));",
    "if(args.includes('--fixture-signal'))process.kill(process.pid,'SIGTERM');else process.exitCode=code?Number(code.split('=')[1]):0;",
    '',
  ].join('\n'), { flag: 'wx', mode: 0o600 });
  writeFileSync(wrapper, npmShimSource(config), { flag: 'wx', mode: 0o700 });
  return { directory, fixture, wrapper, config };
}
test('C4 generated npm shim is actually node --check valid, not merely string-marker checked', () => {
  const { wrapper } = syntheticNpmShim();
  const checked = spawnSync(process.execPath, ['--check', wrapper], { encoding: 'utf8', timeout: 10000 });
  assert.equal(checked.error, undefined, `No green fallback for unavailable subprocess checks: ${checked.error?.code}`);
  assert.equal(checked.status, 0, checked.stderr);
  for (const patch of [{ node: '/path with spaces/node' }, { npmCli: 'relative-cli' }, { userConfig: '/tmp/newline\nfile' }]) assert.throws(() => npmShimSource({ node: process.execPath, npmCli: '/tmp/cli', cache: '/tmp/cache', userConfig: '/tmp/userconfig', globalConfig: '/tmp/globalconfig', ...patch }), /REBUILD_NPM_SHIM_PATH/);
});
test('C4 real generated executable forwards argv literally, overrides only private npm config and preserves exit status', () => {
  const { wrapper, directory, config } = syntheticNpmShim();
  const args = ['plain', 'space value', '$(must-not-run)', 'literal`quote', '--fixture-exit=7'];
  const child = spawnSync(wrapper, args, { cwd: directory, encoding: 'utf8', timeout: 10000,
    env: { PATH: process.env.PATH, CAPSTONE_SYNTHETIC_MARKER: 'public-fixture', npm_config_cache: '/not-our-cache', npm_config_userconfig: '/not-our-config', npm_config_globalconfig: '/not-our-global' } });
  assert.equal(child.error, undefined, `No green fallback for unavailable executable checks: ${child.error?.code}`);
  assert.equal(child.status, 7, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout.trim()), { args, cache: config.cache, userConfig: config.userConfig, globalConfig: config.globalConfig, inherited: 'public-fixture', node: process.version });
  const zero = spawnSync(wrapper, ['--fixture-exit=0'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(zero.error, undefined); assert.equal(zero.status, 0, zero.stderr);
});
test('C4 generated npm shim propagates signal termination as failure, never exit-zero', () => {
  const { wrapper } = syntheticNpmShim();
  const child = spawnSync(wrapper, ['--fixture-signal'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(child.error, undefined); assert.equal(child.status, 1, child.stderr);
});
test('C4 isolated pip install/check explicitly select private cache before the subcommand', () => {
  const workspace = '/tmp/rd-capstone-ABC123', cache = `--cache-dir=${workspace}/.local/capstone/pip-cache`;
  const install = pipCommandArguments(workspace, 'install'), check = pipCommandArguments(workspace, 'check');
  assert.deepEqual(install.slice(0, 5), ['-m', 'pip', '--isolated', cache, 'install']);
  assert.deepEqual(check, ['-m', 'pip', '--isolated', cache, 'check']);
  for (const flag of ['--require-hashes', '--no-deps', '--only-binary=:all:', '--no-input']) assert.ok(install.includes(flag));
  assert.equal(install.at(-1), `${workspace}/environments/ai/requirements.lock`);
  assert.throws(() => pipCommandArguments(root, 'install'), /REBUILD_PIP_COMMAND_SCOPE/);
  assert.throws(() => pipCommandArguments(workspace, 'uninstall'), /REBUILD_PIP_COMMAND_SCOPE/);
});
test('C4 Windows offline archive allowlist binds unchanged browser lock and only official exact resolved/SRI', () => {
  const bytes = readFileSync(resolve(root, 'projects/researchdesk/e2e/package-lock.json')), parsed = windowsNpmArchives(bytes, sha(bytes));
  assert.equal(parsed.selected.length, 7); assert.equal(parsed.selected.length + parsed.excluded.length, 26);
  assert.ok(parsed.selected.some(p => p.name === '@typescript/typescript-win32-x64'));
  assert.equal(parsed.selected.some(p => p.name === '@typescript/typescript-win32-arm64'), false);
  assert.throws(() => windowsNpmArchives(bytes, '0'.repeat(64)), /REBUILD_WINDOWS_NPM_LOCK_HASH/);
  const base = JSON.parse(bytes), key = 'node_modules/@playwright/test';
  for (const patch of [{ resolved: 'https://mirror.invalid/test.tgz' }, { resolved: base.packages[key].resolved + '?token=value' }, { resolved: base.packages[key].resolved.replace('https:', 'http:') }, { integrity: 'sha1-deprecated' }, { link: true }]) {
    const copy = structuredClone(base); Object.assign(copy.packages[key], patch); const bad = Buffer.from(JSON.stringify(copy));
    assert.throws(() => windowsNpmArchives(bad, sha(bad)), /REBUILD_WINDOWS_NPM_(?:PACKAGE_PATH|URL_OR_SRI)/);
  }
  const escaped = structuredClone(base); escaped.packages['node_modules/../../old-cache'] = escaped.packages[key]; delete escaped.packages[key]; const bad = Buffer.from(JSON.stringify(escaped));
  assert.throws(() => windowsNpmArchives(bad, sha(bad)), /REBUILD_WINDOWS_NPM_PACKAGE_PATH/);
});
test('C4 local TGZ content must match exact trusted SHA512 SRI before any Windows cache action', () => {
  const bytes = Buffer.from('synthetic archive digest fixture, not an actual external package');
  const row = { integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64') };
  const actual = verifyWindowsNpmArchive(bytes, row);
  assert.equal(actual.sha256, sha(bytes)); assert.equal(actual.bytes, bytes.length); assert.match(actual.sha512Hex, /^[a-f0-9]{128}$/);
  assert.throws(() => verifyWindowsNpmArchive(Buffer.from('tampered'), row), /REBUILD_WINDOWS_NPM_ARCHIVE_SRI/);
  assert.throws(() => verifyWindowsNpmArchive(bytes, { integrity: 'sha512-invalid' }), /REBUILD_WINDOWS_NPM_ARCHIVE/);
});
test('C4 transfer retry is only this complete curl35 failure, never certificate/SRI/resource/cancel/old-record failure', () => {
  const record = { name: 'windows-tgz-1-attempt-1', phase: 'bootstrap', status: 'failed', errorCode: 'REBUILD_TOOL_NONZERO', exitCode: 35, signal: null };
  assert.equal(retryWindowsTgz35({ attempt: 1, record }), true);
  assert.equal(retryWindowsTgz35({ attempt: 2, record: { ...record, name: 'windows-tgz-1-attempt-2' } }), true);
  assert.equal(retryWindowsTgz35({ attempt: 3, record: { ...record, name: 'windows-tgz-1-attempt-3' } }), false);
  assert.equal(retryWindowsTgz35({ attempt: 1, record, operatorCancelled: true }), false);
  assert.equal(retryWindowsTgz35({ attempt: 1, record: undefined }), false);
  for (const patch of [{ exitCode: 60 }, { exitCode: 22 }, { exitCode: 28 }, { exitCode: 1 }, { status: 'pending' }, { phase: 'verify' }, { signal: 'SIGTERM' }, { signal: undefined }, { termRequested: true }, { resourceGuard: 'failed' }, { stopError: 'TOOL_GROUP_STILL_RUNNING' }, { errorCode: 'REBUILD_WINDOWS_NPM_ARCHIVE_SRI' }, { name: 'windows-tgz-1-attempt-2' }]) assert.equal(retryWindowsTgz35({ attempt: 1, record: { ...record, ...patch } }), false);
});
function syntheticTransfer(exits) {
  const directory = mkdtempSync('/tmp/rd-capstone-transfer-test-'), fixture = resolve(directory, 'synthetic-child.mjs'), records = [], decisions = [];
  writeFileSync(fixture, "const code=Number(process.argv[2]);console.error('synthetic transfer attempt='+process.argv[3]+' exit='+code);process.exitCode=code;\n", { flag: 'wx', mode: 0o600 });
  const runAttempt = async attempt => {
    const result = spawnSync(process.execPath, [fixture, String(exits[attempt - 1]), String(attempt)], { encoding: 'utf8', timeout: 10000 });
    assert.equal(result.error, undefined); assert.equal(result.signal, null);
    const log = resolve(directory, `attempt-${attempt}.log`); writeFileSync(log, result.stdout + result.stderr, { flag: 'wx', mode: 0o600 });
    const record = { name: `windows-tgz-1-attempt-${attempt}`, phase: 'bootstrap', status: result.status === 0 ? 'passed' : 'failed', exitCode: result.status, signal: result.signal, log };
    records.push(record);
    if (result.status !== 0) { record.errorCode = 'REBUILD_TOOL_NONZERO'; throw Object.assign(new Error(record.errorCode), { stepRecord: record }); }
    return { record };
  };
  const run = () => boundedWindowsTgzTransfer(runAttempt, { onAttempt: outcome => decisions.push({ attempt: outcome.attempt, retry: outcome.retry }) });
  return { directory, records, decisions, run };
}
test('C4 real synthetic child35 then0 succeeds on second attempt while failed record/log stay failed', async () => {
  const fixture = syntheticTransfer([35, 0]); const result = await fixture.run();
  assert.equal(result.record.status, 'passed'); assert.equal(fixture.records.length, 2);
  assert.equal(fixture.records[0].status, 'failed'); assert.equal(fixture.records[0].exitCode, 35);
  assert.deepEqual(fixture.decisions, [{ attempt: 1, retry: true }, { attempt: 2, retry: false }]);
  assert.match(readFileSync(fixture.records[0].log, 'utf8'), /attempt=1 exit=35/);
  assert.match(readFileSync(fixture.records[1].log, 'utf8'), /attempt=2 exit=0/);
});
test('C4 real synthetic certificate60 stops after one child and repeated35 stops after exactly three', async () => {
  const certificate = syntheticTransfer([60, 0]); await assert.rejects(certificate.run(), /REBUILD_TOOL_NONZERO/);
  assert.equal(certificate.records.length, 1); assert.deepEqual(certificate.decisions, [{ attempt: 1, retry: false }]);
  const repeated = syntheticTransfer([35, 35, 35, 0]); await assert.rejects(repeated.run(), /REBUILD_TOOL_NONZERO/);
  assert.equal(repeated.records.length, 3); assert.ok(repeated.records.every(r => r.status === 'failed' && r.exitCode === 35));
  assert.deepEqual(repeated.decisions.map(d => d.retry), [true, true, false]);
  for (const record of repeated.records) assert.match(readFileSync(record.log, 'utf8'), /exit=35/);
});
test('C4 prelaunch resource/SRI failures cannot inherit a prior retryable35 record or bypass final digest validation', async () => {
  let launches = 0;
  await assert.rejects(boundedWindowsTgzTransfer(async () => { launches++; throw new Error('REBUILD_RESOURCE_BUDGET'); }), /REBUILD_RESOURCE_BUDGET/);
  assert.equal(launches, 1);
  launches = 0;
  await assert.rejects(boundedWindowsTgzTransfer(async () => { launches++; throw new Error('REBUILD_WINDOWS_NPM_ARCHIVE_SRI'); }), /REBUILD_WINDOWS_NPM_ARCHIVE_SRI/);
  assert.equal(launches, 1);
  const runner = readFileSync(resolve(root, 'labs/capstone/tools/rebuild-runner.mjs'), 'utf8');
  assert.ok(runner.includes("'--retry', '0'")); assert.ok(runner.includes('.partial-attempt-${attempt}'));
  assert.ok(runner.includes('error.stepRecord = record')); assert.ok(runner.includes("transfer.status = 'failed-integrity'"));
  assert.equal(runner.includes('--retry-all-errors'), false);
});
test('C4 new Windows cache refuses original/old client/other owner and never weakens TLS', () => {
  const scope = { workspace: '/tmp/rd-capstone-ABC123', origin: root, uid: 1000, actualUid: 1000, client: '/tmp/rd-capstone-ABC123/.local/ops/windows-e2e', clientExists: false, markerProject: project };
  assert.doesNotThrow(() => assertNewWindowsCacheOwner(scope));
  for (const patch of [{ workspace: root }, { origin: scope.workspace }, { actualUid: 0 }, { uid: 0 }, { client: resolve(root, '.local/ops/windows-e2e') }, { clientExists: true }, { markerProject: 'old-copy' }]) assert.throws(() => assertNewWindowsCacheOwner({ ...scope, ...patch }), /REBUILD_WINDOWS_CACHE_OWNER/);
  const script = windowsOfflineCachePowerShell();
  for (const fragment of ['--offline', '--update-notifier=false', '--strict-ssl=true', 'Algorithm SHA512', 'Algorithm SHA256', '& $node $importer $ManifestPath', '-Action prepare', '$marker.uid -ne $m.uid', '$marker.sourceTreeHash -ne $m.sourceTreeHash', "$env:npm_config_prefer_online='false'"]) assert.ok(script.includes(fragment), fragment);
  assert.equal(script.includes('cache add'), false);
  assert.equal(/strict-ssl=false|NODE_TLS_REJECT_UNAUTHORIZED|registry\.npmmirror|Invoke-Expression|DownloadString/.test(script), false);
  assert.ok(windowsOfflineNpmrc.includes('offline=true\n')); assert.ok(windowsOfflineNpmrc.includes('strict-ssl=true\n'));
});
test('C4 generated UNC cache importer is actually node --check valid and rejects unsupported CLI context', () => {
  const directory = mkdtempSync('/tmp/rd-capstone-import-syntax-'), file = resolve(directory, 'import-cache.cjs');
  writeFileSync(resolve(directory, 'package.json'), '{"private":true,"type":"commonjs"}\n', { flag: 'wx', mode: 0o600 });
  writeFileSync(file, windowsCacacheImporterSource(), { flag: 'wx', mode: 0o600 });
  const checked = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 10000 });
  assert.equal(checked.error, undefined); assert.equal(checked.status, 0, checked.stderr);
  const denied = spawnSync(process.execPath, [file, '/tmp/not-an-authorized-manifest'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(denied.error, undefined); assert.equal(denied.status, 1); assert.match(denied.stderr, /REBUILD_WINDOWS_CACHE_IMPORT_CONTEXT/);
});
test('C4 generated importer denies foreign owner/helper, copied cache, lock drift and incomplete package mapping before cache writes', async () => {
  const win = pathModule.win32, windowsRoot = String.raw`\\wsl.localhost\Ubuntu-20.04\tmp\rd-capstone-ABC123`;
  const source = windowsCacacheImporterSource(), lockBytes = readFileSync(resolve(root, 'projects/researchdesk/e2e/package-lock.json'));
  const archives = windowsNpmArchives(lockBytes, sha(lockBytes)).selected;
  const base = { project: 'fullstack-ai/researchdesk/capstone/windows-offline-cache/v1', workspace: '/tmp/rd-capstone-ABC123', windowsWorkspace: windowsRoot, uid: 1000, sourceTreeHash: 'a'.repeat(64), lockSha256: sha(lockBytes), archives, importerSha256: sha(source) };
  const marker = { project, workspace: base.workspace, origin: '/home/owner/origin', uid: 1000, sourceTreeHash: base.sourceTreeHash, publicFiles: [{ path: 'projects/researchdesk/e2e/package-lock.json', sha256: base.lockSha256 }] };
  for (const [patch, expected, copiedCache] of [
    [{ workspace: marker.origin }, 'REBUILD_WINDOWS_CACHE_IMPORT_OWNER'],
    [{ uid: 0 }, 'REBUILD_WINDOWS_CACHE_IMPORT_OWNER'],
    [{ windowsWorkspace: String.raw`\\other-host\share\tmp\rd-capstone-WRONG1` }, 'REBUILD_WINDOWS_CACHE_IMPORT_OWNER'],
    [{ importerSha256: 'b'.repeat(64) }, 'REBUILD_WINDOWS_CACHE_IMPORT_HELPER'],
    [{}, 'REBUILD_WINDOWS_CACHE_NOT_FRESH', true],
    [{ lockSha256: 'b'.repeat(64) }, 'REBUILD_WINDOWS_CACHE_IMPORT_LOCK'],
    [{ archives: archives.slice(1) }, 'REBUILD_WINDOWS_CACHE_IMPORT_ROWS'],
    [{ archives: [...archives.slice(0, -1), archives[0]] }, 'REBUILD_WINDOWS_CACHE_IMPORT_ROWS'],
  ]) {
    const m = { ...base, ...patch }, helper = win.join(windowsRoot, '.local/capstone/windows-cache-import'), manifestPath = win.join(windowsRoot, '.local/capstone/windows-offline-cache.json');
    const values = new Map([
      [manifestPath, JSON.stringify(m)], [win.join(windowsRoot, '.capstone-rebuild.json'), JSON.stringify(marker)],
      [win.join(helper, 'import-cache.cjs'), source], [win.join(helper, 'package.json'), '{"private":true,"type":"commonjs"}\n'],
      [win.join(helper, '.project'), 'fullstack-ai/researchdesk/capstone/windows-cache-import/v1\n'],
      [win.join(windowsRoot, '.local/ops/windows-e2e/.project'), 'fullstack-ai/researchdesk/ops/windows-e2e/v1\n'],
      [win.join(windowsRoot, 'projects/researchdesk/e2e/package-lock.json'), lockBytes],
    ]);
    // A foreign manifest can point to a copied marker; the owner/path contract
    // still must reject it, rather than the synthetic filesystem rejecting first.
    values.set(win.join(m.windowsWorkspace, '.capstone-rebuild.json'), JSON.stringify(marker));
    const errors = [], fakeProcess = { platform: 'win32', arch: 'x64', version: 'v24.21.0', argv: ['node.exe', win.join(helper, 'import-cache.cjs'), manifestPath] };
    const fs = { readFileSync: path => { assert.ok(values.has(path), `Unexpected fixture read: ${path}`); return Buffer.from(values.get(path)); }, existsSync: () => copiedCache === true, readdirSync: () => ['old-copied-cache'], writeFileSync: () => assert.fail('denied parameter must not write cache/receipt') };
    const promise = new Script(source).runInNewContext({ require: name => ({ 'node:fs': fs, 'node:path': win, 'node:crypto': crypto })[name] ?? assert.fail('denied parameter must not load cache module'), process: fakeProcess, __dirname: helper, __filename: win.join(helper, 'import-cache.cjs'), console: { error: value => errors.push(value), log: () => assert.fail('denied parameter must not report success') } });
    await promise; assert.equal(fakeProcess.exitCode, 1); assert.deepEqual(errors, [expected]);
  }
});
