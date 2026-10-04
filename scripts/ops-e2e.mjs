import { existsSync, readFileSync, mkdirSync, readdirSync, lstatSync, chmodSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { root, local, project, prepare, safePath, privateFile, writePrivate, digest, publicFiles, sourceTreeHash, verifyManifest, idPattern, argumentsOf, entry, failClosed } from '../environments/ops/lib.mjs';
import { loadRun, liveEvidence, startStack, cleanupStack } from '../environments/ops/native-ops-control.mjs';
import { validatePlaywrightReport, validateDescriptorScope } from '../projects/researchdesk/e2e/fixtures/report-contract.mjs';
import { readPublicDescriptor } from '../projects/researchdesk/e2e/fixtures/public-descriptor.mjs';
const e2e = resolve(root, 'projects/researchdesk/e2e');
function harnessBinding(manifest) {
  return {
    releaseId: manifest.releaseId, sourceTreeHash: manifest.sourceTreeHash, coreHash: manifest.coreHash, artifactCoreHash: manifest.coreHash,
    artifactManifestHash: digest(readFileSync(resolve(local, 'releases', manifest.releaseId, 'manifest.json'))),
    configHash: digest(readFileSync(resolve(e2e, 'playwright.config.ts'))),
    packageLockHash: digest(readFileSync(resolve(e2e, 'package-lock.json'))),
    browserHarnessHash: digest(JSON.stringify(publicFiles(e2e).sort().map(file => [file, digest(readFileSync(resolve(e2e, file)))]))),
  };
}
function sameBinding(expected, actual) { return Object.keys(expected).every(key => expected[key] === actual[key]); }
function secureTree(path) {
  safePath(path); if (!existsSync(path)) return;
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw new Error('E2E_OUTPUT_SYMLINK');
  if (stat.isDirectory()) { chmodSync(path, 0o700); for (const name of readdirSync(path)) secureTree(resolve(path, name)); }
  else if (stat.isFile()) chmodSync(path, 0o600); else throw new Error('E2E_OUTPUT_SPECIAL_FILE');
}
export function browserRound(runId, { mode = 'reference', negative = false, client = 'windows' } = {}) {
  prepare();
  if (!idPattern.test(runId) || !['reference', 'learner'].includes(mode) || !['windows', 'linux'].includes(client) || typeof negative !== 'boolean' || (negative && mode !== 'reference')) throw new Error('E2E_PROFILE');
  const run = loadRun(runId);
  if (run.frozen || run.cleaned || run.target !== 'test' || run.mode !== mode || !run.ready || run.processes.some(record => !liveEvidence(record))) throw new Error('E2E_RUN_NOT_READY');
  const manifest = verifyManifest(resolve(local, 'releases', run.releaseId), { materialized: true });
  const binding = harnessBinding(manifest), implementation = negative ? 'negative' : mode;
  if (client === 'windows') {
    const clientRoot = resolve(local, 'windows-e2e');
    const copied = ['package.json', 'package-lock.json', 'tsconfig.json', 'playwright.config.ts', 'run.mjs', 'browser-spike.mjs'];
    for (const directory of ['fixtures', 'reference', 'learner', 'tests']) copied.push(...publicFiles(resolve(e2e, directory)).map(file => `${directory}/${file}`));
    for (const file of copied) {
      const actual = privateFile(resolve(clientRoot, file));
      if (digest(readFileSync(actual)) !== digest(readFileSync(resolve(e2e, file)))) throw new Error('E2E_WINDOWS_COPY_DRIFT_RUN_REFRESH_CLIENT');
    }
  }
  const descriptor = privateFile(resolve(local, 'runs', runId, 'browser-public.json'));
  validateDescriptorScope(readPublicDescriptor(descriptor), run); // Before any browser login/task/write.
  const roundRoot = safePath(resolve(local, 'browser', implementation, runId));
  if (existsSync(roundRoot)) throw new Error('E2E_ROUND_ALREADY_EXISTS'); // No rerun may overwrite an old outcome.
  mkdirSync(roundRoot, { recursive: true, mode: 0o700 });
  const receiptPath = resolve(local, 'runs', runId, `browser-receipt-${implementation}.json`);
  const receipt = { schemaVersion: 1, project, runId, mode, client, implementation, ...binding, passed: false, negativeFailed: false, startedAt: new Date().toISOString() };
  const args = client === 'windows'
    ? [resolve(e2e, 'windows-client.mjs'), 'run', implementation, descriptor]
    : [resolve(e2e, 'run.mjs'), implementation];
  const bridge = client === 'windows' ? Object.fromEntries(['WSL_INTEROP', 'WSL_DISTRO_NAME', 'WSLENV'].filter(key => process.env[key]).map(key => [key, process.env[key]])) : {};
  const temporary = resolve(roundRoot, 'tmp'); mkdirSync(temporary, { mode: 0o700 });
  const env = { PATH: process.env.PATH, LANG: 'C.UTF-8', ...bridge, TMPDIR: temporary, OPS_BROWSER_WORKSPACE: root, OPS_BROWSER_PUBLIC: descriptor, OPS_BROWSER_CHANNEL: client === 'windows' ? 'msedge' : 'bundled', PLAYWRIGHT_BROWSERS_PATH: resolve(local, 'browser-cache'), PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1' };
  const previousMask = process.umask(0o077);
  try {
    const child = spawnSync(process.execPath, args, { cwd: e2e, env, encoding: 'utf8', timeout: 13 * 60_000, maxBuffer: 8 * 1024 * 1024 });
    writePrivate(resolve(roundRoot, 'runner.log'), `${child.stdout ?? ''}\n${child.stderr ?? ''}`);
    secureTree(roundRoot);
    const reportPath = privateFile(resolve(roundRoot, 'result.json'));
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    Object.assign(receipt, { reportFile: relative(root, reportPath), reportHash: digest(readFileSync(reportPath)), childExit: child.status ?? null });
    if (report.stats && ['expected', 'unexpected', 'skipped', 'flaky'].every(key => Number.isSafeInteger(report.stats[key]) && report.stats[key] >= 0)) receipt.stats = { passed: report.stats.expected, failed: report.stats.unexpected, skipped: report.stats.skipped, flaky: report.stats.flaky };
    if (child.error || child.signal || child.status !== (negative ? 1 : 0)) throw new Error('E2E_CHILD_EXIT_OR_TIMEOUT');
    Object.assign(receipt, validatePlaywrightReport(report, { runId, releaseId: run.releaseId, mode, negative, client }));
    if (!sameBinding(binding, harnessBinding(verifyManifest(resolve(local, 'releases', run.releaseId), { materialized: true })))) throw new Error('E2E_HARNESS_OR_RELEASE_DRIFT');
    Object.assign(receipt, { reportFile: relative(root, reportPath), reportHash: digest(readFileSync(reportPath)), completedAt: new Date().toISOString() });
    writePrivate(receiptPath, receipt, true);
    console.info(JSON.stringify({ runId, releaseId: run.releaseId, testCount: receipt.testCount, passed: receipt.passed, negativeFailed: receipt.negativeFailed, retries: 0 }));
    return receipt;
  } catch (error) {
    receipt.passed = false; receipt.negativeFailed = false; receipt.valid = false;
    receipt.failureCode = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'E2E_REPORT_OR_PROCESS_FAILED';
    receipt.completedAt = new Date().toISOString(); writePrivate(receiptPath, receipt, true);
    throw new Error(receipt.failureCode);
  } finally { process.umask(previousMask); secureTree(roundRoot); }
}
export async function threeRounds(releaseId, { client = 'windows', keepServices = false } = {}) {
  prepare(); if (!idPattern.test(releaseId) || !['windows', 'linux'].includes(client) || typeof keepServices !== 'boolean') throw new Error('E2E_PROFILE');
  const manifest = verifyManifest(resolve(local, 'releases', releaseId), { materialized: true });
  if (manifest.target !== 'test' || manifest.mode !== 'reference' || manifest.sourceTreeHash !== sourceTreeHash()) throw new Error('E2E_RELEASE_PROFILE_OR_SOURCE_DRIFT');
  const binding = harnessBinding(manifest), reportPath = safePath(resolve(local, 'reports', `e2e-${releaseId}.json`));
  if (existsSync(reportPath)) throw new Error('E2E_AGGREGATE_EXISTS');
  const aggregate = { schemaVersion: 1, project, ...binding, client, passed: false, rounds: 0, retries: 0, negativeFailed: false, roundReceipts: [], negativeReceipt: null, attempts: [], startedAt: new Date().toISOString() };
  try {
    for (let index = 0; index < 4; index++) {
      const runId = `run-browser-${randomUUID()}`;
      const ownedRunPath = safePath(resolve(local, 'runs', runId, 'run.json'));
      if (existsSync(ownedRunPath)) throw new Error('E2E_RANDOM_RUN_COLLISION');
      const attempt = { runId, negative: index === 3, receiptFile: relative(root, resolve(local, 'runs', runId, `browser-receipt-${index === 3 ? 'negative' : 'reference'}.json`)), cleanup: 'not-run' };
      aggregate.attempts.push(attempt);
      try {
        await startStack({ releaseId, runId, mode: 'reference' });
        const receipt = browserRound(runId, { mode: 'reference', negative: index === 3, client });
        if (index === 3) { aggregate.negativeReceipt = receipt; aggregate.negativeFailed = receipt.negativeFailed; }
        else { aggregate.roundReceipts.push(receipt); aggregate.rounds++; }
      } catch (error) {
        attempt.failureCode = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'E2E_ROUND_FAILED'; throw error;
      } finally {
        // startStack may create its record then fail after partial launch; clean that exact run too.
        if (existsSync(ownedRunPath)) {
          const owned = loadRun(runId); if (owned.releaseId !== releaseId || owned.mode !== 'reference') throw new Error('E2E_CLEANUP_OWNER');
          try { await cleanupStack(runId, { keepServices }); attempt.cleanup = 'passed'; }
          catch (error) { attempt.cleanup = 'failed'; attempt.cleanupFailureCode = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'E2E_CLEANUP_FAILED'; throw error; }
        }
      }
    }
    if (aggregate.rounds !== 3 || !aggregate.negativeFailed || !sameBinding(binding, harnessBinding(verifyManifest(resolve(local, 'releases', releaseId), { materialized: true }))) || manifest.sourceTreeHash !== sourceTreeHash()) throw new Error('E2E_AGGREGATE_INCOMPLETE_OR_DRIFT');
    const completed = [...aggregate.roundReceipts, aggregate.negativeReceipt];
    if (aggregate.attempts.some(x => x.cleanup !== 'passed') || new Set(completed.map(x => x.actualBrowserVersion)).size !== 1 || new Set(completed.map(x => x.browserBinarySha256)).size !== 1 || new Set(completed.map(x => x.osRelease)).size !== 1) throw new Error('E2E_CLEANUP_OR_BROWSER_DRIFT');
    aggregate.passed = true; aggregate.completedAt = new Date().toISOString(); writePrivate(reportPath, aggregate, true);
    console.info(JSON.stringify({ releaseId, passed: true, rounds: 3, journeys: 18, retries: 0, negativeFailed: true }));
    return aggregate;
  } catch (error) {
    aggregate.failureCode = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'E2E_ROUNDS_FAILED';
    aggregate.completedAt = new Date().toISOString(); writePrivate(reportPath, aggregate, true); throw new Error(aggregate.failureCode);
  }
}
export function validateAggregate(report, releaseId, { client = report?.client } = {}) {
  prepare(); const manifest = verifyManifest(resolve(local, 'releases', releaseId), { materialized: true }), binding = harnessBinding(manifest);
  if (!report || report.schemaVersion !== 1 || report.project !== project || report.passed !== true || report.rounds !== 3 || report.retries !== 0 || report.negativeFailed !== true || report.client !== client || !['linux', 'windows'].includes(client) || !sameBinding(binding, report) || manifest.sourceTreeHash !== sourceTreeHash() || !Array.isArray(report.roundReceipts) || report.roundReceipts.length !== 3 || !report.negativeReceipt) throw new Error('E2E_AGGREGATE_BINDING');
  const ids = new Set();
  for (const [index, receipt] of [...report.roundReceipts, report.negativeReceipt].entries()) {
    const negative = index === 3;
    if (!receipt || !idPattern.test(receipt.runId) || ids.has(receipt.runId) || receipt.client !== client || receipt.mode !== 'reference' || receipt.implementation !== (negative ? 'negative' : 'reference') || !sameBinding(binding, receipt)) throw new Error('E2E_AGGREGATE_RECEIPT'); ids.add(receipt.runId);
    const path = privateFile(resolve(root, receipt.reportFile));
    if (path !== resolve(local, 'browser', receipt.implementation, receipt.runId, 'result.json') || digest(readFileSync(path)) !== receipt.reportHash) throw new Error('E2E_REPORT_CHANGED');
    const owned = loadRun(receipt.runId);
    if (owned.releaseId !== releaseId || owned.mode !== 'reference' || !owned.frozen || !owned.cleaned || owned.processes.some(record => !record.stopped)) throw new Error('E2E_CLEANUP_NOT_CONFIRMED');
    const checked = validatePlaywrightReport(JSON.parse(readFileSync(path, 'utf8')), { runId: receipt.runId, releaseId, mode: 'reference', negative, client });
    if (!checked.valid || receipt.passed !== checked.passed || receipt.negativeFailed !== checked.negativeFailed || receipt.testCount !== checked.testCount || receipt.retries !== 0) throw new Error('E2E_AGGREGATE_RECEIPT');
  }
  const completed = [...report.roundReceipts, report.negativeReceipt];
  if (new Set(completed.map(x => x.actualBrowserVersion)).size !== 1 || new Set(completed.map(x => x.browserBinarySha256)).size !== 1 || new Set(completed.map(x => x.osRelease)).size !== 1) throw new Error('E2E_BROWSER_DRIFT');
  return report;
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['run-id', 'release-id', 'reference', 'negative', 'three-rounds', 'client', 'keep-services', 'help']);
  if (args.help) {
    if (args.help !== true || Object.keys(args).length !== 1) throw new Error('E2E_ARGUMENTS');
    console.info('Usage: ops-e2e.mjs --reference --run-id=<active test run> [--negative] [--client=windows|linux]\n       ops-e2e.mjs --reference --three-rounds --release-id=<verified test release> [--client=windows|linux] [--keep-services]\nNo retries. Four fresh fixtures for three positive rounds and one deliberate negative. Private reports only. Linux browsers are never installed by this helper.');
  } else {
  if (args.reference !== true || ['negative', 'three-rounds', 'keep-services'].some(key => args[key] !== undefined && args[key] !== true)) throw new Error('E2E_REFERENCE_MUST_BE_EXPLICIT');
  if (args['three-rounds']) {
    if (args['run-id'] || args.negative) throw new Error('E2E_ARGUMENTS');
    await threeRounds(args['release-id'], { client: args.client ?? 'windows', keepServices: Boolean(args['keep-services']) });
  } else {
    if (args['release-id'] || args['keep-services'] !== undefined) throw new Error('E2E_ARGUMENTS');
    browserRound(args['run-id'], { mode: 'reference', negative: args.negative === true, client: args.client ?? 'windows' });
  }
  }
} catch (error) { failClosed(error); }
