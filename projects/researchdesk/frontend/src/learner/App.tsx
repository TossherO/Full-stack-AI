import { useState } from 'react';

export default function LearnerApp() {
  const [completedSteps, setCompletedSteps] = useState(0);
  return (
    <>
      <a className="skip-link" href="#learner-main">跳到学员练习</a>
      <header className="page-header">
        <p className="eyebrow">ResearchDesk · W7–14 学员入口</p>
        <h1>研究知识工作台：自己实现核心逻辑</h1>
        <p>这是能运行和构建的练习壳子，不是已完成的 AI 产品。</p>
      </header>
      <main id="learner-main" tabIndex={-1}>
        <section className="notice" aria-labelledby="todo-heading">
          <h2 id="todo-heading">本入口保留核心 TODO</h2>
          <p>先实现 <code>src/learner/exercises.ts</code> 的筛选、笔记更新和收藏，再将它们连接到自己的组件。不要导入参考实验来替代作业。</p>
          <p>数据契约位于 <code>src/types.ts</code> 和 <code>src/api/contract.ts</code>；Mock 位于 <code>src/mocks/</code>。W10–11 再实现加载、取消、竞态与模拟摘要。</p>
          <a href="./reference.html">打开独立机制参考实验（不是作业完成入口）</a>
        </section>
        <section className="panel" aria-labelledby="state-example-heading">
          <h2 id="state-example-heading">一个最小状态示例</h2>
          <p>练习记录点击次数：<output aria-label="练习记录点击次数">{completedSteps}</output>。它不表示真正通过了课程验收。</p>
          <button type="button" onClick={() => setCompletedSteps((previous) => previous + 1)}>记录一次练习点击</button>
        </section>
        <div className="workspace">
          <section className="panel" aria-labelledby="learner-list-heading">
            <h2 id="learner-list-heading">资料列表（待实现）</h2>
            <label htmlFor="learner-query">搜索词（尚未连接筛选）</label>
            <input id="learner-query" type="search" placeholder="先实现筛选函数，再连接此输入" />
            <p className="muted">TODO：静态资料、标签、列表、稳定 ID、选中状态。</p>
          </section>
          <section className="panel" aria-labelledby="learner-detail-heading">
            <h2 id="learner-detail-heading">详情与笔记（待实现）</h2>
            <p>TODO：单向数据流、不可变更新、收藏、按文档 ID 保存笔记。</p>
            <button type="button" disabled>保存笔记（尚未实现）</button>
          </section>
        </div>
        <section className="panel" aria-labelledby="learner-ai-heading">
          <h2 id="learner-ai-heading">模拟摘要（W10–11 再实现）</h2>
          <p>TODO：替换数据访问层，区分加载、完成、取消与错误；晚到的旧请求不能覆盖新选择。</p>
        </section>
      </main>
    </>
  );
}
