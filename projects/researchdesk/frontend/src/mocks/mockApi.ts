import type { ResearchApi, RequestOptions } from '../api/contract';
import type { DocumentDetail, ResearchDocument } from '../types';
import { documents } from './fixtures';

export interface MockOptions {
  listMode?: 'normal' | 'empty' | 'error';
  listDelayMs?: number;
  detailDelayMs?: number | Record<string, number>;
  summaryMode?: 'normal' | 'error';
  chunkDelayMs?: number;
}

const DEFAULT_DELAY_MS = 150;

function assertDelay(delay: number): void {
  if (!Number.isFinite(delay) || delay < 0) throw new Error('模拟延迟必须是有限非负数。');
}

function abortError(): DOMException {
  return new DOMException('模拟操作已取消。', 'AbortError');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/** 所有退出路径移除监听；取消必须 clearTimeout，不能只拒绝 Promise。 */
async function wait(delayMs: number, signal?: AbortSignal): Promise<void> {
  throwIfAborted(signal);
  if (delayMs === 0) return;
  await new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, delayMs);
    signal?.addEventListener('abort', cancel, { once: true });
    // 防御调用边界已经取消的 signal，避免留下一整个等待周期。
    if (signal?.aborted) cancel();
  });
  // timer 完成到 async continuation 之间也可能发生取消。
  throwIfAborted(signal);
}

function listItem(document: DocumentDetail): ResearchDocument {
  return { id: document.id, title: document.title, sourceUrl: document.sourceUrl, tags: [...document.tags] };
}

function findDocument(id: string): DocumentDetail {
  const document = documents.find((entry) => entry.id === id);
  if (!document) throw new Error(`未知模拟资料 ID：${id}`);
  return document;
}

/** 无网络、无真实 AI、无随机故障。选项只控制确定性的教学场景。 */
export function createMockApi(options: MockOptions = {}): ResearchApi {
  const listMode = options.listMode ?? 'normal';
  const summaryMode = options.summaryMode ?? 'normal';
  const listDelayMs = options.listDelayMs ?? DEFAULT_DELAY_MS;
  const detailDelayMs = typeof options.detailDelayMs === 'object'
    ? { ...options.detailDelayMs }
    : (options.detailDelayMs ?? DEFAULT_DELAY_MS);
  const chunkDelayMs = options.chunkDelayMs ?? DEFAULT_DELAY_MS;
  assertDelay(listDelayMs);
  assertDelay(chunkDelayMs);
  if (typeof detailDelayMs === 'number') assertDelay(detailDelayMs);
  else Object.values(detailDelayMs).forEach(assertDelay);

  async function listDocuments({ signal }: RequestOptions = {}): Promise<ResearchDocument[]> {
    await wait(listDelayMs, signal);
    throwIfAborted(signal);
    if (listMode === 'error') throw new Error('模拟列表加载失败，请重试正常场景。');
    if (listMode === 'empty') return [];
    return documents.map(listItem);
  }

  async function getDocument(id: string, { signal }: RequestOptions = {}): Promise<DocumentDetail> {
    throwIfAborted(signal);
    const document = findDocument(id);
    const delay = typeof detailDelayMs === 'number' ? detailDelayMs : (detailDelayMs[id] ?? DEFAULT_DELAY_MS);
    await wait(delay, signal);
    throwIfAborted(signal);
    return { ...document, tags: [...document.tags] };
  }

  async function* streamSummary(id: string, { signal }: RequestOptions = {}): AsyncIterable<string> {
    throwIfAborted(signal);
    const document = findDocument(id);
    const chunks = [
      `模拟摘要：${document.title}。\n`,
      `要点：${document.content.slice(0, 64)}\n`,
      '这是固定文本 Mock，不是模型生成结果；请返回原文核对。',
    ];
    for (const [index, chunk] of chunks.entries()) {
      await wait(chunkDelayMs, signal);
      throwIfAborted(signal);
      if (summaryMode === 'error' && index === 1) throw new Error('模拟摘要在首个片段后失败。');
      // 用户可能在 yield 间隙取消，下一轮 wait 会立即拒绝。
      yield chunk;
    }
    throwIfAborted(signal);
  }

  return { listDocuments, getDocument, streamSummary };
}
