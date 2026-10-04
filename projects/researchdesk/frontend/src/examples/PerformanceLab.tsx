import { Profiler, useMemo, useRef, useState } from 'react';
import type { ProfilerOnRenderCallback } from 'react';
import { generateDocuments } from '../mocks/fixtures';

interface Sample { commits: number; lastMs: number; maxMs: number }
const emptySample = (): Sample => ({ commits: 0, lastMs: 0, maxMs: 0 });

export function PerformanceLab() {
  const documents = useMemo(() => generateDocuments(500), []);
  const [query, setQuery] = useState('');
  const measured = useRef<Sample>(emptySample());
  const [snapshot, setSnapshot] = useState<Sample | null>(null);
  const needle = query.trim().toLocaleLowerCase();
  const visible = documents.filter((document) => document.title.toLocaleLowerCase().includes(needle));
  const recordRender: ProfilerOnRenderCallback = (_id, _phase, actualDuration) => {
    // 不在每个 Profiler 回调中 setState，否则测量工具会自己制造重复渲染。
    measured.current = {
      commits: measured.current.commits + 1,
      lastMs: actualDuration,
      maxMs: Math.max(measured.current.maxMs, actualDuration),
    };
  };

  return (
    <section aria-labelledby="performance-lab-heading">
      <h2 id="performance-lab-heading">测量实验：固定 500 条人工资料</h2>
      <p className="notice">Profiler 记录的是本实验列表子树的 React 渲染，不是网络、完整输入延迟或布局耗时。开发模式和 StrictMode 会影响数据；这些数字不能作为产品性能结论。构建预览中 Profiler 回调可能不启用，真实基线应使用浏览器性能工具。</p>
      <section className="panel" aria-labelledby="performance-controls-heading">
        <h3 id="performance-controls-heading">同条件记录，再决定是否优化</h3>
        <label htmlFor="performance-query">筛选 500 条资料</label>
        <input id="performance-query" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        <p>匹配 {visible.length} / {documents.length} 条。</p>
        <div className="actions">
          <button type="button" onClick={() => setSnapshot({ ...measured.current })}>记录开发模式样本</button>
          <button type="button" className="secondary" onClick={() => { measured.current = emptySample(); setSnapshot(null); }}>清空样本记录</button>
        </div>
        <p role="status">{snapshot ? `此前提交 ${snapshot.commits} 次；最近 ${snapshot.lastMs.toFixed(2)}ms；最大 ${snapshot.maxMs.toFixed(2)}ms。`
          : '尚未记录。先输入固定搜索词，再点击记录。'}</p>
        <p className="muted">按钮保存此前的提交样本，不包含这次点击自己造成的提交。清空后的下一次渲染也会产生新样本。</p>
      </section>
      <Profiler id="fixed-document-list" onRender={recordRender}>
        <ul className="document-list panel performance-list" aria-label="500 条资料的筛选结果">
          {visible.map((document) => <li key={document.id}><strong>{document.title}</strong><span className="muted"> · {document.id}</span></li>)}
        </ul>
      </Profiler>
      <section className="panel" aria-labelledby="performance-evidence-heading">
        <h3 id="performance-evidence-heading">手工真实浏览器基线</h3>
        <p>记录浏览器版本、运行模式、500 条数据、固定搜索词和同样的输入操作；保存录制证据。找不到瓶颈时记录证据，不为了完成任务到处添加 memo。</p>
        <p>性能记录模板位于仓库 <code>docs/templates.md</code>。自动化 DOM 测试不证明布局、滚动或交互性能。</p>
      </section>
    </section>
  );
}
