import type { Doc, Span } from '../packages/contracts/index.ts';
import { library } from '../packages/engine/corpus.ts';

export const docs: Doc[] = [
  ...library,
  {
    id: 'env',
    version: 1,
    tag: '实验',
    title: '环境隔离',
    text: '环境隔离采用独立 Conda prefix，Python 工具使用专用解释器。',
  },
  {
    id: 'cancel',
    version: 1,
    tag: '实验',
    title: '取消语义',
    text: '取消请求先由 Node 记录。Python 服务在停止写入后确认。浏览器断开进度订阅不代表取消。',
  },
  {
    id: 'sse',
    version: 1,
    tag: '实验',
    title: '阶段进度',
    text: '浏览器使用 SSE 订阅进度。刷新页面后先查任务状态。',
  },
  {
    id: 'rev',
    version: 1,
    tag: '实验',
    title: '引用坐标',
    text: '引用坐标使用 Unicode 码点。原文的换行与空格保持原样。',
  },
  {
    id: 'cost',
    version: 1,
    tag: '实验',
    title: '调用预算',
    text: '调用前由业务服务预留预算。失联响应的费用记作未知。',
  },
];
function gold(doc: string, text: string): Span {
  const source = docs.find((d) => d.id === doc)!;
  const index = source.text.indexOf(text);
  if (index < 0) throw new Error('标注错误 ' + doc);
  const start = Array.from(source.text.slice(0, index)).length;
  return { doc, version: source.version, start, end: start + Array.from(text).length };
}
const policy = ['policy-2025', 'policy-2026', 'notice', 'draft', 'guide'];
const lab = ['cancel', 'sse', 'rev', 'cost', 'env'];
export const cases = [
  { id: '01', q: '环境隔离采用什么 Python 方案？', ids: lab, truth: [gold('env', '独立 Conda prefix')] },
  { id: '02', q: '浏览器断开进度订阅是否取消？', ids: lab, truth: [gold('cancel', '不代表取消')] },
  { id: '03', q: '引用坐标使用什么单位？', ids: lab, truth: [gold('rev', 'Unicode 码点')] },
  { id: '04', q: '失联响应的费用如何处理？', ids: lab, truth: [gold('cost', '费用记作未知')] },
  { id: '05', q: '刷新页面后先查什么？', ids: lab, truth: [gold('sse', '先查任务状态')] },
  { id: '06', q: '旧版方案的免费试用期是多少天？', ids: policy, truth: [gold('policy-2025', '14 天')] },
  {
    id: '07',
    q: '新版方案将标准版免费试用期调整为多少天？',
    ids: policy,
    truth: [gold('policy-2026', '7 天')],
  },
  {
    id: '08',
    q: '此前已开通试用的客户仍然适用什么政策？',
    ids: policy,
    truth: [gold('notice', '仍然适用旧版试用期')],
  },
  { id: '09', q: '用户可以将笔记导出为什么格式？', ids: policy, truth: [gold('guide', 'Markdown')] },
  {
    id: '10',
    q: '新版方案将试用期从多少天改为多少天？何时生效？',
    ids: policy,
    truth: [
      gold('policy-2025', '14 天'),
      gold('policy-2026', '7 天'),
      gold('notice', '2026 年 3 月 1 日'),
    ],
  },
  { id: '11', q: '新版方案的正式版年费是多少？', ids: policy, truth: [] },
  { id: '12', q: '鲸鱼迁徙地图坐标是多少？', ids: lab, truth: [] },
];
