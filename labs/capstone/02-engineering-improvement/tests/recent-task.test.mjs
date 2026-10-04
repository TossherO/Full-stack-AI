import assert from 'node:assert/strict';
import test from 'node:test';

const target = process.env.CAPSTONE_IMPLEMENTATION ?? 'starter';
if (!['starter', 'reference'].includes(target)) throw new Error('CAPSTONE_IMPLEMENTATION只能是starter或reference');
const { RECENT_TASK_KEY, RECENT_TASK_TTL_MS, parseRecentTask, createRecentTaskStore } = await import(`../${target}/recent-task.mjs`);
const owner = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';
const now = 1_000_000_000;
const value = () => ({ version: 1, entry: 'ai-reference', mode: 'reference', ownerId: owner, taskId, savedAt: now, expiresAt: now + RECENT_TASK_TTL_MS });
function memory() {
  const data = new Map([['unrelated-key', 'keep']]);
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, item) => data.set(key, item), removeItem: key => data.delete(key) };
  return { data, storage, store: createRecentTaskStore(() => storage, () => now) };
}
test('严格合法七字段、24h句柄往返，无正文/秘密', () => {
  const { data, store } = memory(); assert.equal(store.remember(owner, 'reference', taskId), true);
  assert.deepEqual(store.read(owner, 'reference'), value()); assert.deepEqual(Object.keys(JSON.parse(data.get(RECENT_TASK_KEY))).sort(), Object.keys(value()).sort());
});
test('learner/reference是两个独立模式，不按用户名授权', () => { const raw = JSON.stringify(value()); assert.equal(parseRecentTask(raw, owner, 'learner', now), null); assert.equal(parseRecentTask(raw, other, 'reference', now), null); });
test('null/非字符串/坏JSON/数组拒绝', () => { for (const raw of [null, {}, 1, '{bad', '[]']) assert.equal(parseRecentTask(raw, owner, 'reference', now), null); });
test('512长度限制，不接受空白扩容', () => { assert.equal(parseRecentTask(' '.repeat(513) + JSON.stringify(value()), owner, 'reference', now), null); });
test('未知格式版本/入口拒绝', () => { for (const update of [{ version: 2 }, { entry: 'ai-learner' }]) assert.equal(parseRecentTask(JSON.stringify({ ...value(), ...update }), owner, 'reference', now), null); });
test('非法UUID或owner拒绝', () => { for (const update of [{ taskId: 'alice-task' }, { ownerId: 'alice' }, { taskId: '../secret' }]) assert.equal(parseRecentTask(JSON.stringify({ ...value(), ...update }), owner, 'reference', now), null); });
test('额外正文/秘密字段拒绝；缺字段拒绝', () => { assert.equal(parseRecentTask(JSON.stringify({ ...value(), question: 'must-not-store' }), owner, 'reference', now), null); const item = value(); delete item.savedAt; assert.equal(parseRecentTask(JSON.stringify(item), owner, 'reference', now), null); });
test('过期边界：expiresAt===now失效', () => { assert.equal(parseRecentTask(JSON.stringify(value()), owner, 'reference', now + RECENT_TASK_TTL_MS), null); });
test('过去已创建但有效的终态句柄不依赖deadlineAt', () => { assert.deepEqual(parseRecentTask(JSON.stringify(value()), owner, 'reference', now + 100), value()); });
test('未来创建时间拒绝，不能无限续期', () => { const item = { ...value(), savedAt: now + 1, expiresAt: now + 1 + RECENT_TASK_TTL_MS }; assert.equal(parseRecentTask(JSON.stringify(item), owner, 'reference', now), null); });
test('有界时长要求恰好24h，拒绝过短/过长', () => { for (const delta of [-1, 1]) assert.equal(parseRecentTask(JSON.stringify({ ...value(), expiresAt: now + RECENT_TASK_TTL_MS + delta }), owner, 'reference', now), null); });
test('时间必须安全整数，不允许负数/小数', () => { for (const update of [{ savedAt: -1 }, { savedAt: 0.1 }, { expiresAt: Number.MAX_SAFE_INTEGER + 1 }]) assert.equal(parseRecentTask(JSON.stringify({ ...value(), ...update }), owner, 'reference', now), null); });
test('未知mode/current owner拒绝', () => { const raw = JSON.stringify(value()); assert.equal(parseRecentTask(raw, owner, 'other', now), null); assert.equal(parseRecentTask(raw, 'alice', 'reference', now), null); });
test('非法clock拒绝', () => { for (const clock of [NaN, -1, 1.1]) assert.equal(parseRecentTask(JSON.stringify(value()), owner, 'reference', clock), null); });
test('read无句柄返回null，不触碰其他key', () => { const { data, store } = memory(); assert.equal(store.read(owner, 'reference'), null); assert.equal(data.get('unrelated-key'), 'keep'); });
test('坏句柄仅清本功能key', () => { const { data, store } = memory(); data.set(RECENT_TASK_KEY, '{bad'); assert.equal(store.read(owner, 'reference'), null); assert.equal(data.has(RECENT_TASK_KEY), false); assert.equal(data.get('unrelated-key'), 'keep'); });
test('owner不匹配会清旧句柄', () => { const { data, store } = memory(); store.remember(owner, 'reference', taskId); assert.equal(store.read(other, 'reference'), null); assert.equal(data.has(RECENT_TASK_KEY), false); });
test('forgetTask不得删除后来任务', () => { const { data, store } = memory(); store.remember(owner, 'reference', taskId); store.forgetTask(owner, 'reference', other); assert.equal(data.has(RECENT_TASK_KEY), true); store.forgetTask(owner, 'reference', taskId); assert.equal(data.has(RECENT_TASK_KEY), false); });
test('remember非法task拒绝，不覆盖现有合法句柄', () => { const { data, store } = memory(); store.remember(owner, 'reference', taskId); const old = data.get(RECENT_TASK_KEY); assert.equal(store.remember(owner, 'reference', '../invalid'), false); assert.equal(data.get(RECENT_TASK_KEY), old); });
test('clear只移除命名key', () => { const { data, store } = memory(); store.remember(owner, 'reference', taskId); store.clear(); assert.equal(data.has(RECENT_TASK_KEY), false); assert.equal(data.get('unrelated-key'), 'keep'); });
test('属性provider拒绝：readnull、rememberfalse、清理不抛错', () => { const store = createRecentTaskStore(() => { throw new Error('denied'); }, () => now); assert.equal(store.read(owner, 'reference'), null); assert.equal(store.remember(owner, 'reference', taskId), false); assert.doesNotThrow(() => store.clear()); });
test('get拒绝不崩溃，也不能伪造恢复', () => { const store = createRecentTaskStore(() => ({ getItem() { throw new Error('denied'); }, setItem() {}, removeItem() {} }), () => now); assert.equal(store.read(owner, 'reference'), null); });
test('set拒绝返回false，不暗示保存成功', () => { const store = createRecentTaskStore(() => ({ getItem() { return null; }, setItem() { throw new Error('denied'); }, removeItem() {} }), () => now); assert.equal(store.remember(owner, 'reference', taskId), false); });
test('remove拒绝仍不抛错，坏句柄不恢复', () => { const store = createRecentTaskStore(() => ({ getItem() { return '{bad'; }, setItem() {}, removeItem() { throw new Error('denied'); } }), () => now); assert.equal(store.read(owner, 'reference'), null); assert.doesNotThrow(() => store.clear()); });
