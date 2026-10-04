import { useState } from 'react';

/** W12 的单机制教学组件，不参与 ResearchDesk 功能，也不是六类作业答案。 */
export function CounterDemo() {
  const [count, setCount] = useState(0);
  return (
    <section aria-label="测试入门计数器">
      <button type="button" onClick={() => setCount((previous) => previous + 1)}>记录点击</button>
      <p role="status">已点击 {count} 次</p>
    </section>
  );
}
