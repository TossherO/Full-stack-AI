// 结构/绑定校验不是真实性探测器。passed仍需实际执行或人工核对。
export const dimensions = ['package', 'reference', 'learner', 'manual', 'real-ai', 'remote-ci', 'publication'];
const statuses = ['passed', 'failed', 'not-run', 'pending'];
const hash = /^[a-f0-9]{64}$/;
const id = /^[a-z][a-z0-9-]{7,70}$/;
export function validateStatus(record) {
  if (!record || Object.keys(record).sort().join(',') !== ['dimension', 'status', 'reason', 'evidence'].sort().join(',') || !dimensions.includes(record.dimension) || !statuses.includes(record.status) || typeof record.reason !== 'string' || !record.reason.trim() || !Array.isArray(record.evidence)) throw new Error('STATUS_FIELDS');
  if (record.status === 'passed' && !record.evidence.length) throw new Error('PASS_WITHOUT_EVIDENCE');
  if (record.evidence.some(item => typeof item !== 'string' || !/^(?:evidence|docs|labs)\/[a-zA-Z0-9_./-]+$/.test(item) || item.split('/').includes('..') || item.includes('/.'))) throw new Error('EVIDENCE_PATH');
  return record;
}
export function validateBinding(record, expected) {
  if (!record || record.status !== 'passed' || !id.test(record.releaseId) || !id.test(record.runId) || !hash.test(record.sourceTreeHash) || !hash.test(record.coreHash)
    || ['releaseId', 'runId', 'sourceTreeHash', 'coreHash', 'workspaceId'].some(key => typeof expected?.[key] !== 'string' || record[key] !== expected[key])
    || record.mode !== 'reference' || record.target !== 'test' || !['windows-edge', 'supported-linux-chromium'].includes(record.platform) || !Number.isFinite(Date.parse(record.executedAt))) throw new Error('EVIDENCE_BINDING');
  return record;
}
export function validateRebuild(record) {
  if (!record || !['R1', 'R2', 'R3'].includes(record.level) || !statuses.includes(record.status) || !Array.isArray(record.reused) || typeof record.claim !== 'string') throw new Error('REBUILD_FIELDS');
  if (record.level === 'R1' && record.claim !== 'same-workspace-new-fixture') throw new Error('REBUILD_OVERCLAIM');
  if (record.status !== 'passed') return record;
  if (!Array.isArray(record.evidence) || !record.evidence.length) throw new Error('REBUILD_NO_EVIDENCE');
  if (record.level === 'R2' && (record.claim !== 'same-host-isolated-application-rebuild' || record.newSourceCopy !== true || record.newCondaPrefix !== true || record.newDataDirectories !== true || record.newCredentials !== true || record.oldPrivateStateCopied !== false || record.sourceVerified !== true || record.windowsClient !== 'fresh-context-verified' || !record.reused.includes('host-os'))) throw new Error('REBUILD_OVERCLAIM');
  if (record.level === 'R3' && (record.claim !== 'independent-machine-rebuild' || record.machineIdentityVerified !== true)) throw new Error('REBUILD_OVERCLAIM');
  return record;
}
export function validateJob(job) {
  if (!job || typeof job.title !== 'string' || !job.title || !/^https:\/\//.test(job.sourceUrl) || !Number.isFinite(Date.parse(job.checkedAt)) || !['official-body', 'official-index-only', 'unverified-shell', 'candidate-anecdote'].includes(job.visibility) || !['campus', 'experienced', 'unknown'].includes(job.cluster) || !Array.isArray(job.must) || !Array.isArray(job.preferred)) throw new Error('JOB_FIELDS');
  if (['unverified-shell', 'candidate-anecdote'].includes(job.visibility) && (job.must.length || job.preferred.length || job.countsAsVerifiedJD === true)) throw new Error('JOB_OVERCLAIM');
  if (job.visibility === 'official-index-only' && !job.directLinkLimit) throw new Error('JOB_VISIBILITY');
  return job;
}
