import assert from 'node:assert/strict';
import { test } from 'node:test';

const makeDocument = () => ({ id: 'd1', title: '类型实验', sourceUrl: 'https://example.invalid/d1', tags: ['TS'] });

/** 同一行为合同分别针对 starter/solution 运行，绝不回退到参考实现。 */
export function registerContracts(exercises, target) {
  test(`${target}：标题去掉首尾空白`, () => {
    assert.equal(exercises.normalizeTitle('  研究资料\n'), '研究资料');
  });
  test(`${target}：空白标题使用固定回退`, () => {
    assert.equal(exercises.normalizeTitle(' \n '), '未命名文档');
  });
  test(`${target}：unknown 不是未经检查的字符串`, () => {
    for (const value of [undefined, null, 42, {}, ['标题']]) {
      assert.throws(() => exercises.normalizeTitle(value), TypeError);
    }
  });
  test(`${target}：判别联合的成功与失败`, () => {
    assert.equal(exercises.describeResult({ ok: true, value: makeDocument() }), '类型实验（d1）');
    assert.equal(exercises.describeResult({ ok: false, error: '读取失败' }), '错误：读取失败');
  });
  test(`${target}：泛型首项保留值，空数组返回 undefined`, () => {
    const first = { id: 'd1', score: 7 };
    const items = Object.freeze([first, { id: 'd2', score: 9 }]);
    assert.equal(exercises.firstOrUndefined(items), first);
    assert.equal(exercises.firstOrUndefined([]), undefined);
  });
  test(`${target}：按 ID 查找保留额外字段并处理缺失`, () => {
    const first = { id: 'd1', score: 7 };
    const items = Object.freeze([first, { id: 'd2', score: 9 }]);
    assert.equal(exercises.findById(items, 'd1'), first);
    assert.equal(exercises.findById(items, 'missing'), undefined);
    assert.equal(exercises.findById([], 'd1'), undefined);
  });
  test(`${target}：重复 ID 返回首个匹配，不改输入`, () => {
    const first = { id: 'same', marker: 'first' };
    const items = Object.freeze([first, { id: 'same', marker: 'second' }]);
    assert.equal(exercises.findById(items, 'same'), first);
    assert.equal(items.length, 2);
  });
  test(`${target}：详情保留原始正文并隔离可变标签`, () => {
    const document = makeDocument();
    const original = structuredClone(document);
    const detail = exercises.toDetail(document, '第一行\n第二行  ');
    assert.deepEqual(detail, { ...original, content: '第一行\n第二行  ' });
    assert.notEqual(detail, document);
    assert.notEqual(detail.tags, document.tags);
    detail.tags.push('新标签');
    assert.deepEqual(document, original);
  });
  test(`${target}：详情拒绝非字符串，空正文仍合法`, () => {
    assert.equal(exercises.toDetail(makeDocument(), '').content, '');
    for (const value of [undefined, null, 42, {}]) {
      assert.throws(() => exercises.toDetail(makeDocument(), value), TypeError);
    }
  });
  test(`${target}：笔记保留 ID，清理首尾空白`, () => {
    assert.deepEqual(exercises.createNote('n1', 'd1', '  我的记录\n'), { id: 'n1', documentId: 'd1', text: '我的记录' });
  });
  test(`${target}：笔记拒绝空或非字符串输入`, () => {
    for (const value of ['', ' \n ', undefined, null, 0, {}]) {
      assert.throws(() => exercises.createNote('n1', 'd1', value), TypeError);
    }
  });
}

