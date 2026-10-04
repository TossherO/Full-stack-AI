export function decideGate(report) {
  if (!report || !['fast', 'full', 'release'].includes(report.level) || !Array.isArray(report.checks) || !/^[A-Za-z0-9_-]{1,100}$/.test(report.releaseId) || ![report.sourceTreeHash, report.artifactHash].every(x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x))) throw new Error('Invalid gate identity/level.');
  const names = new Set();
  for (const c of report.checks) {
    if (!c || typeof c.name !== 'string' || names.has(c.name) || !['passed', 'failed', 'skipped', 'not-run'].includes(c.status)) throw new Error('Duplicate/invalid check.');
    names.add(c.name);
  }
  const required = ['type', 'unit', 'build', ...(report.level === 'fast' ? [] : ['pg', 'redis', 'browser', 'restore'])];
  const missing = required.filter(name => !names.has(name));
  const failed = report.checks.filter(c => c.status !== 'passed' || c.releaseId !== report.releaseId || c.sourceTreeHash !== report.sourceTreeHash || c.artifactHash !== report.artifactHash).map(c => c.name);
  return { ready: missing.length === 0 && failed.length === 0, missing, failed };
}
