import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// 只读本地固定文件；不下载、执行上游代码或创建Redis连接。
const root = new URL('./', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
const allowed = new Set(['ioredis/default-options.ts.txt', 'ioredis/LICENSE', 'bullmq/check-blocking-options.ts.txt', 'bullmq/LICENSE']);
assert.equal(manifest.excerpts.length, 2);
for (const item of manifest.excerpts) {
  assert.match(item.commit, /^[a-f0-9]{40}$/); assert.equal(item.license, 'MIT');
  assert.equal(allowed.has(item.localPath), true); assert.equal(allowed.has(item.licensePath), true);
  for (const [path, expected] of [[item.localPath, item.sha256], [item.licensePath, item.licenseSha256]]) {
    const content = await readFile(new URL(path, root));
    assert.equal(createHash('sha256').update(content).digest('hex'), expected, `${path} SHA-256 mismatch`);
  }
  const license = await readFile(new URL(item.licensePath, root), 'utf8');
  assert.equal(license.includes(item.copyright), true); assert.equal(license.includes('Permission is hereby granted'), true);
  console.log(`${item.package}@${item.version}: 13-line read-only excerpt and MIT license verified`);
}
