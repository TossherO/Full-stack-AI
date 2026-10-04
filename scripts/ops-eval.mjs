import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, aiPython, command, prepare, writePrivate, entry, failClosed } from '../environments/ops/lib.mjs';
export function evaluate() {
  prepare();
  const text = command(aiPython, ['-m', 'researchdesk_ai.evaluate', '--mode', 'fake', '--split', 'all'], {
    cwd: resolve(root, 'projects/researchdesk/ai-service'), quiet: true, timeout: 30000,
    env: { PYTHONPATH: resolve(root, 'projects/researchdesk/ai-service/src'), PYTHONDONTWRITEBYTECODE: '1' },
  });
  const report = JSON.parse(text);
  if (report.versions?.length !== 2 || report.versions.some(v => v.mode !== 'fake' || v.caseCount !== 32 || v.passed !== 32 || v.supplierCostMicros !== 0 || v.realModelQualityVerified !== false)) throw new Error('FAKE_EVAL_FAILED');
  writePrivate(resolve(local, 'reports', `eval-${randomUUID()}.json`), report, true);
  console.info(JSON.stringify({ evaluation: 'fake', versions: 2, casesPerVersion: 32, supplierCostMicros: 0, realModelQualityVerified: false }));
  return report;
}
if (entry(import.meta.url)) try { if (process.argv.length !== 2) throw new Error('ARGUMENTS'); evaluate(); } catch (error) { failClosed(error); }
