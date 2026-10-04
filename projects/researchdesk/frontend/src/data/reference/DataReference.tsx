import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiFailure, describeFailure } from '../../api/http/client';
import type { DocumentInput, SafeUser } from '../../api/http/contracts';
import { createDataApis } from '../client';
import type { CursorPage, DataApis, DataDocument, DataNote, DataResult, DataTask, TaskAccepted } from '../contracts';

const empty = (): DocumentInput => ({ title: '', sourceUrl: 'https://example.invalid/data-learning', tags: [], content: '' });
const emptyPage = (): CursorPage => ({ items: [], limit: 5, nextCursor: null });
const newKey = () => `learn_${crypto.randomUUID().replaceAll('-', '')}`;

/** 有限的数据机制交接页：手动刷新，不模拟模型/SSE/完整产品。 */
export default function DataReference({ api: provided }: { api?: DataApis }) {
  const [defaultApi] = useState(() => createDataApis()); const api = provided ?? defaultApi;
  const [user, setUser] = useState<SafeUser | null>(null);
  const [username, setUsername] = useState(''); const [password, setPassword] = useState('');
  const [page, setPage] = useState(emptyPage); const [selected, setSelected] = useState<DataDocument | null>(null);
  const [draft, setDraft] = useState(empty); const [tags, setTags] = useState('');
  const [serverDocument, setServerDocument] = useState<DataDocument | null>(null);
  const [notes, setNotes] = useState<DataNote[]>([]); const [note, setNote] = useState<DataNote | null>(null);
  const [noteDraft, setNoteDraft] = useState(''); const [serverNote, setServerNote] = useState<DataNote | null>(null);
  const [practiceText, setPracticeText] = useState('');
  const [key, setKey] = useState(newKey); const [taskId, setTaskId] = useState('');
  const [accepted, setAccepted] = useState<TaskAccepted | null>(null); const [task, setTask] = useState<DataTask | null>(null); const [result, setResult] = useState<DataResult | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('正在确认会话。');
  const alive = useRef(false); const identity = useRef(0); const selection = useRef(0); const taskSelection = useRef(0);
  const active = useRef(new Set<AbortController>());
  function clearIdentity(clearApi = true) {
    identity.current++; selection.current++; taskSelection.current++;
    for (const controller of active.current) controller.abort(); active.current.clear();
    if (clearApi) api.clearSessionState();
    setUser(null); setPage(emptyPage()); setSelected(null); setDraft(empty()); setTags(''); setServerDocument(null);
    setNotes([]); setNote(null); setNoteDraft(''); setServerNote(null); setPracticeText('');
    setTaskId(''); setAccepted(null); setTask(null); setResult(null); setKey(newKey()); setBusy(false); setError('');
  }
  async function run<T>(label: string, operation: (signal: AbortSignal) => Promise<T>, publish: (value: T) => void, current: () => boolean = () => true) {
    const epoch = identity.current; const controller = new AbortController(); active.current.add(controller); setBusy(true); setError('');
    try {
      const value = await operation(controller.signal);
      if (alive.current && epoch === identity.current && current() && !controller.signal.aborted) { publish(value); setNotice(`${label}完成。`); }
    } catch (failure) {
      if (alive.current && epoch === identity.current && current()) {
        if (failure instanceof ApiFailure && failure.status === 401) clearIdentity();
        const conflict = failure instanceof ApiFailure && failure.status === 409 ? ' 请保留当前输入，读取服务器版本后手动比较；不会自动覆盖或重放。' : '';
        setError(`${label}：${describeFailure(failure)}${conflict}`);
      }
    } finally { active.current.delete(controller); if (alive.current && epoch === identity.current) setBusy(active.current.size > 0); }
  }
  function loadPage(cursor?: string) { void run('读取游标页', (signal) => api.business.listDocuments({ limit: 5, ...(cursor ? { cursor } : {}) }, { signal }), setPage); }
  function refreshSession() {
    clearIdentity(); setPassword('');
    void run('刷新会话', async (signal) => {
      await api.auth.csrf({ signal });
      let current: SafeUser;
      try { current = await api.auth.me({ signal }); } catch (failure) { if (failure instanceof ApiFailure && failure.status === 401) return null; throw failure; }
      return { user: current, page: await api.business.listDocuments({ limit: 5 }, { signal }) };
    }, (value) => { if (value) { setUser(value.user); setPage(value.page); } });
  }
  useEffect(() => {
    alive.current = true; refreshSession();
    return () => { alive.current = false; identity.current++; selection.current++; taskSelection.current++; for (const controller of active.current) controller.abort(); active.current.clear(); api.clearSessionState(); };
  }, [api]);
  function login(event: FormEvent) {
    event.preventDefault(); const credentials = { username, password }; setPassword(''); clearIdentity(false);
    void run('登录', (signal) => api.auth.login(credentials, { signal }), (value) => { setUser(value); loadPage(); });
  }
  function logout() { clearIdentity(false); setPassword(''); void run('退出', async (signal) => { await api.auth.logout({ signal }); await api.auth.csrf({ signal }); }, () => {}); }
  function selectDocument(id: string) {
    const epoch = ++selection.current; setSelected(null); setDraft(empty()); setTags(''); setServerDocument(null); setNotes([]); setNote(null); setNoteDraft(''); setServerNote(null); setPracticeText('');
    void run('读取版本详情', async (signal) => ({ document: await api.business.getDocument(id, { signal }), notes: await api.business.listNotes(id, { signal }) }), (value) => { setSelected(value.document); setDraft(value.document); setTags(value.document.tags.join(',')); setNotes(value.notes); }, () => selection.current === epoch);
  }
  function currentInput(): DocumentInput { return { title: draft.title, sourceUrl: draft.sourceUrl, tags: tags.split(',').map((item) => item.trim()).filter(Boolean), content: draft.content }; }
  function saveDocument(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    const current = selected; const epoch = selection.current;
    void run('版本条件保存资料', (signal) => api.business.updateDocument(current.id, { ...currentInput(), expectedVersion: current.version }, { signal }), (value) => { setSelected(value); setDraft(value); setTags(value.tags.join(',')); setServerDocument(null); loadPage(); }, () => selection.current === epoch);
  }
  function compareDocument() { if (!selected) return; const id = selected.id; const epoch = selection.current; void run('读取服务器版本（保留输入）', (signal) => api.business.getDocument(id, { signal }), setServerDocument, () => selection.current === epoch); }
  function saveNote(event: FormEvent) {
    event.preventDefault(); if (!note) return; const current = note; const epoch = selection.current;
    void run('版本条件保存笔记', (signal) => api.business.updateNote(current.id, { text: noteDraft, expectedVersion: current.version }, { signal }), (value) => { setNote(value); setNoteDraft(value.text); setServerNote(null); setNotes((old) => old.map((item) => item.id === value.id ? value : item)); }, () => selection.current === epoch);
  }
  function compareNote() { if (!note) return; const id = note.id; const epoch = selection.current; void run('读取服务器笔记（保留输入）', (signal) => api.business.getNote(id, { signal }), setServerNote, () => selection.current === epoch); }
  function onAccepted(value: TaskAccepted) { taskSelection.current++; setAccepted(value); setTaskId(value.taskId); setTask(null); setResult(null); loadPage(); }
  function submitImport(event: FormEvent) { event.preventDefault(); void run('受理导入', (signal) => api.business.importDocument(currentInput(), key, { signal }), onAccepted); }
  function submitTask() { if (!selected) return; void run('受理版本任务', (signal) => api.business.submitTask(selected.id, selected.version, key, { signal }), onAccepted); }
  function readTask() { const id = taskId.trim(); const epoch = ++taskSelection.current; setTask(null); setResult(null); void run('读取任务', (signal) => api.business.getTask(id, { signal }), setTask, () => taskSelection.current === epoch); }
  function readResult() { if (!task) return; const id = task.id; const epoch = taskSelection.current; void run('读取持久结果', (signal) => api.business.getResult(id, { signal }), setResult, () => taskSelection.current === epoch); }
  function retryTask() { if (!task || task.status !== 'failed') return; void run('显式重跑失败任务', (signal) => api.business.retryTask(task.id, task.run, key, { signal }), onAccepted); }
  function createPracticeNote(event: FormEvent) {
    event.preventDefault(); if (!selected) return; const id = selected.id; const epoch = selection.current;
    void run('旧 CRUD 创建练习笔记', (signal) => api.createPracticeNote(id, practiceText, { signal }), (value) => { setNotes((old) => [...old, value]); setPracticeText(''); }, () => selection.current === epoch);
  }
  return <>
    <a className="skip-link" href="#data-main">跳到数据参考</a>
    <header className="page-header"><p className="eyebrow">D1–D5 · 显式参考入口</p><h1>数据库、并发与任务参考</h1><p>fake-v1 只统计人工文本，不访问模型、网页或服务器文件。</p></header>
    <main id="data-main" tabIndex={-1}>
      <section className="notice"><h2>参考页面不选择后台答案</h2><p>页面模式标记：{import.meta.env.VITE_BACKEND_MODE ?? 'learner'}。需显式启动 data 参考后台与 reference 代理；默认仍是学员模式。原 HTTP/Mock 页面不改变。</p><p><a href="./data.html">学员 TODO</a> · <a href="./integration-reference.html">B 章节 HTTP 参考</a>。参考绿色不表示学员通关。</p></section>
      <section className="panel"><h2>会话</h2><p>当前用户：<strong>{user?.username ?? '未确认登录'}</strong></p>
        {!user && <form className="integration-form" onSubmit={login}><label>用户名<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required maxLength={64} /></label><label>密码<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={256} /></label><button disabled={busy}>登录</button></form>}
        <div className="actions"><button onClick={refreshSession} disabled={busy}>刷新会话与资料</button><button onClick={logout} disabled={!user}>退出</button><button onClick={() => { clearIdentity(); setPassword(''); setNotice('已停止等待；写结果未确认。取消等待不会撤销持久任务，请重新登录并核对原 taskId / 幂等键。'); }} disabled={!busy}>停止等待（不撤销任务）</button></div>
      </section>
      <p role="status">{notice} {busy ? '请求处理中。' : '无活动请求。'}</p>{error && <p role="alert">{error}</p>}
      {user && <>
        <section className="panel"><h2>本人游标资料</h2><p>按创建时间、ID 降序。不是跨请求快照；新插入可能需要返回首批查看。</p><div className="actions"><button onClick={() => loadPage()} disabled={busy}>读取首批</button><button onClick={() => loadPage(page.nextCursor ?? undefined)} disabled={busy || !page.nextCursor}>读取下一批</button></div><ul className="document-list">{page.items.map((item) => <li key={item.id}><button className="document-button" disabled={busy} onClick={() => selectDocument(item.id)}>{item.title}<span className="muted">v{item.version} · {item.id}</span></button></li>)}</ul>{!page.items.length && <p>暂无资料。</p>}</section>
        <section className="panel"><h2>资料版本与导入</h2><p>{selected ? `当前编辑基线 v${selected.version}；${selected.id}` : '未选择资料；下方输入可用于人工文本导入。'}</p>
          <button disabled={busy} onClick={() => { selection.current++; setSelected(null); setDraft(empty()); setTags(''); setServerDocument(null); setNotes([]); setNote(null); setNoteDraft(''); setServerNote(null); }}>切换到人工文本导入</button>
          <form className="integration-form" onSubmit={selected ? saveDocument : submitImport}><label>资料标题<input required maxLength={120} value={draft.title} onChange={(event) => setDraft((old) => ({ ...old, title: event.target.value }))} /></label><label>来源 URL<input type="url" required maxLength={2048} value={draft.sourceUrl} onChange={(event) => setDraft((old) => ({ ...old, sourceUrl: event.target.value }))} /></label><label>标签（英文逗号分隔）<input value={tags} onChange={(event) => setTags(event.target.value)} /></label><label>人工正文<textarea rows={5} maxLength={8000} value={draft.content} onChange={(event) => setDraft((old) => ({ ...old, content: event.target.value }))} /></label><button disabled={busy}>{selected ? '按当前版本保存资料' : '导入资料并提交任务'}</button></form>
          {selected && <><div className="actions"><button onClick={compareDocument} disabled={busy}>读取服务器版本（保留输入）</button><button onClick={submitTask} disabled={busy}>为当前版本提交任务</button></div>{serverDocument && <div className="notice"><p>服务器 v{serverDocument.version}；标题：{serverDocument.title}</p><p className="integration-text">{serverDocument.content}</p><button disabled={busy} onClick={() => { setSelected(serverDocument); setServerDocument(null); }}>采用服务器基线（保留草稿，先手动比较）</button></div>}</>}
          <label>幂等键（导入／提交／重跑共享输入框）<input aria-label="幂等键" maxLength={80} value={key} onChange={(event) => setKey(event.target.value)} /></label><button disabled={busy} onClick={() => setKey(newKey())}>生成新操作的幂等键</button><p className="muted">同一操作、同一载荷重复使用原键；不同操作或不同载荷用新键。不会自动换键重试。202 只表示 PG 已受理，不表示已入队。</p>
        </section>
        {selected && <section className="panel"><h2>笔记版本冲突</h2><ul>{notes.map((item) => <li key={item.id}><button disabled={busy} onClick={() => { setNote(item); setNoteDraft(item.text); setServerNote(null); }}>编辑笔记 v{item.version}</button><p className="integration-text">{item.text}</p></li>)}</ul>
          <form className="integration-form" onSubmit={createPracticeNote}><label>练习笔记内容<input required maxLength={2000} value={practiceText} onChange={(event) => setPracticeText(event.target.value)} /></label><button disabled={busy}>通过旧 CRUD 创建练习笔记</button></form><p className="muted">准备笔记调用 B 章节旧 POST，随后重新读取新 version DTO；本章不新增笔记创建协议。</p>
          {note && <><p>笔记编辑基线 v{note.version}</p><form className="integration-form" onSubmit={saveNote}><label>笔记草稿<textarea required maxLength={2000} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} /></label><button disabled={busy}>按当前版本保存笔记</button></form><button onClick={compareNote} disabled={busy}>读取服务器笔记（保留输入）</button>{serverNote && <div className="notice"><p>服务器笔记 v{serverNote.version}</p><p className="integration-text">{serverNote.text}</p><button disabled={busy} onClick={() => { setNote(serverNote); setServerNote(null); }}>采用笔记服务器基线（保留草稿）</button></div>}</>}
        </section>}
        <section className="panel"><h2>持久任务和版本结果</h2>{accepted && <p>已受理 taskId：<code>{accepted.taskId}</code>；输入 v{accepted.documentVersion}。请复制 ID，页面刷新后可重新粘贴查询。</p>}
          <label>任务 ID<input value={taskId} onChange={(event) => { taskSelection.current++; setTaskId(event.target.value); setTask(null); setResult(null); }} maxLength={80} /></label><button disabled={busy || !taskId.trim()} onClick={readTask}>读取任务状态</button>
          {task && <><p>业务状态：<strong>{task.status}</strong>；派发：{task.dispatchState}；代次 {task.dispatchGeneration}；业务尝试 {task.attempt}/{task.maxAttempts}；run {task.run}；输入版本 v{task.documentVersion}</p>{task.lastError && <p>脱敏原因：{task.lastError.code} · {task.lastError.message}</p>}<button disabled={busy || task.status !== 'succeeded'} onClick={readResult}>读取任务结果</button><button disabled={busy || task.status !== 'failed'} onClick={retryTask}>显式重跑 failed（需新幂等键）</button></>}
          {result && <div className="notice"><h3>固定输入版本 v{result.documentVersion} 的结果</h3>{selected?.id === result.documentId && selected.version !== result.documentVersion && <p role="status">这是旧版本结果；当前编辑基线 v{selected.version}，不能当作当前正文已经处理。</p>}<p>字符 {result.stats.characterCount} · 词 {result.stats.wordCount} · 行 {result.stats.lineCount} · 段落 {result.stats.paragraphCount}</p><p className="muted">输入摘要：{result.stats.inputSha256}；{result.processorVersion}；{result.completedAt}</p></div>}
          <p>不自动轮询或自动重投。failed 与 Redis 投递失败不同；pending 可能仍待派发。退出或切换身份清除本地任务和草稿。</p>
        </section>
      </>}
    </main>
  </>;
}
