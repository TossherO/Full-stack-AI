import assert from 'node:assert/strict';
import test from 'node:test';
import { connect } from '../apps/api/database.ts';
import { store } from '../apps/api/store.ts';
import { exercise } from './common.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('SQLite · 归属、抢占、过期写入、取消、审批、版本冲突及未知用量', async () => {
  const db = await connect();
  try {
    await exercise(db);
  } finally {
    await db.close();
  }
});
test('文件模式关闭重开后仍有资料，重复导入不创建副本', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rd-file-'));
  const file = join(dir, 'test.sqlite');
  const d = { title: '快照', text: '😀原文\r\n第二行' };
  try {
    const db = await connect(file);
    const saved = await store(db).saveDoc('alice', d);
    await db.close();
    const next = await connect(file);
    try {
      assert.deepEqual(await store(next).saveDoc('alice', d), saved);
    } finally {
      await next.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
