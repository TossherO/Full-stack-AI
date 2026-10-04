import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, unlinkSync, rmdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { redisIdentity, validateDataValues, safePath, assertProcessEvidence, waitAuthenticatedPing, main, root, project, prefix } from './native-redis-control.mjs';

const values = (target) => ({ DATA_ENV: target, DATA_REDIS_PROJECT: project,
  CACHE_URL: `redis://researchdesk_${target}_cache:${'a'.repeat(48)}@127.0.0.1:${target === 'dev' ? 16379 : 16381}/0`,
  QUEUE_URL: `redis://researchdesk_${target}_queue:${'b'.repeat(48)}@127.0.0.1:${target === 'dev' ? 16380 : 16382}/0` });

test('四实例不同端口/目录/前缀且身份固定', () => {
  const ids = ['dev', 'test'].flatMap((target) => ['cache', 'queue'].map((kind) => redisIdentity(target, kind)));
  assert.deepEqual(ids.map((id) => id.port), [16379, 16380, 16381, 16382]);
  assert.equal(new Set(ids.map((id) => id.directory)).size, 4);
  for (const id of ids) assert.equal(id.markerKey, `${id.keyPrefix}environment`);
});

test('正确配置可读，不能使用环境或通用地址回退', () => {
  assert.deepEqual(validateDataValues(values('test'), 'test'), values('test'));
  assert.throws(() => validateDataValues(values('dev'), 'test'));
  assert.throws(() => validateDataValues({ ...values('test'), DATA_REDIS_PROJECT: 'another-project' }, 'test'));
  assert.throws(() => validateDataValues(values('test'), 'prod'));
});

test('拒绝query/hash、错误角色/端口/DB、空密码/未知地址', () => {
  const good = values('test');
  for (const bad of [good.CACHE_URL + '?host=unknown', good.CACHE_URL + '#secret', good.CACHE_URL.replace(':16381', ':16379'),
    good.CACHE_URL.replace('/0', '/1'), good.CACHE_URL.replace('127.0.0.1', 'localhost'), good.CACHE_URL.replace('test_cache', 'test_queue'),
    good.CACHE_URL.replace('a'.repeat(48), ''), undefined]) {
    assert.throws(() => validateDataValues({ ...good, CACHE_URL: bad }, 'test'));
  }
});

test('未知命令/目标不能进入控制动作', async () => {
  await assert.rejects(main(['clear', 'dev', 'queue']));
  await assert.rejects(main(['stop', 'prod', 'cache']));
  await assert.rejects(main(['stop', 'test', 'unknown']));
  await assert.rejects(main(['stop', 'test', 'cache', 'extra']));
});

test('发送信号前证据拒绝错误PID/二进制/工作目录/端口', () => {
  const id = redisIdentity('test', 'cache');
  const good = { pid: 1234, executable: resolve(prefix, 'bin/redis-server'), workingDirectory: id.directory, command: 'redis-server 127.0.0.1:16381' };
  assert.doesNotThrow(() => assertProcessEvidence(id, good));
  for (const changed of [{ pid: 0 }, { pid: -123 }, { pid: NaN }, { executable: '/usr/bin/redis-server' },
    { workingDirectory: '/tmp' }, { command: 'redis-server 127.0.0.1:16379' }]) assert.throws(() => assertProcessEvidence(id, { ...good, ...changed }));
});

test('路径保护拒绝根外路径与目录/文件符号链接，不触及实例', () => {
  mkdirSync(resolve(root, '.local/data'), { recursive: true });
  const directory = mkdtempSync(resolve(root, '.local/data/safety-'));
  const link = resolve(directory, 'foreign');
  try {
    symlinkSync('/tmp', link);
    assert.throws(() => safePath(link));
    assert.throws(() => safePath(resolve(link, 'child')));
    assert.throws(() => safePath('/tmp/unknown'));
  } finally { unlinkSync(link); rmdirSync(directory); }
});

test('自有PID出现早于AOF恢复：仅LOADING有界重试直到认证PONG', async () => {
  let time = 0, pings = 0, ownership = 0;
  const pid = await waitAuthenticatedPing({ owned: () => ++ownership === 1 ? null : 1234,
    ping: () => ++pings < 3 ? 'LOADING Redis is loading the dataset in memory' : 'PONG',
    now: () => time, wait: async ms => { time += ms; } });
  assert.equal(pid, 1234); assert.equal(pings, 3); assert.equal(time, 150);
});

test('认证/ACL错误和PID变化不重试、不当作恢复成功', async () => {
  for (const reply of ['NOAUTH Authentication required.', 'WRONGPASS invalid username-password pair', 'NOPERM command refused', 'not-PONG']) {
    let waits = 0;
    await assert.rejects(waitAuthenticatedPing({ owned: () => 1234, ping: () => reply, wait: async () => { waits++; } }), /认证PING不符/);
    assert.equal(waits, 0);
  }
  let attempts = 0;
  await assert.rejects(waitAuthenticatedPing({ owned: () => ++attempts === 1 ? 1234 : 1235,
    ping: () => 'LOADING Redis is loading the dataset in memory', wait: async () => {} }), /PID发生变化/);
});

test('永久LOADING或PID未出现最多100次/5秒，命令失败也不吞掉', async () => {
  for (const pid of [null, 1234]) {
    let time = 0, attempts = 0;
    await assert.rejects(waitAuthenticatedPing({ owned: () => { attempts++; return pid; },
      ping: () => 'LOADING Redis is loading the dataset in memory', now: () => time, wait: async ms => { time += ms; } }), /有界期限/);
    assert.equal(attempts, 100); assert.equal(time, 5000);
  }
  await assert.rejects(waitAuthenticatedPing({ owned: () => 1234, ping: () => { throw new Error('connection-failed'); } }), /connection-failed/);
});
