const hash = /^[a-f0-9]{64}$/;
export function canRollback(active, candidate) {
  return !!active && !!candidate && active.target === 'test' && candidate.target === 'test' && ['learner', 'reference'].includes(active.mode) && active.mode === candidate.mode && active.node === '24.21.0' && candidate.node === active.node && typeof active.lockHash === 'string' && hash.test(active.lockHash) && active.lockHash === candidate.lockHash && typeof active.schemaDigest === 'string' && hash.test(active.schemaDigest) && Array.isArray(candidate.compatibleSchemaDigests) && candidate.compatibleSchemaDigests.every(x => typeof x === 'string' && hash.test(x)) && candidate.compatibleSchemaDigests.includes(active.schemaDigest);
}
export function restorationMatches(expected, actual) {
  const keys = ['users', 'documents', 'tasks', 'sources', 'checkpoints', 'pendingWrites', 'contentHash'];
  for (const summary of [expected, actual]) {
    if (!summary || Object.keys(summary).sort().join(',') !== [...keys].sort().join(',') || typeof summary.contentHash !== 'string' || !hash.test(summary.contentHash) || keys.filter(k => k !== 'contentHash').some(k => !Number.isSafeInteger(summary[k]) || summary[k] < 0)) throw new Error('Invalid synthetic restoration summary.');
  }
  return keys.every(k => expected[k] === actual[k]);
}
