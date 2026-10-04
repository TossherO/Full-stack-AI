const titles = [
  '01 login, rotation, refresh and logout', '02 documents, notes and version conflict',
  '03 two browser contexts enforce ownership', '04 real data task, visible AI phases, citations and refresh',
  '05 unsubscribe, cancel acknowledgement and fenced result', '06 rejection, approval and repeated decision',
];
/** WSL-only pre-write scope check; the browser never receives the private run record. */
export function validateDescriptorScope(descriptor, run) {
  const fixture = run?.fixture;
  if (!descriptor || !run || descriptor.runId !== run.runId || descriptor.releaseId !== run.releaseId || descriptor.target !== 'test' || run.target !== 'test' || descriptor.mode !== run.mode || descriptor.baseURL !== 'http://127.0.0.1:4173' || fixture?.marker !== 'synthetic-ops-v1' || !/^ops_[a-f0-9]{12}$/.test(fixture.accountPrefix) || !Array.isArray(fixture.owners) || fixture.owners.length !== 2 || fixture.owner !== fixture.owners[0] || !Array.isArray(fixture.documents) || fixture.documents.length !== 3) throw new Error('E2E_DESCRIPTOR_SCOPE');
  for (const name of ['alice', 'bob']) {
    if (descriptor.accounts[name].username !== `${fixture.accountPrefix}_${name}` || !/^SyntheticOps-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}!$/.test(descriptor.accounts[name].password)) throw new Error('E2E_DESCRIPTOR_SYNTHETIC_ACCOUNT');
    const expected = name === 'alice' ? fixture.documents.slice(0, 2) : fixture.documents.slice(2);
    const ids = descriptor.documents[name].map(document => document.id);
    if (JSON.stringify(ids) !== JSON.stringify(expected)) throw new Error('E2E_DESCRIPTOR_DOCUMENT_SCOPE');
  }
  return true;
}
export function validatePlaywrightReport(report, { runId, releaseId, mode = 'reference', negative = false, client = 'windows' }) {
  const implementation = negative ? 'negative' : mode, config = report?.config, metadata = config?.metadata;
  if (!['windows', 'linux'].includes(client) || !['reference', 'learner'].includes(mode) || !metadata || metadata.runId !== runId || metadata.releaseId !== releaseId || metadata.testImplementation !== implementation || metadata.nodeVersion !== 'v24.21.0' || metadata.playwrightVersion !== '1.63.0' || metadata.chromiumSandbox !== true || metadata.platform !== (client === 'windows' ? 'win32' : 'linux') || config.version !== '1.63.0' || config.workers !== 1 || config.fullyParallel !== false || !Array.isArray(config.projects) || config.projects.length !== 1 || config.projects[0].name !== (client === 'windows' ? 'edge' : 'chromium') || config.projects[0].retries !== 0 || !Array.isArray(report.errors) || report.errors.length) throw new Error('E2E_REPORT_IDENTITY_OR_STARTUP');
  const specs = [];
  const visit = suite => { if (!suite || !Array.isArray(suite.specs) || (suite.suites !== undefined && !Array.isArray(suite.suites))) throw new Error('E2E_REPORT_SUITE'); specs.push(...suite.specs); (suite.suites ?? []).forEach(visit); };
  if (!Array.isArray(report.suites)) throw new Error('E2E_REPORT_SUITE'); report.suites.forEach(visit);
  const expectedCount = negative ? 1 : 6;
  if (specs.length !== expectedCount || specs.some(spec => !Array.isArray(spec.tests) || spec.tests.length !== 1 || !String(spec.file).endsWith(negative ? 'negative.spec.ts' : 'journeys.spec.ts')) || new Set(specs.map(x => x.title)).size !== expectedCount || (!negative && titles.some(title => !specs.some(spec => spec.title === title))) || (negative && specs[0].title !== 'teaching negative: accepted 202 is deliberately mistaken for finished')) throw new Error('E2E_REPORT_MISSING_REAL_JOURNEYS');
  const versions = new Set(), binaryHashes = new Set(); let binaryKind = '';
  for (const spec of specs) {
    const test = spec.tests[0], result = test.results?.[0];
    if (test.expectedStatus !== 'passed' || !Array.isArray(test.results) || test.results.length !== 1 || !result || result.retry !== 0 || result.status !== (negative ? 'failed' : 'passed') || test.status !== (negative ? 'unexpected' : 'expected') || !Array.isArray(test.annotations)) throw new Error('E2E_REPORT_RESULT_OR_RETRY');
    const version = test.annotations.find(x => x.type === 'actual-browser-version')?.description;
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+\.\d+$/.test(version) || !test.annotations.some(x => x.type === 'chromium-sandbox' && x.description === 'true')) throw new Error('E2E_REPORT_BROWSER_METADATA');
    versions.add(version);
    let binary; try { binary = JSON.parse(test.annotations.find(x => x.type === 'actual-browser-binary')?.description ?? 'null'); } catch { throw new Error('E2E_REPORT_BROWSER_BINARY'); }
    if (!binary || !/^[a-f0-9]{64}$/.test(binary.sha256) || binary.kind !== (client === 'windows' ? 'machine-msedge' : 'chromium-headless-shell') || binary.revision !== (client === 'windows' ? 'rolling-existing-stable' : '1243') || (client === 'linux' && version !== '153.0.8010.12')) throw new Error('E2E_REPORT_BROWSER_BINARY');
    binaryHashes.add(binary.sha256); binaryKind = binary.kind;
    if (negative) {
      const message = (result.errors ?? []).map(x => x.message ?? '').join('\n').replace(/\u001b\[[0-9;]*m/g, '');
      if (!test.annotations.some(x => x.type === 'deliberate-negative' && x.description === 'accepted-202-is-not-terminal') || !message.includes('toBe') || !message.includes('Expected: 1') || !message.includes('Received: 0') || !result.attachments?.some(x => x.name === 'trace' && x.contentType === 'application/zip')) throw new Error('E2E_NEGATIVE_WAS_NOT_DELIBERATE_ASSERTION');
    }
  }
  const stats = report.stats;
  if (!stats || stats.expected !== (negative ? 0 : 6) || stats.unexpected !== (negative ? 1 : 0) || stats.skipped !== 0 || stats.flaky !== 0 || !Number.isFinite(stats.duration) || versions.size !== 1 || binaryHashes.size !== 1) throw new Error('E2E_REPORT_STATS');
  return { valid: true, passed: !negative, negativeFailed: negative, testCount: expectedCount, passedTests: negative ? 0 : 6, failedTests: negative ? 1 : 0, skipped: 0, flaky: 0, retries: 0, durationMs: stats.duration, actualBrowserVersion: [...versions][0], browserBinarySha256: [...binaryHashes][0], browserBinaryKind: binaryKind, node: metadata.nodeVersion, osRelease: metadata.osRelease, playwright: config.version, chromiumSandbox: true };
}
