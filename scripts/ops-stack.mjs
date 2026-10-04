// Single entry, the protected controller validates profile/manifest/PID/data ownership.
import '../environments/ops/native-ops-control.mjs';
import { startStack, activeRun, loadRun, freezeStack, cleanupStack, liveEvidence } from '../environments/ops/native-ops-control.mjs';
import { argumentsOf, failClosed } from '../environments/ops/lib.mjs';
try {
  const [action, ...argv] = process.argv.slice(2), args = argumentsOf(argv, ['reference', 'release-id', 'run-id', 'keep-services']);
  if (action === 'start') await startStack({ releaseId: args['release-id'], runId: args['run-id'], mode: args.reference ? 'reference' : 'learner' });
  else if (action === 'status') { const r = args['run-id'] ? loadRun(args['run-id']) : activeRun(); console.info(JSON.stringify({ runId: r.runId, releaseId: r.releaseId, frozen: r.frozen, processes: r.processes.map(p => ({ component: p.component, running: liveEvidence(p) })) })); }
  else if (action === 'freeze') console.info(JSON.stringify({ runId: (await freezeStack(args['run-id'])).runId, frozen: true }));
  else if (action === 'stop') await cleanupStack(args['run-id'], { keepServices: Boolean(args['keep-services']) });
  else throw new Error('ACTION');
} catch (e) { failClosed(e); }
