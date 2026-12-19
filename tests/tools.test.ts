import test from 'node:test';
import assert from 'node:assert/strict';
import { investigate } from '../labs/advanced/research.ts';
const task = { ambiguous: false, selected: ['notice'], question: '什么时候？' };
const allow = async () => true;
const lookup = async () => [{ doc: 'notice', excerpt: '3 月 1 日' }];
test('补查一次后成功，资料去重，工具范围不变', async () => {
  let steps = 0;
  const result = await investigate(task, allow, lookup, async () => ({
    enough: ++steps === 2,
    newQuery: '生效日期',
  }));
  assert.deepEqual(result, { state: 'ready', calls: 2, evidence: ['3 月 1 日'] });
});
test('含糊先澄清，最多两次调用，无证据则停止', async () => {
  const next = async () => ({ enough: false, newQuery: '生效日期' });
  assert.equal((await investigate({ ...task, ambiguous: true }, allow, lookup, next)).calls, 0);
  assert.deepEqual(await investigate(task, allow, async () => [], next), {
    state: 'abstain',
    calls: 2,
    evidence: [],
  });
});
test('补查前撤权或意外返回其他文档时阻止继续使用', async () => {
  let granted = true;
  await assert.rejects(
    investigate(
      task,
      async () => granted,
      lookup,
      async () => {
        granted = false;
        return { enough: false, newQuery: '通知' };
      },
    ),
    /不可用/,
  );
  await assert.rejects(
    investigate(
      task,
      allow,
      async () => [{ doc: 'other', excerpt: '秘密' }],
      async () => ({ enough: true }),
    ),
    /范围/,
  );
});
test('等待决策时撤权不能返回已收集的证据，决策端不能改写证据', async () => {
  let granted = true;
  await assert.rejects(
    investigate(
      task,
      async () => granted,
      lookup,
      async () => {
        granted = false;
        return { enough: true };
      },
    ),
    /不可用/,
  );
  const result = await investigate(task, allow, lookup, async (rows) => {
    rows.push('不是检索结果');
    return { enough: true };
  });
  assert.deepEqual(result.evidence, ['3 月 1 日']);
});
