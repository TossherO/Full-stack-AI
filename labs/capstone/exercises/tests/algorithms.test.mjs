import test from 'node:test';
import assert from 'node:assert/strict';
const implementation = process.env.CAPSTONE_IMPLEMENTATION ?? 'starter';
if (!['starter', 'reference'].includes(implementation)) throw new Error('IMPLEMENTATION');
const { stableFrequency, lowerBound, stableTopK, breadthLevels, dependencyCycle, selectEvidence } = await import(`../${implementation}/algorithms.mjs`);

test('E1稳定顺序、空输入与重复', () => {
  assert.deepEqual(stableFrequency(['c', 'a', 'c', 'b', 'a']), [{ id: 'c', count: 2 }, { id: 'a', count: 2 }, { id: 'b', count: 1 }]);
  assert.deepEqual(stableFrequency([]), []);
  assert.throws(() => stableFrequency(['']), /ID/);
});
test('E2重复、插入点、空、首尾', () => {
  for (const [target, answer] of [[-1, 0], [0, 0], [2, 1], [3, 4], [4, 4], [10, 5]]) assert.equal(lowerBound([0, 2, 2, 2, 4], target), answer);
  assert.equal(lowerBound([], 2), 0); assert.throws(() => lowerBound([1], NaN));
});
test('E3稳定tie-break、k0/过长、不修改输入', () => {
  const items = [{ id: 'a', score: 3 }, { id: 'b', score: 7 }, { id: 'c', score: 7 }, { id: 'd', score: 1 }], before = structuredClone(items);
  assert.deepEqual(stableTopK(items, 2).map(x => x.id), ['b', 'c']);
  assert.deepEqual(stableTopK(items, 10).map(x => x.id), ['b', 'c', 'a', 'd']);
  assert.deepEqual(stableTopK(items, 0), []); assert.deepEqual(items, before); assert.throws(() => stableTopK(items, -1));
});
test('E3小穷举与排序oracle一致', () => {
  for (let seed = 0; seed < 30; seed++) {
    const items = Array.from({ length: seed }, (_, i) => ({ id: String(i), score: (i * 17 + seed) % 7 }));
    for (const k of [0, 1, 3, 8]) assert.deepEqual(stableTopK(items, k), [...items].sort((a, b) => b.score - a.score).slice(0, k));
  }
});
test('E4BFS最短层级、自环、重复边、不可达', () => {
  assert.deepEqual(breadthLevels(['a', 'b', 'c', 'x'], [['a', 'a'], ['a', 'b'], ['a', 'b'], ['b', 'c'], ['a', 'c']], 'a'), [{ id: 'a', depth: 0 }, { id: 'b', depth: 1 }, { id: 'c', depth: 1 }]);
  assert.throws(() => breadthLevels(['a'], [['a', 'missing']], 'a')); assert.throws(() => breadthLevels(['a'], [], 'x'));
});
test('E5无环、不同分量、环路径、自环', () => {
  assert.equal(dependencyCycle(['a', 'b', 'c'], [['a', 'b'], ['a', 'c'], ['b', 'c']]), null);
  assert.deepEqual(dependencyCycle(['x', 'a', 'b'], [['a', 'b'], ['b', 'a']]), ['a', 'b', 'a']);
  assert.deepEqual(dependencyCycle(['a'], [['a', 'a']]), ['a', 'a']); assert.equal(dependencyCycle([], []), null);
});
test('E5长链不用递归调用栈', () => {
  const nodes = Array.from({ length: 15000 }, (_, i) => String(i));
  assert.equal(dependencyCycle(nodes, nodes.slice(1).map((id, i) => [nodes[i], id])), null);
});
test('E6预算0、零成本、01不可重复、同值保留已有解', () => {
  const items = [{ id: 'a', tokens: 2, value: 3 }, { id: 'b', tokens: 3, value: 4 }, { id: 'z', tokens: 0, value: 1 }];
  assert.deepEqual(selectEvidence(items, 5), { value: 8, tokens: 5, ids: ['a', 'b', 'z'] });
  assert.deepEqual(selectEvidence(items, 0), { value: 1, tokens: 0, ids: ['z'] });
  assert.deepEqual(selectEvidence([{ id: 'a', tokens: 1, value: 2 }], 3), { value: 2, tokens: 1, ids: ['a'] });
  assert.deepEqual(selectEvidence([{ id: 'a', tokens: 1, value: 2 }, { id: 'b', tokens: 1, value: 2 }], 1).ids, ['a']);
  assert.throws(() => selectEvidence(items, 10001));
});
test('E6小集合所有子集oracle', () => {
  for (let seed = 0; seed < 20; seed++) {
    const items = Array.from({ length: 6 }, (_, i) => ({ id: String(i), tokens: (i + seed) % 4, value: (i * 3 + seed) % 7 }));
    let maximum = 0;
    for (let mask = 0; mask < 64; mask++) {
      const chosen = items.filter((_, i) => mask & 1 << i);
      if (chosen.reduce((sum, item) => sum + item.tokens, 0) <= 5) maximum = Math.max(maximum, chosen.reduce((sum, item) => sum + item.value, 0));
    }
    assert.equal(selectEvidence(items, 5).value, maximum);
  }
});
