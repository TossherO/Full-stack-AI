import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiFailure, describeFailure } from '../../api/http/client';
import type { SafeUser } from '../../api/http/contracts';
import type { CursorPage } from '../../data/contracts';
import { createAiApis } from '../client';
import type { AiApis, AiApproval, AiCitation, AiOperation, AiResult, AiSource, AiTask } from '../contracts';
import { terminal } from '../contracts';
import { citationExcerpt } from '../validators';
import { createRecentTaskStore } from './recent-task';
const key = () => `ai_${crypto.randomUUID().replaceAll('-', '')}`;
const emptyPage = (): CursorPage => ({ items: [], limit: 20, nextCursor: null });

/** 显式答案入口；浏览器只管理订阅，不承担后台执行和取消确认。 */
export default function AiReference({ api: provided }: { api?: AiApis }) {
  const [defaultApi] = useState(() => createAiApis()); const api = provided ?? defaultApi;
  const [recent] = useState(() => createRecentTaskStore(() => window.sessionStorage));
  const mode = import.meta.env.VITE_BACKEND_MODE ?? 'learner';
  const [user, setUser] = useState<SafeUser | null>(null); const [username, setUsername] = useState(''); const [password, setPassword] = useState('');
  const [documents, setDocuments] = useState(emptyPage); const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState(''); const [content, setContent] = useState('');
  const [question, setQuestion] = useState(''); const [operation, setOperation] = useState<AiOperation>('answer'); const [slow, setSlow] = useState(false); const [requestKey, setRequestKey] = useState(key);
  const [taskId, setTaskId] = useState(''); const [task, setTask] = useState<AiTask | null>(null); const [result, setResult] = useState<AiResult | null>(null); const [approval, setApproval] = useState<AiApproval | null>(null);
  const [source, setSource] = useState<{ value: AiSource; citation: AiCitation; excerpt: string } | null>(null);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('正在确认会话。'); const [busy, setBusy] = useState(false); const [subscribed, setSubscribed] = useState(false);
  const alive = useRef(false); const identity = useRef(0); const choice = useRef(0); const sourceChoice = useRef(0); const active = useRef(new Set<AbortController>());
  const subscription = useRef<(() => void) | null>(null); const currentTask = useRef<AiTask | null>(null);
  const verifiedUser = useRef<SafeUser | null>(null);
  function stopSubscription() { subscription.current?.(); subscription.current = null; setSubscribed(false); }
  function clearIdentity(clearApi = true, forgetHandle = true) {
    identity.current++; choice.current++; sourceChoice.current++; stopSubscription(); for (const c of active.current) c.abort(); active.current.clear();
    if (forgetHandle) recent.clear(); verifiedUser.current = null;
    if (clearApi) api.clearSessionState(); currentTask.current = null;
    setUser(null); setDocuments(emptyPage()); setSelected([]); setTitle(''); setContent(''); setQuestion(''); setTaskId(''); setTask(null); setResult(null); setApproval(null); setSource(null); setRequestKey(key()); setBusy(false); setError('');
  }
  async function run<T>(label: string, action: (signal: AbortSignal) => Promise<T>, publish: (value: T) => void, current: () => boolean = () => true, failed?: (failure: unknown) => void) {
    const epoch = identity.current; const controller = new AbortController(); active.current.add(controller); setBusy(true); setError('');
    try { const value = await action(controller.signal); if (alive.current && epoch === identity.current && current() && !controller.signal.aborted) { publish(value); setNotice(`${label}完成。`); } }
    catch (failure) { if (alive.current && epoch === identity.current && current()) { failed?.(failure); if (failure instanceof ApiFailure && failure.status === 401) clearIdentity(); setError(`${label}：${describeFailure(failure)}`); } }
    finally { active.current.delete(controller); if (alive.current && epoch === identity.current) setBusy(active.current.size > 0); }
  }
  function loadDocuments(cursor?: string) { void run('读取本人资料', signal => api.business.listDocuments(cursor, { signal }), page => { setDocuments(page); setSelected([]); }); }
  function refreshSession() {
    clearIdentity(true, false); setPassword('');
    void run('刷新会话', async signal => { await api.auth.csrf({ signal }); return api.auth.me({ signal }); }, me => {
      verifiedUser.current = me; setUser(me);
      const handle = recent.read(me.id, mode);
      if (handle) selectTask(handle.taskId, me, true);
      loadDocuments();
    });
  }
  useEffect(() => { alive.current = true; refreshSession(); return () => { alive.current = false; identity.current++; choice.current++; subscription.current?.(); for (const c of active.current) c.abort(); active.current.clear(); api.clearSessionState(); }; }, [api, mode]);
  function login(event: FormEvent) { event.preventDefault(); const credentials = { username, password }; setPassword(''); clearIdentity(false); void run('登录', async signal => {
    // 401会同时清客户端token；显式登录重新取匿名/当前会话CSRF，不复用旧token。
    await api.auth.csrf({ signal }); return api.auth.login(credentials, { signal });
  }, me => { verifiedUser.current = me; setUser(me); loadDocuments(); }); }
  function logout() { clearIdentity(false); setPassword(''); void run('退出', async signal => { await api.auth.logout({ signal }); await api.auth.csrf({ signal }); }, () => {}); }
  function createDocument(event: FormEvent) {
    event.preventDefault(); void run('创建人工资料', signal => api.business.createDocument({ title, content, sourceUrl: 'https://example.invalid/ai-learning', tags: ['ai-learning'] }, { signal }), doc => { setTitle(''); setContent(''); setDocuments(page => ({ ...page, items: [doc, ...page.items.filter(x => x.id !== doc.id)].slice(0, page.limit) })); setSelected([doc.id]); });
  }
  function consumeTask(next: AiTask, epoch: number) {
    if (choice.current !== epoch || (currentTask.current?.id === next.id && currentTask.current.revision >= next.revision)) return;
    currentTask.current = next; setTask(next);
    if (terminal(next)) stopSubscription();
    if (next.status === 'succeeded') { setApproval(null); void run('读取已提交结果', signal => api.business.getResult(next.id, { signal }), value => { if (value.taskId !== next.id) throw new ApiFailure('结果任务 ID 不一致。', 'protocol'); setResult(value); }, () => choice.current === epoch); }
    else if (next.status === 'waiting_approval') { void run('读取审批预览', signal => api.business.getApproval(next.id, { signal }), value => { if (value.taskId !== next.id) throw new ApiFailure('审批任务 ID 不一致。', 'protocol'); setApproval(value); }, () => choice.current === epoch); }
    else { setApproval(null); setResult(null); setSource(null); }
  }
  function watch(next: AiTask, epoch: number) {
    consumeTask(next, epoch); if (terminal(next)) return;
    const owner = identity.current; setSubscribed(true);
    const close = api.business.subscribe(next.id, value => { if (alive.current && identity.current === owner && choice.current === epoch) consumeTask(value, epoch); }, failure => { if (alive.current && identity.current === owner && choice.current === epoch) { stopSubscription(); if (failure instanceof ApiFailure && [403, 404].includes(failure.status ?? 0) && verifiedUser.current) recent.forgetTask(verifiedUser.current.id, mode, next.id); if (failure instanceof ApiFailure && failure.status === 401) clearIdentity(); setError(`阶段订阅：${describeFailure(failure)}`); } });
    subscription.current = close;
  }
  function selectTask(id: string, owner = verifiedUser.current, restoring = false) {
    if (!owner || verifiedUser.current?.id !== owner.id) return;
    const epoch = ++choice.current; sourceChoice.current++; stopSubscription(); currentTask.current = null; setTask(null); setResult(null); setApproval(null); setSource(null); setTaskId(id);
    void run(restoring ? '恢复最近任务' : '读取任务状态', signal => api.business.getTask(id, { signal }), next => {
      if (next.id !== id) throw new ApiFailure('任务 ID 不一致。', 'protocol');
      if (!restoring) recent.remember(owner.id, mode, next.id);
      watch(next, epoch);
    }, () => choice.current === epoch && verifiedUser.current?.id === owner.id, failure => {
      if (failure instanceof ApiFailure && [403, 404].includes(failure.status ?? 0)) recent.forgetTask(owner.id, mode, id);
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault(); const sources = documents.items.filter(doc => selected.includes(doc.id)).map(doc => ({ documentId: doc.id, expectedVersion: doc.version }));
    const owner = verifiedUser.current; const epoch = choice.current;
    void run('受理 AI 任务', signal => api.business.createTask({ operation, question, sources, config: { model: 'fake-v1', embedding: 'mock-v1', chunkSize: 400, overlap: 80, topK: 5, fault: slow ? 'slow' : 'none' } }, requestKey, { signal }), accepted => {
      if (!owner) return; recent.remember(owner.id, mode, accepted.taskId); selectTask(accepted.taskId, owner);
    }, () => choice.current === epoch && !!owner && verifiedUser.current?.id === owner.id);
  }
  function cancel() { if (!task) return; const epoch = choice.current; const id = task.id; void run('请求取消（等待确认）', signal => api.business.cancelTask(id, { signal }), next => consumeTask(next, epoch), () => choice.current === epoch); }
  function decide(decision: 'approve' | 'reject') { if (!task || !approval) return; const epoch = choice.current; const id = task.id; const ticket = approval; void run(decision === 'approve' ? '批准固定动作' : '拒绝固定动作', signal => api.business.decideApproval(id, { approvalId: ticket.id, expectedRevision: ticket.revision, decision }, { signal }), next => consumeTask(next, epoch), () => choice.current === epoch); }
  function readSource(citation: AiCitation) {
    const epoch = choice.current; const selectedSource = ++sourceChoice.current; setSource(null);
    void run('读取引用快照', async signal => { const value = await api.business.getSource(citation.sourceVersionId, { signal }); try { return { value, citation, excerpt: citationExcerpt(value, citation) }; } catch { throw new ApiFailure('引用坐标或引文不匹配，不展示未经验证内容。', 'protocol'); } }, setSource, () => choice.current === epoch && sourceChoice.current === selectedSource);
  }
  return <>
    <a className="skip-link" href="#ai-main">跳到 AI 参考</a><header className="page-header"><p className="eyebrow">A1–A5 · 显式参考入口</p><h1>AI 资料研究工作台</h1><p>离线 fake 工程样机：不调用真实模型、不联网抓网页；mock 召回不等于语义效果。</p></header>
    <main id="ai-main" tabIndex={-1}>
      <section className="notice"><h2>入口与安全边界</h2><p>页面不替你选择后台参考答案。代理模式：{import.meta.env.VITE_BACKEND_MODE ?? 'learner'}。仅限本人资料，最多5份；关闭页面只断开订阅，不取消后台任务。</p><p><a href="./ai.html">AI 学员 TODO</a> · <a href="./data-reference.html">数据机制参考</a> · <a href="./integration-reference.html">旧资料管理</a></p></section>
      <section className="panel"><h2>会话</h2><p>当前用户：<strong>{user?.username ?? '未确认登录'}</strong></p>{!user && <form className="integration-form" onSubmit={login}><label>用户名<input autoComplete="username" required value={username} onChange={e => setUsername(e.target.value)} /></label><label>密码<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label><button disabled={busy}>登录</button></form>}<div className="actions"><button disabled={busy} onClick={refreshSession}>刷新会话与资料</button><button disabled={!user} onClick={logout}>退出</button></div></section>
      <p role="status">{notice} {busy ? '短请求处理中。' : '无活动短请求。'}</p>{error && <p role="alert">{error}</p>}
      {user && <>
        <section className="panel"><h2>本人资料</h2><p>选中资料的当前版本成为固定输入；从 AI 范围归档后，旧资料页仍可看到。</p><div className="actions"><button disabled={busy} onClick={() => loadDocuments()}>读取首批资料</button><button disabled={busy || !documents.nextCursor} onClick={() => loadDocuments(documents.nextCursor ?? undefined)}>读取下一批资料</button></div><ul>{documents.items.map(doc => <li key={doc.id}><label><input type="checkbox" checked={selected.includes(doc.id)} disabled={busy || (!selected.includes(doc.id) && selected.length >= 5)} onChange={e => setSelected(old => e.target.checked ? [...old, doc.id] : old.filter(id => id !== doc.id))} />{doc.title} · v{doc.version}</label></li>)}</ul><p>已选 {selected.length}/5。</p>
          <form className="integration-form" onSubmit={createDocument}><label>人工资料标题<input maxLength={120} required value={title} onChange={e => setTitle(e.target.value)} /></label><label>人工资料正文<textarea rows={4} maxLength={8000} required value={content} onChange={e => setContent(e.target.value)} /></label><button disabled={busy}>创建资料（不抓取 URL）</button></form>
        </section>
        <section className="panel"><h2>问答、摘要与整理建议</h2><form className="integration-form" onSubmit={submit}><label>任务类型<select value={operation} onChange={e => setOperation(e.target.value as AiOperation)}><option value="answer">资料问答</option><option value="summary">研究摘要</option><option value="archive_proposal">资料整理建议（需审批）</option></select></label><label>问题或摘要要求<textarea rows={3} maxLength={1000} required value={question} onChange={e => setQuestion(e.target.value)} /></label><label><input type="checkbox" checked={slow} onChange={e => setSlow(e.target.checked)} />慢 fake（观察进度或取消）</label><label>AI 幂等键<input aria-label="AI 幂等键" maxLength={80} value={requestKey} onChange={e => setRequestKey(e.target.value)} /></label><button type="button" disabled={busy} onClick={() => setRequestKey(key())}>生成新操作的键</button><button disabled={busy || selected.length === 0}>提交 AI 任务</button></form><p>202 仅表示 PG 受理。新操作用新键；结果未确认时先查询，不自动重放写入。</p></section>
        <section className="panel"><h2>持久任务与阶段</h2><label>AI 任务 ID<input maxLength={80} value={taskId} onChange={e => { choice.current++; stopSubscription(); currentTask.current = null; setTask(null); setResult(null); setApproval(null); setSource(null); setTaskId(e.target.value); }} /></label><div className="actions"><button disabled={busy || !taskId.trim()} onClick={() => selectTask(taskId.trim())}>读取任务并订阅</button><button disabled={!subscribed} onClick={() => { stopSubscription(); setNotice('已停止阶段订阅；后台任务没有取消。'); }}>停止订阅（不取消任务）</button></div><p>本tab可在24小时内只读找回最近任务：先确认登录，再GET状态，不重提任务或审批。sessionStorage仅存有界句柄，不存正文、结果或秘密；不是授权凭证，不跨设备同步。存储不可用时请复制任务ID手工查询；退出/身份或模式不符会清除此句柄，不写入localStorage。</p>
          {task && <><p>业务状态：<strong>{task.status}</strong> · 阶段：<strong>{task.phase}</strong> · revision {task.revision} · generation {task.generation}</p><p>截止时间：{task.deadlineAt}；阶段订阅：{subscribed ? '进行中' : '已关闭'}。</p>{task.error && <p>脱敏原因：{task.error.code} · {task.error.message}</p>}{task.status === 'cancel_requested' && <p>取消请求已持久保存，执行侧尚未确认停止。</p>}{task.status === 'cancelled' && <p>业务取消已确认：{task.stopReason}。{task.stopReason === 'deadline_fenced' && '仅确认系统推进/提交被隔离，供应商远端是否停止未知，可能仍计费。'}</p>}<button disabled={busy || terminal(task) || task.status === 'cancel_requested'} onClick={cancel}>请求取消任务</button></>}
          {approval && task?.status === 'waiting_approval' && <div className="notice"><h3>待审批：从 AI 资料库归档</h3><p>{approval.rationale}</p><ul>{approval.targets.map(t => <li key={t.documentId}>{t.title} · v{t.expectedVersion} · {t.documentId}</li>)}</ul><p>只改变 AI 检索范围，不删除资料。票据截止 {approval.expiresAt}；revision {approval.revision}。</p><p className="muted">动作摘要：{approval.actionHash}</p><div className="actions"><button disabled={busy || approval.decision !== null} onClick={() => decide('approve')}>批准上列固定动作</button><button disabled={busy || approval.decision !== null} onClick={() => decide('reject')}>拒绝（不改资料）</button></div></div>}
          {result && <div className="notice"><h3>已提交结果</h3>{result.output.operation === 'archive_proposal' ? <p>经审批的整理动作已提交，只从 AI 检索范围归档。旧资料仍保留。</p> : <>{result.output.insufficientEvidence && <p role="status">证据不足，不能据此作出结论。</p>}<p className="integration-text">{result.output.answer}</p><ol>{result.output.citations.map(c => <li key={`${c.sourceVersionId}:${c.start}:${c.end}`}><p className="integration-text">{c.quote}</p><button disabled={busy} onClick={() => readSource(c)}>查看引用快照 v{c.documentVersion} [{c.start},{c.end})</button></li>)}</ol></>}<p>费用状态：{result.usage.costStatus}；输入/输出 tokens：{result.usage.inputTokens ?? 'unknown'}/{result.usage.outputTokens ?? 'unknown'}。fake 数字不代表真实模型费用。</p></div>}
          {source && <div className="notice"><h3>引用原文快照：{source.value.title}</h3><p>引用 v{source.value.documentVersion}；当前 v{source.value.currentVersion}。{source.value.documentVersion !== source.value.currentVersion && '这是旧版本快照，不是当前正文。'}{source.value.archivedFromAi && '已从 AI 新检索范围归档；历史引用仍按当前权限读取。'}</p><p>Unicode code points [{source.citation.start},{source.citation.end})。</p><blockquote className="integration-text">{source.excerpt}</blockquote><details><summary>展开该版本完整原文</summary><p className="integration-text">{source.value.content}</p></details></div>}
        </section>
      </>}
    </main>
  </>;
}
