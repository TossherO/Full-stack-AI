import test from 'node:test';
import assert from 'node:assert/strict';

const sample = () => [
  { id: 'one', timestamp: '2026-10-03T00:00:00Z', level: 'info', message: 'Read PAPER 资料' },
  { id: 'two', timestamp: '2026-10-03T00:00:01Z', level: 'warn', message: 'Missing paper title' },
  { id: 'three', timestamp: '2026-10-03T00:00:02Z', level: 'error', message: '<img onerror=alert(1)>' },
];
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const ok = (entries) => ({ ok: true, status: 200, json: async () => entries });

function fakeScheduler() {
  let sequence = 0;
  const pending = new Map();
  const historical = new Map();
  return {
    setTimeout(callback, ms) {
      assert.equal(ms, 600);
      const id = ++sequence;
      pending.set(id, callback);
      historical.set(id, callback);
      return id;
    },
    clearTimeout(id) { pending.delete(id); },
    get size() { return pending.size; },
    get firstId() { return pending.keys().next().value; },
    tick() {
      const id = pending.keys().next().value;
      if (id === undefined) return;
      const callback = pending.get(id);
      pending.delete(id);
      callback();
    },
    fireStale(id) { historical.get(id)?.(); },
  };
}

export function runContracts(api) {
  const { validateEntries, filterEntries, createLatestLoader, createReplayController } = api;
  test('校验返回新数组和新对象，不修改原始日志或执行文本', () => {
    const raw = sample();
    raw[0].extra = 'omit';
    const before = structuredClone(raw);
    const result = validateEntries(raw);
    assert.deepEqual(raw, before);
    assert.notEqual(result, raw);
    assert.notEqual(result[0], raw[0]);
    assert.equal(result[0].extra, undefined);
    assert.equal(result[2].message, '<img onerror=alert(1)>');
  });
  test('空数组是合法数据', () => assert.deepEqual(validateEntries([]), []));
  test('日历日期校验：接受闰日与毫秒，拒绝2月30日等归一化输入', () => {
    for (const timestamp of ['2024-02-29T00:00:00Z', '2026-10-03T00:00:00.123Z']) {
      assert.equal(validateEntries([{ ...sample()[0], timestamp }])[0].timestamp, timestamp);
    }
    for (const timestamp of ['2026-02-30T00:00:00Z', '2026-02-29T00:00:00Z', '2026-10-03T24:00:00Z', '2026-10-03T00:00:00+08:00']) {
      assert.throws(() => validateEntries([{ ...sample()[0], timestamp }]), /时间|timestamp/i);
    }
  });
  test('校验拒绝顶层非数组与缺失字段', () => {
    assert.throws(() => validateEntries({}), /数组|array/i);
    assert.throws(() => validateEntries([{ id: 'x' }]), /时间|timestamp|字段/i);
  });
  test('校验拒绝重复 ID、未知级别、非文本消息与坏时间', () => {
    assert.throws(() => validateEntries([sample()[0], sample()[0]]), /重复|duplicate/i);
    for (const patch of [{ level: 'debug' }, { message: 42 }, { timestamp: 'yesterday' }, { id: '' }]) {
      assert.throws(() => validateEntries([{ ...sample()[0], ...patch }]));
    }
  });
  test('筛选：去空格、忽略大小写、AND 级别条件、不修改源', () => {
    const raw = sample();
    const before = structuredClone(raw);
    assert.deepEqual(filterEntries(raw, { query: ' PAPER ' }).map((e) => e.id), ['one', 'two']);
    assert.deepEqual(filterEntries(raw, { query: 'paper', level: 'warn' }).map((e) => e.id), ['two']);
    assert.deepEqual(filterEntries(raw, { query: '资料', level: 'error' }), []);
    assert.deepEqual(raw, before);
    assert.notEqual(filterEntries(raw), raw);
  });
  test('筛选：无匹配、空数据和未知级别', () => {
    assert.deepEqual(filterEntries(sample(), { query: 'nothing' }), []);
    assert.deepEqual(filterEntries([], { level: 'all' }), []);
    assert.throws(() => filterEntries(sample(), { level: 'debug' }));
  });
  test('加载正常和空数据，loading→ready 顺序确定', async () => {
    const states = [];
    const loader = createLatestLoader({ fetchImpl: async (url) => ok(url === 'empty' ? [] : sample()), onState: (state) => states.push(state) });
    assert.equal((await loader.load('normal')).applied, true);
    assert.deepEqual(states.map((s) => s.status), ['loading', 'ready']);
    assert.equal(states[1].entries.length, 3);
    await loader.load('empty');
    assert.equal(states.at(-1).status, 'ready');
    assert.deepEqual(states.at(-1).entries, []);
    loader.cancel();
  });
  test('HTTP 404 转为 error，不尝试解析错误响应', async () => {
    let parsed = false;
    const states = [];
    const loader = createLatestLoader({ fetchImpl: async () => ({ ok: false, status: 404, json: async () => { parsed = true; } }), onState: (s) => states.push(s) });
    const result = await loader.load('missing');
    assert.equal(result.applied, true);
    assert.match(result.error, /404/);
    assert.equal(states.at(-1).status, 'error');
    assert.equal(parsed, false);
  });
  test('损坏 JSON、网络错误与契约错误有错误状态，后续可恢复', async () => {
    const states = [];
    const loader = createLatestLoader({
      fetchImpl: async (url) => {
        if (url === 'json') return { ok: true, json: async () => JSON.parse('[') };
        if (url === 'network') throw new Error('网络失败');
        if (url === 'contract') return ok([{ id: 'only-id' }]);
        return ok(sample());
      }, onState: (s) => states.push(s),
    });
    for (const url of ['json', 'network', 'contract']) {
      assert.equal((await loader.load(url)).applied, true);
      assert.equal(states.at(-1).status, 'error');
      assert.deepEqual(states.at(-1).entries, []);
    }
    await loader.load('good');
    assert.equal(states.at(-1).status, 'ready');
  });
  test('A 慢/B 快：即使 fetch 忽略 abort，旧 A 也不能覆盖 B', async () => {
    const slow = deferred();
    const states = [];
    const signals = [];
    const loader = createLatestLoader({ fetchImpl: (url, { signal }) => { signals.push(signal); return url === 'A' ? slow.promise : Promise.resolve(ok([sample()[1]])); }, onState: (s) => states.push(s) });
    const requestA = loader.load('A');
    const resultB = await loader.load('B');
    assert.equal(signals[0].aborted, true);
    assert.equal(resultB.applied, true);
    slow.resolve(ok([sample()[0]]));
    assert.equal((await requestA).applied, false);
    assert.equal(states.at(-1).entries[0].id, 'two');
    assert.equal(states.filter((s) => s.status === 'ready').length, 1);
  });
  test('旧 JSON 解析晚到也不能覆盖新请求', async () => {
    const slowJson = deferred();
    const states = [];
    const entered = deferred();
    const loader = createLatestLoader({ fetchImpl: async (url) => url === 'A'
      ? { ok: true, json: () => { entered.resolve(); return slowJson.promise; } }
      : ok([sample()[1]]), onState: (s) => states.push(s) });
    const requestA = loader.load('A');
    await entered.promise;
    await loader.load('B');
    slowJson.resolve([sample()[0]]);
    assert.equal((await requestA).applied, false);
    assert.equal(states.at(-1).entries[0].id, 'two');
  });
  test('过期失败或手动 cancel 不播报旧错误/成功', async () => {
    const slow = deferred();
    const states = [];
    const loader = createLatestLoader({ fetchImpl: () => slow.promise, onState: (s) => states.push(s) });
    const request = loader.load('old');
    loader.cancel();
    slow.reject(new Error('旧错误'));
    assert.equal((await request).applied, false);
    assert.deepEqual(states.map((s) => s.status), ['loading']);
  });

  function setup(entries = sample()) {
    const scheduler = fakeScheduler();
    const states = [];
    const replay = createReplayController({ entries, intervalMs: 600, scheduler, onChange: (s) => states.push(s) });
    return { scheduler, replay, states };
  }
  test('初始 idle，重复开始只保留一个定时器', () => {
    const { scheduler, replay } = setup();
    assert.equal(replay.getState().status, 'idle');
    replay.start(); replay.start(); replay.start();
    assert.equal(scheduler.size, 1);
    scheduler.tick();
    assert.equal(replay.getState().cursor, 1);
    assert.equal(replay.getState().visibleEntries[0].id, 'one');
    assert.equal(scheduler.size, 1);
    replay.dispose();
  });
  test('暂停后等待不追加；继续不跳项且重复继续不新增 timer', () => {
    const { scheduler, replay } = setup();
    replay.start(); scheduler.tick(); replay.pause();
    assert.equal(scheduler.size, 0);
    scheduler.tick(); scheduler.tick();
    assert.equal(replay.getState().cursor, 1);
    assert.equal(replay.getState().status, 'paused');
    replay.start(); replay.start();
    assert.equal(scheduler.size, 1);
    scheduler.tick();
    assert.deepEqual(replay.getState().visibleEntries.map((e) => e.id), ['one', 'two']);
    replay.dispose();
  });
  test('结束后没有 timer，再次开始不自动重复；reset 可以重播', () => {
    const { scheduler, replay } = setup();
    replay.start(); scheduler.tick(); scheduler.tick(); scheduler.tick();
    assert.equal(replay.getState().status, 'completed');
    assert.equal(replay.getState().cursor, 3);
    assert.equal(scheduler.size, 0);
    replay.start();
    assert.equal(scheduler.size, 0);
    replay.reset();
    assert.equal(replay.getState().status, 'idle');
    assert.equal(replay.getState().cursor, 0);
    replay.start(); scheduler.tick();
    assert.equal(replay.getState().cursor, 1);
    replay.dispose();
  });
  test('reset 清理 timer，已进入队列的旧回调也不生效', () => {
    const { scheduler, replay } = setup();
    replay.start();
    const oldId = scheduler.firstId;
    replay.reset(); replay.start();
    scheduler.fireStale(oldId);
    assert.equal(replay.getState().cursor, 0);
    assert.equal(scheduler.size, 1);
    scheduler.tick();
    assert.equal(replay.getState().cursor, 1);
    replay.dispose();
  });
  test('pause 防止旧回调在继续后偷偷追加', () => {
    const { scheduler, replay } = setup();
    replay.start(); const oldId = scheduler.firstId;
    replay.pause(); replay.start(); scheduler.fireStale(oldId);
    assert.equal(replay.getState().cursor, 0);
    assert.equal(scheduler.size, 1);
    replay.dispose();
  });
  test('替换数据停止旧回放并保持新的夹具顺序', () => {
    const { scheduler, replay } = setup();
    replay.start(); const oldId = scheduler.firstId;
    replay.replaceEntries([sample()[2], sample()[0]]);
    assert.equal(scheduler.size, 0);
    assert.equal(replay.getState().cursor, 0);
    scheduler.fireStale(oldId);
    replay.start(); scheduler.tick();
    assert.equal(replay.getState().visibleEntries[0].id, 'three');
    replay.dispose();
  });
  test('空数据立即完成，不创建 timer', () => {
    const { scheduler, replay } = setup([]);
    replay.start();
    assert.equal(replay.getState().status, 'completed');
    assert.equal(replay.getState().cursor, 0);
    assert.equal(scheduler.size, 0);
  });
  test('dispose 清理且幂等，后续按钮和旧回调不产生更新', () => {
    const { scheduler, replay, states } = setup();
    replay.start(); const oldId = scheduler.firstId;
    const count = states.length;
    replay.dispose(); replay.dispose(); replay.start(); replay.pause(); replay.reset(); replay.replaceEntries(sample());
    scheduler.fireStale(oldId);
    assert.equal(scheduler.size, 0);
    assert.equal(replay.getState().status, 'disposed');
    assert.equal(states.length, count);
  });
  test('状态快照数组独立；过滤已回放条目不改变 cursor', () => {
    const { scheduler, replay } = setup();
    replay.start(); scheduler.tick();
    const snapshot = replay.getState(); snapshot.visibleEntries.pop(); snapshot.cursor = 99;
    assert.equal(replay.getState().visibleEntries.length, 1);
    assert.equal(replay.getState().cursor, 1);
    filterEntries(replay.getState().visibleEntries, { level: 'error' });
    assert.equal(replay.getState().cursor, 1);
    replay.dispose();
  });
  test('拒绝无效回放间隔与无效 entries', () => {
    for (const intervalMs of [0, -1, NaN, Infinity]) assert.throws(() => createReplayController({ entries: [], intervalMs }));
    assert.throws(() => createReplayController({ entries: null }));
  });
}
