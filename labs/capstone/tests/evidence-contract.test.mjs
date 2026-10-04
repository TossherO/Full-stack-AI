import test from 'node:test';
import assert from 'node:assert/strict';
const mode = process.env.CAPSTONE_IMPLEMENTATION ?? 'starter';
if (!['starter', 'reference'].includes(mode)) throw new Error('IMPLEMENTATION');
const { validateStatus, validateBinding, validateRebuild, validateJob } = await import(mode === 'reference' ? '../evidence-contract.mjs' : '../00-baseline-and-boundaries/starter/evidence.mjs');
const binding = { releaseId: 'release-example-v1', runId: 'run-example-123', sourceTreeHash: 'a'.repeat(64), coreHash: 'b'.repeat(64), workspaceId: 'workspace-new', mode: 'reference', target: 'test', platform: 'windows-edge', executedAt: '2026-10-04T00:00:00Z', status: 'passed' };
test('七维状态分开，不能凭参考自动过学员', () => {
  for (const dimension of ['package','reference','learner','manual','real-ai','remote-ci','publication']) assert.doesNotThrow(() => validateStatus({ dimension, status: 'pending', reason: '还未执行', evidence: [] }));
  assert.throws(() => validateStatus({ dimension: 'learner', status: 'passed', reason: '看过答案', evidence: [] }));
});
test('字段白名单，路径拒绝私有/越界，状态不得模糊', () => {
  const value = { dimension: 'reference', status: 'passed', reason: '实际测试', evidence: ['docs/verification.md'] };
  assert.equal(validateStatus(value), value);
  for (const bad of [{ ...value, password: 'synthetic-secret' }, { ...value, status: 'done' }, { ...value, evidence: ['.local/report.json'] }, { ...value, evidence: ['evidence/../temp/private.pdf'] }]) assert.throws(() => validateStatus(bad));
});
test('版本/hash/workspace同绑，旧receipt不可套新副本', () => {
  assert.equal(validateBinding(binding, binding), binding);
  for (const key of ['releaseId', 'runId', 'sourceTreeHash', 'coreHash', 'workspaceId']) assert.throws(() => validateBinding({ ...binding, [key]: 'wrong' }, binding));
  assert.throws(() => validateBinding({ ...binding, runId: 'run-other-valid' }, binding));
  assert.throws(() => validateBinding({ ...binding, target: 'dev' }, binding));
  assert.throws(() => validateBinding({ ...binding, platform: 'unsupported-ubuntu20' }, binding));
});
test('R1不能称干净环境，R2必须新配置/数据/身份', () => {
  const r2 = { level: 'R2', status: 'passed', claim: 'same-host-isolated-application-rebuild', newSourceCopy: true, newCondaPrefix: true, newDataDirectories: true, newCredentials: true, oldPrivateStateCopied: false, sourceVerified: true, windowsClient: 'fresh-context-verified', reused: ['host-os', 'fixed-node'], evidence: ['actual-run'] };
  assert.equal(validateRebuild(r2), r2);
  for (const key of ['newSourceCopy','newCondaPrefix','newDataDirectories','newCredentials','sourceVerified']) assert.throws(() => validateRebuild({ ...r2, [key]: false }));
  assert.throws(() => validateRebuild({ ...r2, oldPrivateStateCopied: true }));
  assert.throws(() => validateRebuild({ ...r2, level: 'R1', claim: 'clean-machine' }));
  assert.doesNotThrow(() => validateRebuild({ level: 'R2', status: 'pending', claim: 'same-host-isolated-application-rebuild', reused: ['host-os'] }));
});
test('公网成功不等于另一台机器重建', () => {
  assert.throws(() => validateRebuild({ level: 'R3', status: 'passed', claim: 'public-deployment', reused: [], evidence: ['website'] }));
  assert.doesNotThrow(() => validateRebuild({ level: 'R3', status: 'passed', claim: 'independent-machine-rebuild', machineIdentityVerified: true, reused: [], evidence: ['new-machine-run'] }));
});
test('官方索引/页面壳/个人经历不同于已读官方JD', () => {
  const job = { title: '合成岗位', sourceUrl: 'https://example.invalid/job', checkedAt: '2026-10-04', visibility: 'official-body', cluster: 'campus', must: ['授权'], preferred: [], countsAsVerifiedJD: true };
  assert.equal(validateJob(job), job);
  assert.throws(() => validateJob({ ...job, visibility: 'unverified-shell' }));
  assert.throws(() => validateJob({ ...job, visibility: 'candidate-anecdote' }));
  assert.throws(() => validateJob({ ...job, visibility: 'official-index-only' }));
  assert.doesNotThrow(() => validateJob({ ...job, visibility: 'official-index-only', directLinkLimit: '详情直连失败' }));
});
