import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, prepare, digest, readPrivate, writePrivate, sourceTreeHash, verifyManifest, argumentsOf, idPattern, entry, failClosed } from '../environments/ops/lib.mjs';
import { startStack, loadRun, freezeStack, restartStack, cleanupStack, recordOwnService } from '../environments/ops/native-ops-control.mjs';
import { smoke } from './ops-http-smoke.mjs';
import { observe } from './ops-observe.mjs';
import { load } from './ops-load.mjs';
import { main as restore } from './ops-restore.mjs';
import { check } from './ops-check.mjs';
import { materialize } from './ops-build-release.mjs';

export function assertBrowserSummary(report, manifest) {
  if (!report?.passed || report.rounds !== 3 || report.retries !== 0 || report.negativeFailed !== true
    || report.releaseId !== manifest.releaseId || report.coreHash !== manifest.coreHash || report.sourceTreeHash !== manifest.sourceTreeHash) throw new Error('BROWSER_AGGREGATE_REQUIRED');
  return report;
}
function ownServices(record, evidence) {
  if (!Array.isArray(evidence) || evidence.length > 3 || new Set(evidence.map(e => e.kind)).size !== evidence.length) throw new Error('OWNED_SERVICE_INPUT');
  for (const item of evidence) {
    if (!['postgres', 'cache', 'queue'].includes(item.kind) || !Number.isSafeInteger(item.pid) || item.pid <= 1 || !/^[0-9]+$/.test(item.startTicks)) throw new Error('OWNED_SERVICE_INPUT');
    const stat = readFileSync(`/proc/${item.pid}/stat`, 'utf8'), fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    if (fields[19] !== item.startTicks || realpathSync(`/proc/${item.pid}/exe`) !== item.executable) throw new Error('OWNED_SERVICE_CHANGED');
    recordOwnService(record, item.kind, item.pid);
  }
}
/** Same pipeline for this WSL/Windows client and future hosted Linux CI; no fallback. */
export async function verifyRelease(releaseId, { client = 'windows', keepServices = false, ownedServices = [], leaveRunning = false } = {}) {
  prepare(); if (!idPattern.test(releaseId) || !['windows', 'linux'].includes(client)) throw new Error('VERIFY_PROFILE');
  const manifest = materialize(releaseId);
  if (manifest.mode !== 'reference' || manifest.target !== 'test' || manifest.syntheticBadStartup || manifest.syntheticStructureTest || sourceTreeHash() !== manifest.sourceTreeHash) throw new Error('VERIFY_SOURCE_PROFILE');
  const runId = `run-${randomUUID()}`, report = { schemaVersion: 1, runId, releaseId, sourceTreeHash: manifest.sourceTreeHash, coreHash: manifest.coreHash, passed: false, checks: {}, client, supplierCalls: 0, startedAt: new Date().toISOString() };
  let mainStarted = false;
  try {
    const { threeRounds, validateAggregate } = await import('./ops-e2e.mjs');
    const browser = assertBrowserSummary(validateAggregate(await threeRounds(releaseId, { client, keepServices }), releaseId, { client }), manifest);
    report.checks.browser = 'passed';
    const record = await startStack({ releaseId, mode: 'reference', runId }); mainStarted = true;
    ownServices(record, ownedServices);
    const browserPath = resolve(local, 'reports', `e2e-${releaseId}.json`);
    if (!existsSync(browserPath) || digest(JSON.stringify(readPrivate(browserPath))) !== digest(JSON.stringify(browser))) throw new Error('BROWSER_RECEIPT_BINDING');
    writePrivate(resolve(local, 'runs', runId, 'browser-summary.json'), { ...browser, runId, aggregateSha256: digest(readFileSync(browserPath)) });
    const http = await smoke(runId, { restoration: true }); if (!http.passed || http.releaseId !== releaseId) throw new Error('HTTP_SMOKE_REQUIRED'); report.checks.http = 'passed';
    const observed = await observe(runId); if (!observed.passed) throw new Error('OBSERVE_REQUIRED'); report.checks.observe = 'passed';
    const baseline = await load(runId); if (!baseline.passed) throw new Error('LOAD_REQUIRED');
    const repeated = await load(runId, { compare: baseline.reportId }); if (!repeated.passed) throw new Error('LOAD_REQUIRED'); report.checks.load = 'passed';
    await freezeStack(runId);
    const frozen = loadRun(runId), restored = await restore([`--owner=${frozen.fixture.owner}`, `--run-manifest=.local/ops/runs/${runId}/run.json`]);
    if (!restored.passed || !restored.actualPostgresSaver || !restored.repositoryReadOnlyEqual || !restored.originalSourceRowsUnchanged) throw new Error('RESTORE_REQUIRED');
    writePrivate(resolve(local, 'runs', runId, 'restore-summary.json'), { ...restored, runId, releaseId, coreHash: manifest.coreHash, sourceTreeHash: manifest.sourceTreeHash }); report.checks.restore = 'passed';
    const full = await check({ level: 'full', mode: 'reference', runId, releaseId }); if (!full.passed) throw new Error('FULL_REQUIRED'); report.checks.full = 'passed';
    await restartStack(runId, releaseId);
    const ready = await check({ level: 'release', mode: 'reference', releaseId }); if (!ready.passed) throw new Error('RELEASE_REQUIRED'); report.checks.release = 'passed';
    report.passed = true;
    return report;
  } finally {
    let cleanupError;
    // Include failed starts when their exact run manifest exists; never scan/delete other runs.
    if ((mainStarted || existsSync(resolve(local, 'runs', runId, 'run.json'))) && !(leaveRunning && report.passed)) {
      try { await cleanupStack(runId, { keepServices }); report.cleanup = 'passed'; }
      catch (error) { report.passed = false; report.cleanup = 'failed'; cleanupError = error; }
    } else if (leaveRunning && report.passed) report.cleanup = 'explicitly-left-running';
    report.completedAt = new Date().toISOString();
    writePrivate(resolve(local, 'reports', `verify-${releaseId}-${runId}.json`), report, true);
    writePrivate(resolve(local, 'reports', `verify-${releaseId}.json`), report);
    if (cleanupError) throw cleanupError;
  }
}
if (entry(import.meta.url)) try {
  if (process.argv.length === 3 && process.argv[2] === '--help') console.info('node scripts/ops-verify.mjs --reference --release-id=<new-bound-artifact> --client=windows|linux\n三轮新fixture+真负例→HTTP→观察→两次有界负载→冻结→另库恢复→full/release；默认精确stop，远程CI另计。');
  else { const args = argumentsOf(process.argv.slice(2), ['reference', 'release-id', 'client']); if (args.reference !== true) throw new Error('LEARNER_VERIFY_TODO'); console.info(JSON.stringify(await verifyRelease(args['release-id'], { client: args.client ?? 'windows' }))); }
} catch (error) { failClosed(error); }
