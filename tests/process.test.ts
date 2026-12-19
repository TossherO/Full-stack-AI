import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import test from 'node:test';
import { connect } from '../apps/api/database.ts';
import { store } from '../apps/api/store.ts';
import { claim, finish } from '../apps/api/worker.ts';
import { sampleQuestions } from '../packages/contracts/index.ts';

test('独立 worker 进程接管已过期的离线任务，保留唯一有效结果', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rd-worker-'));
  const file = join(dir, 'test.sqlite');
  const db = await connect(file);
  try {
    const data = store(db);
    const sources = (await data.docs('alice')).slice(0, 3).map(({ id, version }) => ({ id, version }));
    const job = await data.submit('alice', randomUUID(), {
      mode: 'extract',
      strategy: 'lexical',
      question: sampleQuestions[0],
      sources,
    });
    const old = await claim(db, 1);
    assert.ok(old);
    const child = spawn(process.execPath, ['apps/api/worker.ts'], {
      env: { RD_FILE: file, PATH: process.env.PATH },
      stdio: 'ignore',
    });
    const done = new Promise<number | null>((resolve, reject) => {
      child.on('exit', resolve);
      child.on('error', reject);
    });
    try {
      const deadline = Date.now() + 6000;
      let read = await data.get('alice', job.id);
      while (read.status !== 'done' && Date.now() < deadline && child.exitCode === null) {
        await pause(50);
        read = await data.get('alice', job.id);
      }
      assert.equal(read.status, 'done');
      assert.equal(read.result?.claims.length, 3);
      assert.equal(await finish(db, old), undefined);
      assert.deepEqual(await data.get('alice', job.id), read);
    } finally {
      if (child.exitCode === null) child.kill('SIGTERM');
      assert.equal(await done, 0);
    }
  } finally {
    await db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
