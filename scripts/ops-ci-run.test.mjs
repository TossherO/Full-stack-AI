import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCiContext, validateBrowserReceipt, validateVerification, publicSummary, runCiReference } from './ops-ci-run.mjs';

const context = () => ({ platform: 'linux', arch: 'x64', uid: 1001, username: 'runner', node: 'v24.21.0', os: 'ID=ubuntu\nVERSION_ID="24.04"\n',
  env: { GITHUB_ACTIONS: 'true', CI: 'true', RUNNER_ENVIRONMENT: 'github-hosted', RUNNER_OS: 'Linux', RUNNER_ARCH: 'X64',
    GITHUB_EVENT_NAME: 'pull_request', ImageOS: 'ubuntu24', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_REPOSITORY: 'synthetic/project', GITHUB_WORKSPACE: '/home/runner/work/project/project', RUNNER_TEMP: '/home/runner/work/_temp',
    OPS_CI_BOOTSTRAP_DIR: '/home/runner/work/_temp/researchdesk-bootstrap.abcdefgh', PLAYWRIGHT_BROWSERS_PATH: '/home/runner/work/project/project/.local/ops/browser-cache' } });

test('CI context accepts only fixed ephemeral hosted ubuntu24 x64 and ordinary PR/manual event', () => {
  assert.equal(validateCiContext(context()), true);
  for (const patch of [{ username: 'local-user' }, { uid: 0 }, { uid: undefined }, { arch: 'arm64' }, { node: 'v20.20.2' }, { os: 'ID=ubuntu\nVERSION_ID="20.04"\n' }]) assert.throws(() => validateCiContext({ ...context(), ...patch }));
  for (const patch of [{ GITHUB_ACTIONS: 'false' }, { RUNNER_ENVIRONMENT: 'self-hosted' }, { GITHUB_EVENT_NAME: 'pull_request_target' },
    { GITHUB_WORKSPACE: '/home/local-user/code/project' }, { RUNNER_TEMP: '/tmp' }, { OPS_CI_BOOTSTRAP_DIR: '/home/runner/miniforge' }, { OPENAI_API_KEY: 'never-forward' }]) {
    const value = context(); assert.throws(() => validateCiContext({ ...value, env: { ...value.env, ...patch } }));
  }
});

test('missing/expanded CLI authorization fails before bootstrap/native mutation on every host', async () => {
  const before = readFileSync('environments/ai/conda-linux-64.explicit.txt');
  for (const args of [[], ['--reference', '--target=dev'], ['--reference=true']]) await assert.rejects(runCiReference(args), /CI_EXPLICIT_REFERENCE_ONLY/);
  assert.deepEqual(readFileSync('environments/ai/conda-linux-64.explicit.txt'), before);
});

test('real browser bootstrap receipt requires an explicitly enabled sandbox and exact binary identity', () => {
  const browser = { launch: 'passed', applicationJourneys: 'not-run', playwright: '1.63.0', revision: '1243',
    version: '153.0.8010.12', chromiumSandbox: true, executableSha256: 'a'.repeat(64) };
  assert.equal(validateBrowserReceipt(browser), browser);
  for (const patch of [{ chromiumSandbox: false }, { chromiumSandbox: undefined }, { chromiumSandbox: 'true' },
    { launch: 'not-run' }, { playwright: '1.62.0' }, { revision: '1242' }, { version: 'old' }, { executableSha256: 'not-a-hash' }]) {
    assert.throws(() => validateBrowserReceipt({ ...browser, ...patch }), /CI_BROWSER_LAUNCH_RECEIPT/);
  }
});

test('shared full verification must pass every real stage and bind source/core/release', () => {
  const expected = { releaseId: 'release-12345678', sourceHash: 'a'.repeat(64), coreHash: 'b'.repeat(64) };
  const report = { passed: true, runId: 'run-12345678', releaseId: expected.releaseId, sourceTreeHash: expected.sourceHash, coreHash: expected.coreHash,
    checks: Object.fromEntries(['browser', 'http', 'observe', 'load', 'restore', 'full', 'release'].map(name => [name, 'passed'])) };
  assert.equal(validateVerification(report, expected), report);
  for (const patch of [{ passed: false }, { passed: 'not-run' }, { runId: 'bad' }, { releaseId: 'changed' }, { sourceTreeHash: 'c'.repeat(64) }, { coreHash: 'c'.repeat(64) }, { checks: {} }]) assert.throws(() => validateVerification({ ...report, ...patch }, expected));
  for (const name of Object.keys(report.checks)) for (const status of ['failed', 'pending', 'not-run']) {
    assert.throws(() => validateVerification({ ...report, checks: { ...report.checks, [name]: status } }, expected));
  }
});

test('public upload uses a fixed allowlist and cannot make missing checks green or echo credentials', () => {
  const stages = ['bootstrap', 'fast', 'native-initialize', 'build', 'browser', 'http', 'observe', 'load', 'restore', 'full', 'release', 'cleanup'].map(name => ({ name, status: 'passed' }));
  const report = publicSummary({ stages, passed: true, sourceTreeHash: 'a'.repeat(64), databaseUrl: 'postgres://private', cookie: 'secret-cookie', account: 'private-account', docs: ['private-document'] });
  assert.equal(report.status, 'passed'); assert.ok(!/private|cookie|postgres:\/\//.test(JSON.stringify(report)));
  assert.throws(() => publicSummary({ stages: stages.slice(0, -1), passed: true }));
  assert.throws(() => publicSummary({ stages: [{ name: 'private-cookie', status: 'passed' }], passed: false }));
  assert.equal(publicSummary({ stages, passed: false, errorCode: 'raw secret/private cookie' }).errorCode, 'CI_FAILED');
});
