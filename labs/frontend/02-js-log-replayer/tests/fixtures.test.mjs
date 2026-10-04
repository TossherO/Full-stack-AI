import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

for (const name of ['normal.json', 'empty.json', 'unmatched.json', 'malformed.json']) {
  test(`${name} 在 source/starter/solution 三份逐字相同`, async () => {
    const source = await readFile(new URL(`../fixtures-source/${name}`, import.meta.url), 'utf8');
    for (const target of ['starter', 'solution']) {
      assert.equal(await readFile(new URL(`../${target}/fixtures/${name}`, import.meta.url), 'utf8'), source);
    }
    if (name === 'malformed.json') assert.throws(() => JSON.parse(source));
    else assert.ok(Array.isArray(JSON.parse(source)));
  });
}
test('missing.json 必须不存在，供真实 HTTP 404 检查', async () => {
  for (const target of ['starter', 'solution']) {
    await assert.rejects(access(new URL(`../${target}/fixtures/missing.json`, import.meta.url)), { code: 'ENOENT' });
  }
});
