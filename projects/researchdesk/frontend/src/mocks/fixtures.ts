import type { DocumentDetail, ResearchDocument } from '../types';

/** 完全自造资料；example.invalid 是占位 URL，不会向公司/真实论文发请求。 */
export const documents: DocumentDetail[] = [
  {
    id: 'doc-a',
    title: '如何记录研究问题与证据',
    sourceUrl: 'https://example.invalid/research-notes',
    tags: ['研究方法', '笔记'],
    content: '这是人工编造的学习资料，不是真实论文。先记录研究问题，再区分事实、假设与待验证证据。每条笔记对应一个稳定资料 ID；当筛选列表变化时，不能用列表下标作为资料身份。',
  },
  {
    id: 'doc-b',
    title: '异步摘要的取消与旧结果',
    sourceUrl: 'https://example.invalid/async-summary',
    tags: ['前端', '异步'],
    content: '这是人工编造的学习资料。用户从 A 切到 B 时，应取消 A 并拒绝过期结果。AbortSignal 不会自动停止自写生成器，计时器必须主动响应。安全测试文本：<img src=x onerror=alert("不应执行")>；这段内容只能作为纯文本显示。',
  },
  {
    id: 'doc-c',
    title: '用行为测试描述用户交互',
    sourceUrl: 'https://example.invalid/behavior-tests',
    tags: ['前端', '测试'],
    content: '这是人工编造的学习资料。测试通过角色与标签找到控件，模拟搜索、编辑笔记、停止摘要等行为。固定延迟和数据有助于复现故障；模拟 DOM 的测试并不能证明真实浏览器的布局、焦点或全部可访问性正确。',
  },
];

/** 性能练习只生成轻量列表项，不称为真实论文数据库。 */
export function generateDocuments(count: number): ResearchDocument[] {
  if (!Number.isSafeInteger(count) || count < 0 || count > 100_000) {
    throw new Error('count 必须是 0–100000 的安全整数。');
  }
  return Array.from({ length: count }, (_, index) => {
    const seed = documents[index % documents.length];
    if (!seed) throw new Error('缺少自造资料种子。');
    const number = index + 1;
    return {
      id: `generated-${number}`,
      title: `${seed.title} · 自造样本 ${number}`,
      sourceUrl: `https://example.invalid/generated/${number}`,
      tags: [...seed.tags],
    };
  });
}
