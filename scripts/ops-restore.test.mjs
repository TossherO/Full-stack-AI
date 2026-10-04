import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseArguments, validateRunManifest, validateBundle, rowPredicates, checkpointPredicates, restoreToc, PUBLIC_TABLES, CHECKPOINT_TABLES, NO_LOGIN_HASH, digest, literal } from '../environments/ops/restore-contract.mjs';
const id = number => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const owner = id(1), scope = { owner, implementation: 'reference' };
const clone = value => structuredClone(value);
function manifest() { return { project: 'fullstack-ai/researchdesk/ops/v1', schemaVersion: 1, target: 'test', mode: 'reference', implementation: 'reference', fixture: { marker: 'synthetic-ops-v1', owner, owners: [owner, id(2)] }, frozen: true, processes: [{ stopped: true }] }; }
function bundle() {
  const rows = Object.fromEntries(PUBLIC_TABLES.map(table => [table, []]));
  const content = '甲😀乙\r\n资料', hash = createHash('sha256').update(content).digest('hex');
  rows.users = [{ id: owner, username: 'ops_01234567_alice', password_hash: NO_LOGIN_HASH }];
  rows.documents = [{ id: id(3), owner_id: owner, content, version: 1 }];
  rows.notes = [{ id: id(4), document_id: id(3) }];
  rows.processing_tasks = [{ id: id(5), owner_id: owner, document_id: id(3), document_version: 1, input_text: content, input_sha256: hash, status: 'succeeded' }];
  rows.processing_results = [{ task_id: id(5), document_id: id(3), document_version: 1, stats: { inputSha256: hash } }];
  rows.data_requests = [{ owner_id: owner, task_id: id(5) }];
  rows.ai_source_versions = [{ id: id(6), document_id: id(3), document_version: 1, owner_id: owner, implementation: 'reference', content, content_hash: hash }];
  rows.ai_chunks = [{ id: id(7), source_version_id: id(6), text: content, start_offset: 0, end_offset: Array.from(content).length, embedding: Array(32).fill(0) }];
  rows.ai_tasks = [[8, 'answer', 'succeeded'], [9, 'archive_proposal', 'waiting_approval'], [10, 'answer', 'failed']].map(([number, operation, status]) => ({ id: id(number), owner_id: owner, implementation: 'reference', operation, status, thread_id: `rd:test:reference:ai:${id(number)}`, config: { model: 'fake-v1', embedding: 'mock-v1' } }));
  rows.ai_task_sources = rows.ai_tasks.map(task => ({ task_id: task.id, source_version_id: id(6) }));
  rows.ai_requests = rows.ai_tasks.map(task => ({ task_id: task.id, owner_id: owner, implementation: 'reference' }));
  rows.ai_results = [{ task_id: id(8), output: { operation: 'answer', citations: [{ sourceVersionId: id(6), chunkId: id(7), documentId: id(3), documentVersion: 1, start: 1, end: 4, quote: '😀乙\r' }] } }];
  rows.ai_approvals = [{ id: id(11), task_id: id(9), owner_id: owner }];
  rows.ai_call_reservations = [{ id: id(12), task_id: id(10), call_id: id(13), run_id: id(14), input_hash: hash, status: 'unknown' }];
  const checkpoint = Object.fromEntries(['learner', 'reference'].map(mode => [mode, Object.fromEntries(CHECKPOINT_TABLES.map(table => [table, []]))]));
  for (const mode of ['learner', 'reference']) { checkpoint[mode].ai_environment = [{ project: 'fullstack-ai/researchdesk/ai/v1', target: 'test', implementation: mode }]; checkpoint[mode].checkpoint_migrations = [{ v: 0 }]; }
  checkpoint.reference.checkpoints = rows.ai_tasks.map(task => ({ thread_id: task.thread_id }));
  checkpoint.reference.ai_call_consumptions = [{ call_id: id(13), reservation_id: id(12), run_id: id(14), task_id: id(10), input_hash: hash }];
  return { public: rows, checkpoint };
}
test('CLI defaults test/reference with new ops-only database and bounded role identifiers', () => { const args = parseArguments([`--owner=${owner}`]); assert.equal(args.target, 'test'); assert.equal(args.implementation, 'reference'); assert.match(args.database, /^researchdesk_ops_restore_/); assert.ok(args.readerRole.length < 64); });
test('dev/unknown mode/old restore namespace/overwrite flags/duplicate owner/noncanonical rejected', () => { for (const args of [['--target=dev'], ['--implementation=all'], ['--database=researchdesk_test'], ['--database=researchdesk_restore_old'], ['--force=yes'], [`--owner=${id(2)}`], ['--owner=UUID']]) assert.throws(() => parseArguments([`--owner=${owner}`, ...args])); });
test('manifest requires frozen current synthetic owner and every process stopped', () => { assert.equal(validateRunManifest(manifest(), scope), true); for (const patch of [{ frozen: false }, { target: 'dev' }, { implementation: 'learner' }, { processes: [{ stopped: false }] }, { fixture: { owners: [id(2)], marker: 'synthetic-ops-v1' } }]) assert.throws(() => validateRunManifest({ ...manifest(), ...patch }, scope)); });
test('public table predicates are exact owner/mode, session absent, checkpoint threads explicit', () => { const predicates = rowPredicates(owner, 'reference'); assert.deepEqual(Object.keys(predicates).sort(), [...PUBLIC_TABLES].sort()); assert.equal(predicates.session, undefined); assert.match(predicates.ai_tasks, /implementation='reference'/); assert.throws(() => rowPredicates("' OR true", 'reference')); const pred = checkpointPredicates([`rd:test:reference:ai:${id(8)}`], [id(8)]); assert.match(pred.checkpoint_writes, /thread_id IN/); assert.throws(() => checkpointPredicates([], [])); });
test('complete synthetic bundle validates Unicode/hash/relations/unknown consumption and namespace', () => { const summary = validateBundle(bundle(), scope); assert.equal(summary.publicCounts.users, 1); assert.equal(summary.threads.length, 3); assert.equal(summary.waitingThreads.length, 1); assert.equal(summary.checkpointCounts.ai_call_consumptions, 1); });
test('real password hash/other owner/unknown table/missing notes are refused before archive', () => { for (const mutation of [b => b.public.users[0].password_hash = 'scrypt-real-secret', b => b.public.documents[0].owner_id = id(2), b => b.public.session = [], b => b.public.notes = []]) { const b = bundle(); mutation(b); assert.throws(() => validateBundle(b, scope)); } });
test('live task/lease/retrieval mode/foreign thread/othermode checkpoint export refused', () => { for (const mutate of [b => b.public.ai_tasks[0].status = 'running', b => b.public.ai_tasks[0].lease_until = 'later', b => b.public.ai_tasks[0].config.model = 'real', b => b.checkpoint.reference.checkpoints[0].thread_id = 'rd:test:reference:ai:' + id(55), b => b.checkpoint.learner.checkpoints = [{ thread_id: 'foreign' }]]) { const b = bundle(); mutate(b); assert.throws(() => validateBundle(b, scope)); } });
test('quote/offset/chunk/source/ledger ID mismatches rejected', () => { for (const mutate of [b => b.public.ai_results[0].output.citations[0].quote = '伪造', b => b.public.ai_chunks[0].text = '错坐标', b => b.public.ai_source_versions[0].content_hash = 'a'.repeat(64), b => b.checkpoint.reference.ai_call_consumptions[0].reservation_id = id(55), b => b.public.ai_call_reservations[0].status = 'used']) { const b = bundle(); mutate(b); assert.throws(() => validateBundle(b, scope)); } });
test('source checkpoint environment metadata is preserved, not remapped to dev or restore identity', () => { const b = bundle(); b.checkpoint.reference.ai_environment[0].target = 'dev'; assert.throws(() => validateBundle(b, scope)); });
test('TOC only removes duplicate public schema/vector extension, not tables/functions/other schemas', () => { const list = '1; 1 2 SCHEMA - public original\n2; 1 3 SCHEMA - ai_checkpoint_reference original\n3; 1 4 TABLE public documents original\n4; 1 5 EXTENSION - vector\n'; const result = restoreToc(list); assert.ok(!result.includes('SCHEMA - public')); assert.ok(!result.includes('EXTENSION - vector')); assert.ok(result.includes('SCHEMA - ai_checkpoint_reference')); assert.ok(result.includes('TABLE public documents')); });
test('literal escaping and deterministic digest do not alter snapshot strings', () => { assert.equal(literal("don't\n😀"), "'don''t\n😀'"); assert.equal(digest({ z: 1, a: ['😀\r\n'] }), digest({ a: ['😀\r\n'], z: 1 })); const b = bundle(); assert.equal(digest(b), digest(clone(b))); });
