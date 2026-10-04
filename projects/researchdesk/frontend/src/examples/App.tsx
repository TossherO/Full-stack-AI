import { useState } from 'react';
import { StateLab } from './StateLab';
import { AsyncLab } from './AsyncLab';
import { PerformanceLab } from './PerformanceLab';

type Experiment = 'state' | 'async' | 'performance';

export default function ExampleApp() {
  const [experiment, setExperiment] = useState<Experiment>('state');
  const tabs: { id: Experiment; label: string }[] = [
    { id: 'state', label: '状态机制' },
    { id: 'async', label: '异步与取消' },
    { id: 'performance', label: '开发模式测量' },
  ];
  return (
    <>
      <a className="skip-link" href="#reference-main">跳到机制实验</a>
      <header className="page-header">
        <p className="eyebrow">ResearchDesk · 独立参考实验</p>
        <h1>读懂机制，再回到自己的项目</h1>
        <p>三个相互独立的小实验，不是预填好的完整工作台；不调用真实模型，不连接后端。</p>
        <a href="./index.html">返回学员入口（保留核心 TODO）</a>
      </header>
      <main id="reference-main" tabIndex={-1}>
        <nav aria-label="机制实验选择" className="actions panel">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" aria-pressed={experiment === tab.id}
              onClick={() => setExperiment(tab.id)}>{tab.label}</button>
          ))}
        </nav>
        {experiment === 'state' && <StateLab />}
        {experiment === 'async' && <AsyncLab />}
        {experiment === 'performance' && <PerformanceLab />}
      </main>
    </>
  );
}
