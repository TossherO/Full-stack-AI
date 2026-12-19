import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { DB } from '../apps/api/database.ts';
import { store } from '../apps/api/store.ts';
import { claim, finish, step } from '../apps/api/worker.ts';
import { answer } from '../packages/engine/answer.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';
import type { Question } from '../packages/contracts/index.ts';

export async function exercise(db: DB, second = db) {
  const r = store(db),
    other = store(second);
  const d = (await r.docs('alice'))[0];
  const input: Question = {
    question: sampleQuestions[0],
    sources: [{ id: d.id, version: d.version }],
    mode: 'extract',
    strategy: 'lexical',
  };
  await assert.rejects(r.submit('bob', randomUUID(), input), { status: 404 });
  const key = randomUUID();
  const [one, two] = await Promise.all([
    r.submit('alice', key, input),
    other.submit('alice', key, input),
  ]);
  assert.equal(one.id, two.id);
  await assert.rejects(r.submit('alice', key, { ...input, question: '其他' }), { status: 409 });
  await assert.rejects(r.get('bob', one.id), { status: 404 });
  await assert.rejects(r.cancel('bob', one.id), { status: 404 });
  await assert.rejects(r.snapshot('bob', input.sources[0]), { status: 404 });
  const pair = await Promise.all([claim(db), claim(second)]);
  const active = pair.find((x) => !!x)!;
  assert.equal(pair.filter(Boolean).length, 1);
  const result = await answer(input, active.docs);
  assert.equal((await r.cancel('alice', one.id)).status, 'cancel_requested');
  assert.equal(await finish(db, active, result), 'cancelled');
  assert.equal((await r.get('alice', one.id)).result, null);
  assert.equal(await finish(second, active, result), undefined);

  const job = await r.submit('alice', randomUUID(), input);
  const before = (await claim(db, 10))!;
  const after = (await claim(second, 60011))!;
  assert.equal(before.id, after.id);
  assert.notEqual(before.token, after.token);
  assert.equal(await finish(db, before, result, 60100), undefined);
  assert.equal(await finish(second, after, result, 60100), 'done');
  assert.equal((await r.cancel('alice', job.id)).status, 'done');
  const saved = await Promise.all([
    r.approve('alice', job.id, '草稿', 0),
    other.approve('alice', job.id, '草稿', 0),
  ]);
  assert.deepEqual(
    saved.map((s) => s.version),
    [1, 1],
  );
  assert.equal((await r.notes('alice')).length, 1);
  assert.equal((await r.notes('bob')).length, 0);
  const writes = await Promise.allSettled([
    r.approve('alice', job.id, '修改一', 1),
    other.approve('alice', job.id, '修改二', 1),
  ]);
  assert.equal(writes.filter((r) => r.status === 'fulfilled').length, 1);

  const edit = await Promise.allSettled([
    r.saveDoc('alice', { ...d, text: '版本 2' }),
    other.saveDoc('alice', { ...d, text: '其他版本' }),
  ]);
  assert.equal(edit.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal((await r.notes('alice'))[0].outdated, true);
  await assert.rejects(r.approve('alice', job.id, '覆盖', 2), { status: 409 });
  assert.equal((await r.snapshot('alice', input.sources[0])).text, d.text);
  await assert.rejects(r.submit('alice', randomUUID(), input), { status: 409 });
  const newInput = { ...input, sources: [{ id: d.id, version: 2 }] };
  const lost = await r.submit('alice', randomUUID(), { ...newInput, mode: 'ollama' });
  await claim(db, 1);
  assert.equal(await claim(second, 61000), undefined);
  assert.equal((await r.get('alice', lost.id)).usage, 'unknown');
  assert.equal((await r.get('alice', lost.id)).status, 'failed');
  const queued = await r.submit('alice', randomUUID(), newInput);
  assert.equal((await r.cancel('alice', queued.id)).status, 'cancelled');
  assert.equal(await step(db, {}), false);
}
