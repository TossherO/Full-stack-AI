import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { documents, generateDocuments } from '../../src/mocks/fixtures';
import { createMockApi } from '../../src/mocks/mockApi';
import type { DocumentDetail } from '../../src/types';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  try {
    // 禁止用 afterEach 的 clearAllTimers 把资源泄漏隐藏成通过。
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

describe('确定性列表与详情 Mock', () => {
  it('默认 150ms 返回三个自造列表项，不携带正文', async () => {
    const request = createMockApi().listDocuments();
    let completed = false;
    void request.then(() => { completed = true; });
    await vi.advanceTimersByTimeAsync(149);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await request;
    expect(result.map((entry) => entry.id)).toEqual(['doc-a', 'doc-b', 'doc-c']);
    expect(result[0]).not.toHaveProperty('content');
    expect(result.every((entry) => entry.sourceUrl.startsWith('https://example.invalid/'))).toBe(true);
  });

  it('空列表与失败分别返回，不随机混淆', async () => {
    const empty = createMockApi({ listMode: 'empty', listDelayMs: 10 }).listDocuments();
    await vi.advanceTimersByTimeAsync(10);
    expect(await empty).toEqual([]);
    const failure = createMockApi({ listMode: 'error', listDelayMs: 20 }).listDocuments();
    const assertion = expect(failure).rejects.toThrow('模拟列表加载失败');
    await vi.advanceTimersByTimeAsync(20);
    await assertion;
  });

  it('详情按 ID 延迟；未配置 ID 回退 150ms，B 可以先于 A 返回', async () => {
    const api = createMockApi({ detailDelayMs: { 'doc-a': 300, 'doc-b': 20 } });
    const order: string[] = [];
    const a = api.getDocument('doc-a').then((entry) => { order.push(entry.id); return entry; });
    const b = api.getDocument('doc-b').then((entry) => { order.push(entry.id); return entry; });
    const c = api.getDocument('doc-c').then((entry) => { order.push(entry.id); return entry; });
    await vi.advanceTimersByTimeAsync(20);
    expect(order).toEqual(['doc-b']);
    expect((await b).content).toContain('<img');
    await vi.advanceTimersByTimeAsync(130);
    expect(order).toEqual(['doc-b', 'doc-c']);
    await vi.advanceTimersByTimeAsync(150);
    await Promise.all([a, c]);
    expect(order).toEqual(['doc-b', 'doc-c', 'doc-a']);
  });

  it('修改返回数据不能污染下一次读取或种子', async () => {
    const api = createMockApi({ listDelayMs: 0, detailDelayMs: 0 });
    const first = await api.listDocuments();
    const row = first[0];
    expect(row).toBeDefined();
    if (!row) throw new Error('缺少测试资料');
    row.title = '被外部修改';
    row.tags.push('污染');
    const detail = await api.getDocument('doc-a');
    detail.content = '被修改正文';
    detail.tags.push('污染');
    const again = await api.getDocument('doc-a');
    expect(again.title).not.toBe('被外部修改');
    expect(again.content).not.toBe('被修改正文');
    expect(again.tags).not.toContain('污染');
    expect(documents[0]?.tags).not.toContain('污染');
  });

  it('未知 ID 立即失败且不生成计时器', async () => {
    await expect(createMockApi().getDocument('missing')).rejects.toThrow('未知模拟资料 ID');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('预先取消列表/详情以 AbortError 拒绝，优先于未知 ID', async () => {
    const controller = new AbortController();
    controller.abort();
    const api = createMockApi();
    await expect(api.listDocuments({ signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    await expect(api.getDocument('missing', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('等待中取消列表/详情立即清理 timer 和监听，不等待原延迟', async () => {
    const api = createMockApi({ listDelayMs: 900, detailDelayMs: 900 });
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const list = api.listDocuments({ signal: controller.signal });
    const detail = api.getDocument('doc-a', { signal: controller.signal });
    const assertions = [
      expect(list).rejects.toMatchObject({ name: 'AbortError' }),
      expect(detail).rejects.toMatchObject({ name: 'AbortError' }),
    ];
    expect(vi.getTimerCount()).toBe(2);
    controller.abort();
    await Promise.all(assertions);
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('正常结束也移除 abort 监听，结束后取消没有副作用', async () => {
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const request = createMockApi({ listDelayMs: 10 }).listDocuments({ signal: controller.signal });
    await vi.advanceTimersByTimeAsync(10);
    expect(await request).toHaveLength(3);
    expect(remove).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('零延迟仍响应紧接着的取消，不把旧详情成功返回', async () => {
    const controller = new AbortController();
    const request = createMockApi({ detailDelayMs: 0 }).getDocument('doc-a', { signal: controller.signal });
    const assertion = expect(request).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await assertion;
  });

  it('拒绝负数/无限/NaN 模拟延迟，避免怪异计时器行为', () => {
    for (const delay of [-1, Infinity, NaN]) {
      expect(() => createMockApi({ listDelayMs: delay })).toThrow('模拟延迟');
      expect(() => createMockApi({ chunkDelayMs: delay })).toThrow('模拟延迟');
      expect(() => createMockApi({ detailDelayMs: { 'doc-a': delay } })).toThrow('模拟延迟');
    }
  });
});

describe('可主动取消的模拟摘要', () => {
  it('正常输出三个固定片段并结束，不接网络/AI', async () => {
    const api = createMockApi({ chunkDelayMs: 40 });
    const chunks: string[] = [];
    const consume = (async () => {
      for await (const chunk of api.streamSummary('doc-a')) chunks.push(chunk);
    })();
    await vi.advanceTimersByTimeAsync(39);
    expect(chunks).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(chunks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(80);
    await consume;
    expect(chunks).toHaveLength(3);
    expect(chunks.join('')).toContain('不是模型生成结果');
    const repeat: string[] = [];
    const second = (async () => { for await (const chunk of api.streamSummary('doc-a')) repeat.push(chunk); })();
    await vi.runAllTimersAsync();
    await second;
    expect(repeat).toEqual(chunks);
  });

  it('预先取消在第一次 next 时拒绝，不创建 timer', async () => {
    const controller = new AbortController();
    controller.abort();
    const iterator = createMockApi().streamSummary('doc-a', { signal: controller.signal })[Symbol.asyncIterator]();
    await expect(iterator.next()).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('首片段前取消清除等待，不产生文本', async () => {
    const controller = new AbortController();
    const iterator = createMockApi({ chunkDelayMs: 500 }).streamSummary('doc-a', { signal: controller.signal })[Symbol.asyncIterator]();
    const first = iterator.next();
    const assertion = expect(first).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(1);
    controller.abort();
    await assertion;
    expect(await iterator.next()).toEqual({ value: undefined, done: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('首片段后、下一片段等待中取消不再追加', async () => {
    const controller = new AbortController();
    const iterator = createMockApi({ chunkDelayMs: 50 }).streamSummary('doc-b', { signal: controller.signal })[Symbol.asyncIterator]();
    const first = iterator.next();
    await vi.advanceTimersByTimeAsync(50);
    expect((await first).done).toBe(false);
    const second = iterator.next();
    const assertion = expect(second).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(20);
    controller.abort();
    await assertion;
    await vi.advanceTimersByTimeAsync(500);
    expect(await iterator.next()).toEqual({ value: undefined, done: true });
  });

  it('yield 间隙取消，下一次 next 无 timer 即拒绝', async () => {
    const controller = new AbortController();
    const iterator = createMockApi({ chunkDelayMs: 20 }).streamSummary('doc-a', { signal: controller.signal })[Symbol.asyncIterator]();
    const first = iterator.next();
    await vi.advanceTimersByTimeAsync(20);
    await first;
    controller.abort();
    await expect(iterator.next()).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('失败模式保留首片段，第二周期确定性失败，关闭生成器', async () => {
    const iterator = createMockApi({ summaryMode: 'error', chunkDelayMs: 20 }).streamSummary('doc-a')[Symbol.asyncIterator]();
    const first = iterator.next();
    await vi.advanceTimersByTimeAsync(20);
    expect((await first).value).toContain('模拟摘要');
    const second = iterator.next();
    const assertion = expect(second).rejects.toThrow('首个片段后失败');
    await vi.advanceTimersByTimeAsync(20);
    await assertion;
    expect(await iterator.next()).toEqual({ value: undefined, done: true });
  });

  it('未知 ID 即刻失败，不产生片段或 timer', async () => {
    const iterator = createMockApi().streamSummary('missing')[Symbol.asyncIterator]();
    await expect(iterator.next()).rejects.toThrow('未知模拟资料 ID');
  });

  it('消费者正常 break 关闭迭代器，没有后台继续生成', async () => {
    const consume = (async () => {
      for await (const chunk of createMockApi({ chunkDelayMs: 10 }).streamSummary('doc-c')) {
        expect(chunk).toContain('模拟摘要');
        break;
      }
    })();
    await vi.advanceTimersByTimeAsync(10);
    await consume;
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('人工夹具与性能样本', () => {
  it('生成数据 ID 唯一、结果确定、标签不共享引用', () => {
    const rows = generateDocuments(500);
    expect(rows).toHaveLength(500);
    expect(new Set(rows.map((row) => row.id)).size).toBe(500);
    expect(rows).toEqual(generateDocuments(500));
    rows[0]?.tags.push('修改');
    expect(rows[3]?.tags).not.toContain('修改');
    expect(documents[0]?.tags).not.toContain('修改');
    expect(generateDocuments(0)).toEqual([]);
  });

  it('拒绝不合理样本规模，保留纯文本 HTML 测试样本', () => {
    for (const count of [-1, 1.5, Infinity, 100_001]) expect(() => generateDocuments(count)).toThrow('count');
    const detail: DocumentDetail | undefined = documents.find((entry) => entry.id === 'doc-b');
    expect(detail?.content).toContain('<img');
  });
});
