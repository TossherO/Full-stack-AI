export default function LearnerIntegration() {
  return <>
    <a className="skip-link" href="#integration-main">跳到联调练习</a>
    <header className="page-header"><p className="eyebrow">W23–24 · 学员入口</p><h1>真实 HTTP 联调：核心行为待实现</h1><p>这是隔离的练习壳子，不代表原前端作业、认证或联调已完成。</p></header>
    <main id="integration-main" tabIndex={-1}>
      <section className="notice"><h2>先完成自己的 API 与任务</h2><p>HTTP 数据层位于 <code>src/api/http/</code>；在 <code>src/integration/learner/exercises.ts</code> 实现 TODO，再连接自己的组件。这里不自动发送真实业务请求。</p><p>原 <a href="./index.html">前端学员入口</a> 与 <a href="./reference.html">Mock 机制实验</a> 保持不变。<a href="./integration-reference.html">独立 HTTP 参考</a> 需要显式选择后台模式，不是通关捷径。</p></section>
      <section className="panel"><h2>任务一：会话与身份</h2><p>TODO：token → login/me → SID/token 轮换 → logout；401 清理用户数据，失败不能假称退出成功。密码与 token 不写 localStorage。</p><button type="button" disabled>登录（尚未连接）</button></section>
      <section className="panel"><h2>任务二：资料与笔记</h2><p>TODO：运行时 DTO 校验、分页与详情、文档和笔记 CRUD；所有权只由服务端决定。</p><button type="button" disabled>保存笔记（尚未连接）</button></section>
      <section className="panel"><h2>任务三：故障与真实证据</h2><p>TODO：请求代次防止 A 的迟到响应覆盖 B；区分 401/403/404/409/503、HTML 回退与取消。写入取消后结果未确认，不自动重复提交。实际执行刷新/重启、Cookie/Network 与双账号检查。</p><p>本入口没有 AI 或摘要。</p></section>
    </main>
  </>;
}
