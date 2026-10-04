import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiFailure, createHttpApis, describeFailure } from '../../api/http/client';
import type { DocumentInput, DocumentPage, HttpApis, HttpDocument, HttpNote, SafeUser } from '../../api/http/contracts';

const emptyPage = (): DocumentPage => ({ items: [], total: 0, limit: 5, offset: 0 });
const emptyDraft = (): DocumentInput => ({ title: '', sourceUrl: 'https://example.invalid/learning', tags: [], content: '' });

/** 有限的真实 HTTP 教学链路，不导入原 learner 或机制实验。 */
export default function ReferenceIntegration({ api: providedApi }: { api?: HttpApis }) {
  const [defaultApi] = useState(() => createHttpApis());
  const api = providedApi ?? defaultApi;
  const [user, setUser] = useState<SafeUser | null>(null);
  const userRef = useRef<SafeUser | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [page, setPage] = useState(emptyPage);
  const [selected, setSelected] = useState<HttpDocument | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState<HttpNote[]>([]);
  const [noteText, setNoteText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('正在检查会话。');
  const [pending, setPending] = useState(0);
  const alive = useRef(false);
  const identity = useRef(0);
  const selection = useRef(0);
  const active = useRef(new Set<AbortController>());
  const detailController = useRef<AbortController | null>(null);

  function showUser(next: SafeUser | null) { userRef.current = next; setUser(next); }
  function clearIdentity(invalidateApi = true) {
    identity.current += 1; selection.current += 1;
    for (const controller of active.current) controller.abort();
    active.current.clear(); detailController.current = null;
    if (invalidateApi) api.clearSessionState();
    showUser(null); setPage(emptyPage()); setSelected(null); setDraft(emptyDraft()); setTagsText('');
    setNotes([]); setNoteText(''); setEditingNoteId(null); setPending(0); setError('');
  }
  async function run<T>(label: string, operation: (signal: AbortSignal) => Promise<T>, publish: (value: T) => void, current: () => boolean = () => true, controller = new AbortController()) {
    const generation = identity.current;
    active.current.add(controller); setPending(active.current.size); setError('');
    try {
      const result = await operation(controller.signal);
      if (alive.current && generation === identity.current && current() && !controller.signal.aborted) { publish(result); setNotice(`${label}完成。`); }
    } catch (failure) {
      if (alive.current && generation === identity.current && current()) {
        if (failure instanceof ApiFailure && failure.status === 401 && userRef.current) clearIdentity();
        setError(`${label}：${describeFailure(failure)}`);
      }
    } finally {
      active.current.delete(controller);
      if (alive.current && generation === identity.current) setPending(active.current.size);
    }
  }
  function refreshSession() {
    clearIdentity(); setNotice('正在重新读取服务器会话；这不是重放写操作。');
    void run('刷新会话', async (signal) => {
      await api.auth.csrf({ signal });
      let currentUser: SafeUser;
      try { currentUser = await api.auth.me({ signal }); }
      catch (failure) { if (failure instanceof ApiFailure && failure.status === 401) return null; throw failure; }
      const currentPage = await api.business.listDocuments({ limit: 5, offset: 0 }, { signal });
      return { currentUser, currentPage };
    }, (result) => { if (result) { showUser(result.currentUser); setPage(result.currentPage); } });
  }
  useEffect(() => {
    alive.current = true; refreshSession();
    return () => {
      alive.current = false; identity.current += 1; selection.current += 1;
      for (const controller of active.current) controller.abort();
      active.current.clear(); api.clearSessionState();
    };
  }, [api]);

  function loadPage(offset = page.offset) {
    void run('读取资料', (signal) => api.business.listDocuments({ limit: 5, offset }, { signal }), setPage);
  }
  function selectDocument(id: string) {
    detailController.current?.abort();
    const controller = new AbortController(); detailController.current = controller;
    const version = ++selection.current;
    setSelected(null); setNotes([]); setNoteText(''); setEditingNoteId(null); setDraft(emptyDraft()); setTagsText('');
    void run('读取详情和笔记', async (signal) => {
      const [document, documentNotes] = await Promise.all([api.business.getDocument(id, { signal }), api.business.listNotes(id, { signal })]);
      return { document, documentNotes };
    }, ({ document, documentNotes }) => { setSelected(document); setDraft(document); setTagsText(document.tags.join(',')); setNotes(documentNotes); }, () => selection.current === version, controller);
  }
  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = { username, password }; setPassword(''); clearIdentity(false);
    void run('登录', (signal) => api.auth.login(credentials, { signal }), (nextUser) => { showUser(nextUser); loadPage(0); });
  }
  function logout() {
    clearIdentity(false); setPassword('');
    void run('退出', async (signal) => { await api.auth.logout({ signal }); await api.auth.csrf({ signal }); }, () => {});
  }
  function saveDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // 不展开 HttpDocument；否则 ownerId/id/timestamps 会被带进请求。
    const input: DocumentInput = { title: draft.title, sourceUrl: draft.sourceUrl, tags: tagsText.split(',').map((tag) => tag.trim()).filter(Boolean), content: draft.content };
    const documentId = selected?.id;
    void run(documentId ? '修改资料' : '创建资料', (signal) => documentId ? api.business.updateDocument(documentId, input, { signal }) : api.business.createDocument(input, { signal }), (document) => {
      setSelected(document); setDraft(document); setTagsText(document.tags.join(',')); if (!documentId) setNotes([]); loadPage();
    });
  }
  function deleteDocument() {
    if (!selected) return;
    const id = selected.id;
    void run('删除资料', (signal) => api.business.deleteDocument(id, { signal }), () => {
      selection.current += 1; setSelected(null); setDraft(emptyDraft()); setTagsText(''); setNotes([]); setNoteText(''); setEditingNoteId(null); loadPage(0);
    });
  }
  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    const documentId = selected.id;
    const noteId = editingNoteId;
    void run(noteId ? '修改笔记' : '创建笔记', (signal) => noteId ? api.business.updateNote(noteId, noteText, { signal }) : api.business.createNote(documentId, noteText, { signal }), (note) => {
      setNotes((previous) => noteId ? previous.map((entry) => entry.id === note.id ? note : entry) : [...previous, note]); setNoteText(''); setEditingNoteId(null);
    });
  }
  function deleteNote(id: string) {
    void run('删除笔记', (signal) => api.business.deleteNote(id, { signal }), () => {
      setNotes((previous) => previous.filter((note) => note.id !== id));
      if (editingNoteId === id) { setEditingNoteId(null); setNoteText(''); }
    });
  }
  function cancelWaiting() { clearIdentity(); setPassword(''); setNotice('已停止等待；写操作结果未确认，请刷新会话和资料核对，不要重复提交。'); }
  const busy = pending > 0;
  return <>
    <a className="skip-link" href="#http-reference-main">跳到 HTTP 参考</a>
    <header className="page-header"><p className="eyebrow">W23–24 · 显式参考入口</p><h1>受限 HTTP 联调参考</h1><p>仅验证会话、个人资料和笔记 CRUD；没有真实 AI、摘要或完整产品答案。</p></header>
    <main id="http-reference-main" tabIndex={-1}>
      <section className="notice"><h2>启动模式不会由页面自动切换</h2><p>本页构建/开发模式标记：<strong>{import.meta.env.VITE_BACKEND_MODE ?? 'learner'}</strong>。实际代理由 Vite 启动配置决定；preview 与 build 应使用相同模式，不能仅凭本标记确认后台。参考后台需以 <code>VITE_BACKEND_MODE=reference npm run dev</code> 显式选择；backend APP_ORIGIN 必须匹配 5173，preview 时匹配 4173。账号见后端本地说明，不在页面内置密码。</p><p><a href="./integration.html">返回联调学员 TODO</a> · <a href="./reference.html">原 Mock 机制实验</a>。参考页面通过不表示学员已通关。</p></section>
      <section className="panel"><h2>会话</h2><p>当前用户：<strong>{user?.username ?? '未确认登录'}</strong></p>
        {!user && <form className="integration-form" onSubmit={login}><label>用户名<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required maxLength={80} /></label><label>密码<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={256} /></label><button type="submit" disabled={busy}>登录</button></form>}
        <div className="actions"><button type="button" className="secondary" onClick={refreshSession} disabled={busy}>刷新会话与资料</button><button type="button" onClick={logout} disabled={!user}>退出</button><button type="button" className="secondary" onClick={cancelWaiting} disabled={!busy}>停止等待（不撤销写入）</button></div>
      </section>
      <p className="integration-status" role="status">{notice} 活动请求：{pending}</p>{error && <p role="alert">{error}</p>}
      {user && <div className="workspace">
        <section className="panel"><h2>本人资料</h2><p>共 {page.total} 条，当前 offset {page.offset}。空列表是正常状态。</p><div className="actions"><button type="button" onClick={() => loadPage()} disabled={busy}>刷新资料</button><button type="button" className="secondary" disabled={busy || page.offset === 0} onClick={() => loadPage(Math.max(0, page.offset - page.limit))}>上一页</button><button type="button" className="secondary" disabled={busy || page.offset + page.limit >= page.total} onClick={() => loadPage(page.offset + page.limit)}>下一页</button></div>
          {page.items.length === 0 ? <p>暂无资料，请创建自己的练习资料。</p> : <ul className="document-list">{page.items.map((document) => <li key={document.id}><button type="button" className="document-button" disabled={busy} onClick={() => selectDocument(document.id)}>{document.title}<span className="muted">{document.id}</span></button></li>)}</ul>}
        </section>
        <section className="panel"><h2>{selected ? '资料详情与修改' : '新建资料'}</h2><button type="button" className="secondary" disabled={busy} onClick={() => { selection.current += 1; setSelected(null); setDraft(emptyDraft()); setTagsText(''); setNotes([]); setNoteText(''); setEditingNoteId(null); }}>切换到新建资料</button>
          {selected && <p>稳定 ID：{selected.id}；最后更新：{selected.updatedAt}</p>}
          <form className="integration-form" onSubmit={saveDocument}><label>资料标题<input value={draft.title} onChange={(event) => setDraft((previous) => ({ ...previous, title: event.target.value }))} required maxLength={120} /></label><label>来源 URL<input type="url" value={draft.sourceUrl} onChange={(event) => setDraft((previous) => ({ ...previous, sourceUrl: event.target.value }))} required /></label><label>标签（英文逗号分隔）<input value={tagsText} onChange={(event) => setTagsText(event.target.value)} /></label><label>资料正文<textarea value={draft.content} onChange={(event) => setDraft((previous) => ({ ...previous, content: event.target.value }))} rows={5} /></label><button type="submit" disabled={busy}>{selected ? '保存资料修改' : '创建资料'}</button></form>
          <button type="button" className="secondary" onClick={deleteDocument} disabled={busy || !selected}>删除当前资料</button><p className="muted">含笔记资料删除返回 409；先逐条删除笔记。不隐藏该服务端约束。</p>
          {selected && <><h3>当前资料笔记</h3><ul className="integration-notes">{notes.map((note) => <li key={note.id}><p className="integration-text">{note.text}</p><div className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => { setEditingNoteId(note.id); setNoteText(note.text); }}>编辑笔记</button><button type="button" className="secondary" disabled={busy} onClick={() => deleteNote(note.id)}>删除笔记</button></div></li>)}</ul>{notes.length === 0 && <p>暂无笔记。</p>}<form className="integration-form" onSubmit={saveNote}><label>{editingNoteId ? '修改笔记内容' : '新笔记内容'}<textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} required maxLength={2000} rows={3} /></label><button type="submit" disabled={busy}>{editingNoteId ? '保存笔记修改' : '创建笔记'}</button></form></>}
        </section>
      </div>}
      <section className="panel"><h2>重启与失败检查</h2><p>创建自己的资料/笔记后，刷新页面并重启本项目 API，确认仍存在；在 Network 中核对 /api、状态码与 requestId。先退出 A 再登录 B，确认不显示 A 数据；Cookie 不按端口隔离，两用户测试可用不同浏览器配置。</p><p>停止自己启动的 API 后点击刷新，观察网络/503 失败；恢复 API 后重新刷新会话。不要结束他人进程。HTTP 自动测试不证明实际 Cookie 属性、数据库重启持久化或浏览器验收。</p></section>
    </main>
  </>;
}
