import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { sampleQuestions, closed, slice } from '../../../packages/contracts/index.ts';
import type { Doc, Mode, Note, Passage, Session, Strategy, Task } from '../../../packages/contracts/index.ts';
import { request } from './client.ts';
import { I } from './icons.tsx';
import { Course } from './course.tsx';
import './style.css';

const nav = {
  desk: '研究工作台',
  library: '资料库',
  note: '研究笔记',
  course: '学习路径',
};
type Page = keyof typeof nav;
const strategies = { lexical: '词法检索', full: '全文输入', vector: '向量检索', hybrid: '混合检索' };
const status = {
  queued: '正在排队',
  running: '正在检索与核对资料',
  cancel_requested: '正在等待执行侧停止',
  cancelled: '研究已取消',
  done: '研究完成',
  failed: '研究失败',
};
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : '操作失败');
const day = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
function Modal({ title, children, close }: { title: string; children: React.ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="row between">
        <h2>{title}</h2>
        <button aria-label="关闭" className="icon" onClick={close}>
          <I n="x" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Evidence({
  passages,
  active,
  choose,
  docs,
  csrf,
}: {
  csrf: string;
  passages: Passage[];
  active: string;
  choose: (key: string) => void;
  docs: Doc[];
}) {
  const p = passages.find((p) => p.key === active) ?? passages[0];
  const [snapshot, setSnapshot] = useState<Doc>();
  const [error, setError] = useState('');
  useEffect(() => {
    let valid = true;
    setError('');
    setSnapshot(undefined);
    if (p)
      void request<Doc>('docs/' + p.doc + '/' + p.version, csrf)
        .then((d) => {
          if (valid) setSnapshot(d);
        })
        .catch((e) => {
          if (valid) setError(errorMessage(e));
        });
    return () => {
      valid = false;
    };
  }, [p?.key, csrf]);
  if (!p) return null;
  const d = snapshot?.id === p.doc && snapshot.version === p.version ? snapshot : null;
  const ok = d && slice(d.text, p.start, p.end) === p.quote;
  const stale = docs.find((item) => item.id === p.doc)?.version !== p.version;
  return (
    <aside id="evidence" className="panel evidence">
      <div className="row between">
        <h2>
          <I n="book" />
          原文核对
        </h2>
        <span className="dim count">
          {passages.indexOf(p) + 1} / {passages.length}
        </span>
      </div>
      <div className="tabs">
        {passages.map((item, i) => (
          <button
            key={item.key}
            aria-label={'查看来源 ' + (i + 1)}
            onClick={() => choose(item.key)}
            aria-pressed={item === p}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="paper">
        <div className="row meta">
          <I n="file" size={15} />
          {d?.tag ?? '原文'} <span>·</span> v{p.version}
        </div>
        <h3>{p.title}</h3>
        {stale && <p className="warning">引用来自历史版本，资料已有更新。</p>}
        {ok ? (
          <article>
            {slice(d.text, 0, p.start)}
            <mark>{p.quote}</mark>
            {slice(d.text, p.end, Array.from(d.text).length)}
          </article>
        ) : (
          <p>{error || (d ? '原文与摘录不符' : '读取原文…')}</p>
        )}
      </div>
      {ok && (
        <div className="meta row">
          <I n="check" size={16} />
          引文与原文一致{' '}
          <span className="offset">
            [{p.start}, {p.end})
          </span>
        </div>
      )}
    </aside>
  );
}
function Workspace({ session, switchTo }: { session: Session; switchTo: (s: Session) => void }) {
  const [page, setPage] = useState<Page>('desk');
  const [modal, setModal] = useState<
    'sources' | 'doc' | 'approve' | 'settings' | 'profile' | 'feedback' | null
  >(null);
  const [docs, setDocs] = useState<Doc[]>([]),
    [history, setHistory] = useState<Task[]>([]),
    [notes, setNotes] = useState<Note[]>([]);
  const [task, setTask] = useState<Task>(),
    [active, setActive] = useState('');
  const [chosen, setChosen] = useState<string[]>([]),
    [q, setQ] = useState(sampleQuestions[0]);
  const [mode, setMode] = useState<Mode>('extract'),
    [strategy, setStrategy] = useState<Strategy>('lexical');
  const [editing, setEditing] = useState<Doc>(),
    [title, setTitle] = useState(''),
    [body, setBody] = useState('');
  const [error, setError] = useState(''),
    [info, setInfo] = useState(''),
    [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false),
    [ready, setReady] = useState(false),
    [retry, setRetry] = useState(0);
  const pendingKey = useRef<{ payload: string; key: string } | undefined>(undefined);
  const current = useRef(0);
  const storage = 'rd.recent.' + session.user;
  const selected = chosen.map((id) => docs.find((d) => d.id === id)).filter((d): d is Doc => !!d);
  const note = notes.find((n) => n.id === task?.id);
  const result = task?.result;
  const refs = result
    ? [...new Set(result.claims.flatMap((c) => c.refs))].map(
        (key) => result.passages.find((p) => p.key === key)!,
      )
    : [];
  const pending = task && !closed(task.status);
  const navigate = (next: Page) => {
    setPage(next);
    setMobile(false);
    setError('');
    setInfo('');
    window.scrollTo(0, 0);
  };
  function show(job: Task) {
    current.current++;
    navigate('desk');
    setTask(job);
    setQ(job.input.question);
    const modelMissing =
      (job.input.mode === 'openai' && !session.openai) ||
      (job.input.mode === 'ollama' && !session.generation);
    const vectorsMissing = ['vector', 'hybrid'].includes(job.input.strategy) && !session.embedding;
    setMode(modelMissing ? 'extract' : job.input.mode);
    setStrategy(vectorsMissing ? 'lexical' : job.input.strategy);
    if (modelMissing || vectorsMissing)
      setInfo('原研究使用的模型未启用。已为下次提问选用可用设置，历史结果保持原样。');
    setChosen(job.input.sources.map((d) => d.id));
    setActive('');
    try {
      sessionStorage.setItem(storage, job.id);
    } catch {}
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const post = <T,>(path: string, body: unknown, key?: string) => request<T>(path, session.csrf, body, key);
  const get = <T,>(path: string) => request<T>(path, session.csrf);
  const list = () => Promise.all([get<Doc[]>('docs'), get<Task[]>('jobs'), get<Note[]>('notes')]);
  useEffect(() => {
    let live = true;
    void list()
      .then(async ([ds, jobs, ns]) => {
        let id: string | null = null;
        try {
          id = sessionStorage.getItem(storage);
        } catch {}
        const found =
          jobs.find((j) => j.id === id) ??
          (id ? await get<Task>('jobs/' + id).catch(() => null) : null) ??
          jobs[0];
        if (!live) return;
        setDocs(ds);
        setHistory(jobs);
        setNotes(ns);
        if (found) show(found);
        else setChosen(ds.slice(0, 3).map((d) => d.id));
        setReady(true);
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!pending || !task) return;
    const generation = current.current;
    let disposed = false;
    const path = 'jobs/' + task.id;
    const stream = new EventSource('/api/' + path + '/events');
    const refresh = async () => {
      try {
        const job = await get<Task>(path);
        if (disposed || generation !== current.current) return;
        setTask((previous) =>
          previous && previous.id === job.id && previous.revision < job.revision ? job : previous,
        );
        if (closed(job.status)) {
          stream.close();
          setHistory((h) => [job, ...h.filter((i) => i.id !== job.id)].slice(0, 10));
        }
      } catch (e) {
        if (!disposed) setError(errorMessage(e));
      }
    };
    stream.onmessage = () => void refresh();
    stream.onerror = () => {
      stream.close();
      void refresh();
    };
    const timer = setInterval(refresh, 1500);
    return () => {
      disposed = true;
      stream.close();
      clearInterval(timer);
    };
  }, [task?.id, pending]);
  function ask() {
    if (
      mode === 'openai' &&
      (!session.openai ||
        !window.confirm(
          '本次将通过代理发送问题与选中资料的标题、编号和' +
            (strategy === 'full' ? '全部片段' : '至多五个片段') +
            '给 OpenAI ' +
            session.openai +
            '。输出上限 1200 tokens，可能产生费用。\n' +
            selected.map((d) => d.title + ' v' + d.version).join('\n') +
            '\n确认发送这一次？',
        ))
    )
      return;
    const input = {
      question: q.trim(),
      confirmedCloud: mode === 'openai' ? true : undefined,
      sources: selected.map(({ id, version }) => ({ id, version })),
      mode,
      strategy,
    };
    void run(async () => {
      const payload = JSON.stringify(input);
      if (pendingKey.current?.payload !== payload) pendingKey.current = { payload, key: crypto.randomUUID() };
      const job = await post<Task>('jobs', input, pendingKey.current.key);
      pendingKey.current = undefined;
      setHistory((h) => [job, ...h.filter((x) => x.id !== job.id)].slice(0, 10));
      show(job);
    });
  }
  function edit(d?: Doc) {
    setEditing(d);
    setBody(d?.text ?? '');
    setTitle(d?.title ?? '');
    setModal('doc');
    setError('');
  }
  function saveDoc() {
    void run(async () => {
      const saved = await post<Doc>('docs', {
        title,
        text: body,
        id: editing?.id,
        version: editing?.version,
      });
      const [ds, , ns] = await list();
      setDocs(ds);
      setNotes(ns);
      setChosen((old) => (old.includes(saved.id) || old.length === 5 ? old : [...old, saved.id]));
      setModal(null);
      setInfo('资料已保存 · v' + saved.version);
    });
  }
  function approve() {
    void run(async () => {
      await post('jobs/' + task!.id + '/approve', {
        text: body,
        version: note?.version ?? 0,
        confirmed: true,
      });
      setNotes(await get<Note[]>('notes'));
      setModal(null);
      setInfo('已保存到研究笔记');
    });
  }
  const alert = error && (
    <div className="warning" role="alert">
      {error}
    </div>
  );
  if (!ready)
    return (
      <main className="loader">
        {alert || '正在打开工作台…'}
        {error && <button onClick={() => setRetry((v) => v + 1)}>重试</button>}
      </main>
    );
  return (
    <div className={'layout' + (mobile ? ' open' : '')}>
      {mobile && <button className="shade" aria-label="关闭菜单" onClick={() => setMobile(false)} />}
      <aside className="rail">
        <div className="brand">
          <span className="logo">
            <I n="layers" size={24} />
          </span>
          ResearchDesk
        </div>
        <nav>
          {(Object.keys(nav) as Page[]).map((n) => (
            <button key={n} aria-current={page === n ? 'page' : undefined} onClick={() => navigate(n)}>
              <I n={n} />
              {nav[n]}
              {n === 'note' && notes.length > 0 && <small>{notes.length}</small>}
            </button>
          ))}
        </nav>
        <div className="sectionName">最近研究</div>
        <div className="history">
          {history.slice(0, 6).map((job) => (
            <button key={job.id} title={job.input.question} onClick={() => show(job)}>
              <I n="message" size={15} />
              <span>{job.input.question}</span>
            </button>
          ))}
        </div>
        <div className="grow" />
        <button className="study" onClick={() => navigate('course')}>
          <div className="row between">
            <strong>全栈学习计划</strong>
            <I n="arrow" size={16} />
          </div>
          <span>核心课程 · 32 周</span>
        </button>
        <button className="profile" onClick={() => setModal('profile')}>
          <span className="avatar">{session.user[0].toUpperCase()}</span>
          <span>
            <b>{session.user === 'alice' ? 'Alice' : 'Bob'}</b>
            <small>本地练习账号</small>
          </span>
          <I n="down" size={15} />
        </button>
      </aside>
      <section className="main">
        <header>
          <div className="row">
            <button className="menu icon" aria-label="菜单" onClick={() => setMobile(true)}>
              <I n="menu" />
            </button>
            <I n={page} size={17} />
            {nav[page]}
          </div>
          <button className="mode" onClick={() => setModal('settings')}>
            <span className="dot" />
            {mode === 'openai' ? 'OpenAI' : mode === 'ollama' ? '本地模型' : '离线摘录'}{' '}
            <I n="down" size={14} />
          </button>
        </header>
        <main>
          {!modal && alert}
          {info && (
            <div className="toast" role="status">
              {info}
              <button aria-label="收起" onClick={() => setInfo('')}>
                <I n="x" size={15} />
              </button>
            </div>
          )}
          {page === 'desk' && (
            <>
              <div className="row between heading">
                <h1>资料问答</h1>
                <button className="outline" onClick={() => edit()}>
                  <I n="plus" size={16} />
                  添加资料
                </button>
              </div>
              <div className="composer panel">
                <textarea
                  aria-label="研究问题"
                  rows={2}
                  value={q}
                  maxLength={500}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="输入一个希望从资料中核对的问题…"
                  onKeyDown={(e) => {
                    if (
                      (e.ctrlKey || e.metaKey) &&
                      e.key === 'Enter' &&
                      !busy &&
                      !pending &&
                      selected.length &&
                      q.trim()
                    )
                      ask();
                  }}
                />
                <div className="row between actions">
                  <div className="row">
                    <button className="soft" onClick={() => setModal('sources')}>
                      <I n="layers" size={16} />
                      {selected.length} 份资料
                      <I n="down" size={14} />
                    </button>
                    <button className="quiet" onClick={() => setModal('settings')}>
                      <I n="filter" size={16} />
                      {strategies[strategy]}
                    </button>
                  </div>
                  {pending ? (
                    <button
                      className="outline"
                      disabled={busy || task.status === 'cancel_requested'}
                      onClick={() =>
                        run(async () => {
                          const update = await post<Task>('jobs/' + task.id + '/cancel', {});
                          setTask((prev) =>
                            prev?.id === update.id && prev.revision < update.revision ? update : prev,
                          );
                          setHistory((h) => h.map((i) => (i.id === update.id ? update : i)));
                        })
                      }
                    >
                      取消研究
                    </button>
                  ) : (
                    <button
                      className="primary"
                      disabled={!q.trim() || !selected.length || busy}
                      onClick={ask}
                    >
                      开始研究
                      <I n="arrow" size={16} />
                    </button>
                  )}
                </div>
              </div>
              <div className="suggest">
                <span>试一试</span>
                {sampleQuestions.slice(1).map((x) => (
                  <button key={x} onClick={() => setQ(x)}>
                    {x}
                  </button>
                ))}
              </div>
              {pending && (
                <div role="status" className="panel loading">
                  <span className="spinner" />
                  {status[task.status]}…
                </div>
              )}
              {task && ['failed', 'cancelled'].includes(task.status) && (
                <div className="panel loading">
                  {task.error || status[task.status]}
                  {task.usage === 'unknown' ? ' · 模型调用结果未知' : ''}
                </div>
              )}
              {task && result && (
                <div className={'split' + (!refs.length ? ' solo' : '')}>
                  <section className="panel answer">
                    <div className="row between">
                      <h2>
                        <I n="spark" size={20} />
                        研究结果
                      </h2>
                      <span className="label">
                        {result.model === 'extract-v1' ? '规则摘录' : result.model}
                      </span>
                    </div>
                    <p className="asked">{task.input.question}</p>
                    {result.claims.map((claim, i) => (
                      <div className="claim" key={i}>
                        <div>
                          {claim.text}
                          {claim.refs.map((key) => (
                            <button
                              key={key}
                              className={'cite' + (key === (active || refs[0]?.key) ? ' current' : '')}
                              aria-label={'核对引用 ' + (refs.findIndex((p) => p.key === key) + 1)}
                              onClick={() => {
                                setActive(key);
                                if (window.innerWidth < 970)
                                  document.getElementById('evidence')?.scrollIntoView({ behavior: 'smooth' });
                              }}
                            >
                              {refs.findIndex((p) => p.key === key) + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    {result.missing && <p className="warning">{result.missing}</p>}
                    {refs.length > 0 && (
                      <div className="sources">
                        <div className="sectionName">引用来源 · {refs.length}</div>
                        {refs.map((p, i) => (
                          <button
                            key={p.key}
                            aria-pressed={p.key === (active || refs[0].key)}
                            onClick={() => {
                              setActive(p.key);
                              if (window.innerWidth < 970)
                                document.getElementById('evidence')?.scrollIntoView();
                            }}
                          >
                            <span>{i + 1}</span>
                            <span>{p.title}</span>
                            <I n="right" size={14} />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="row between foot">
                      <button className="quiet" onClick={() => setModal('feedback')}>
                        <I n="flag" size={15} />
                        反馈
                      </button>
                      <button
                        className="outline"
                        disabled={!refs.length}
                        onClick={() => {
                          setBody(note?.text ?? result.claims.map((c) => c.text).join('\n\n'));
                          setModal('approve');
                        }}
                      >
                        <I n="save" size={16} />
                        {note ? '编辑笔记' : '保存为笔记'}
                      </button>
                    </div>
                    <details>
                      <summary>检索记录 · {result.passages.length} 个候选片段</summary>
                      <p>
                        {strategies[task.input.strategy]} · {result.ms} ms ·{' '}
                        {result.tokens === null ? '无生成用量数据' : result.tokens + ' tokens'} ·{' '}
                        {result.embedding ?? '无向量请求'}
                      </p>
                      {result.passages.map((p) => (
                        <p key={p.key}>
                          {p.title} · {p.score.toFixed(3)}
                          <br />
                          {p.quote}
                        </p>
                      ))}
                    </details>
                  </section>
                  <Evidence
                    csrf={session.csrf}
                    passages={refs}
                    active={active}
                    choose={setActive}
                    docs={docs}
                  />
                </div>
              )}
            </>
          )}
          {page === 'library' && (
            <>
              <div className="row between heading">
                <h1>资料库</h1>
                <button className="primary" onClick={() => edit()}>
                  <I n="plus" />
                  添加资料
                </button>
              </div>
              <p className="subtitle">保存原文和历史版本。选择最多五份资料，返回工作台提问。</p>
              <div className="cards">
                {docs.map((d) => (
                  <div className="panel item" key={d.id}>
                    <div className="row between">
                      <span className="label">
                        {d.tag} · v{d.version}
                      </span>
                      <button aria-label={'编辑 ' + d.title} className="icon" onClick={() => edit(d)}>
                        <I n="edit" />
                      </button>
                    </div>
                    <h3>{d.title}</h3>
                    <p>{Array.from(d.text).slice(0, 90).join('')}…</p>
                    <button
                      className="quiet"
                      aria-pressed={chosen.includes(d.id)}
                      disabled={chosen.length === 5 && !chosen.includes(d.id)}
                      onClick={() =>
                        setChosen(
                          chosen.includes(d.id) ? chosen.filter((x) => x !== d.id) : [...chosen, d.id],
                        )
                      }
                    >
                      <I n={chosen.includes(d.id) ? 'check' : 'plus'} />
                      {chosen.includes(d.id) ? '已选中' : '选作资料'}
                    </button>
                  </div>
                ))}
              </div>
              <button className="primary return" onClick={() => navigate('desk')}>
                返回问答 · {chosen.length} 份资料
                <I n="arrow" />
              </button>
            </>
          )}
          {page === 'note' && (
            <>
              <h1>研究笔记</h1>
              <p className="subtitle">这里保留你确认过的内容，以及每次研究引用的历史版本。</p>
              {!notes.length && (
                <div className="panel loading">暂无笔记。先在工作台核对回答，再保存为笔记。</div>
              )}
              {notes.map((n) => (
                <div className="panel item entry" key={n.id}>
                  <div className="row between">
                    <span className="meta">
                      {day(n.created)} · v{n.version}
                    </span>
                    {n.outdated && <span className="warning">原始资料已更新</span>}
                  </div>
                  <h3>{n.question}</h3>
                  <article>{n.text}</article>
                  <button
                    className="quiet"
                    onClick={() => run(async () => show(await get<Task>('jobs/' + n.id)))}
                  >
                    查看研究与原文 <I n="arrow" />
                  </button>
                </div>
              ))}
            </>
          )}
          {page === 'course' && <Course user={session.user} />}
        </main>
      </section>
      {modal && (
        <Modal
          title={
            {
              sources: '选择研究资料',
              doc: editing ? '修订资料' : '添加资料',
              approve: '核对并保存笔记',
              settings: '研究设置',
              profile: '切换本地练习账号',
              feedback: '这次研究哪里需要改进？',
            }[modal]
          }
          close={() => {
            setModal(null);
            setError('');
          }}
        >
          {alert}
          {modal === 'sources' && (
            <>
              <p className="subtitle">当前已选 {chosen.length} / 5 份。新研究使用最新版本。</p>
              {docs.map((d) => (
                <label className="choice" key={d.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(d.id)}
                    disabled={chosen.length === 5 && !chosen.includes(d.id)}
                    onChange={(e) =>
                      setChosen(e.target.checked ? [...chosen, d.id] : chosen.filter((k) => k !== d.id))
                    }
                  />
                  {d.title}
                  <small>v{d.version}</small>
                </label>
              ))}
              <button className="primary wide" onClick={() => setModal(null)}>
                完成
              </button>
            </>
          )}
          {modal === 'settings' && (
            <>
              <label>
                生成方式
                <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                  <option value="extract">离线规则摘录</option>
                  <option disabled={!session.openai} value="openai">
                    {session.openai ? 'OpenAI · ' + session.openai : 'OpenAI（需 npm run dev:openai）'}
                  </option>
                  <option disabled={!session.generation} value="ollama">
                    {session.generation ?? '本地 Ollama（未配置）'}
                  </option>
                </select>
              </label>
              <label>
                资料检索
                <select value={strategy} onChange={(e) => setStrategy(e.target.value as Strategy)}>
                  {(Object.keys(strategies) as Strategy[]).map((k) => (
                    <option
                      key={k}
                      value={k}
                      disabled={!session.embedding && ['hybrid', 'vector'].includes(k)}
                    >
                      {strategies[k]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="subtitle">
                OpenAI 模式在每次提交前确认，问题和证据会发送给云端并产生费用。规则摘录用于练习定位证据。配置
                RD_MODEL 或 RD_EMBED 后，可选择本机 Ollama。仅使用允许交给该模型的材料。当前存储为{' '}
                {session.db}。
              </p>
              <button className="primary wide" onClick={() => setModal(null)}>
                完成
              </button>
            </>
          )}
          {modal === 'profile' && (
            <>
              <p className="subtitle">两个账号仅演示数据隔离，本机使用者均可切换。</p>
              {(['alice', 'bob'] as const).map((user) => (
                <button
                  className="outline wide"
                  disabled={busy || user === session.user}
                  key={user}
                  onClick={() => run(async () => switchTo(await post<Session>('session', { user })))}
                >
                  {user === 'alice' ? 'Alice' : 'Bob'}
                  {user === session.user ? ' · 当前账号' : ''}
                </button>
              ))}
            </>
          )}
          {modal === 'doc' && (
            <>
              <label>
                资料标题
                <input maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label>
                原文（纯文本或 Markdown）
                <textarea value={body} rows={10} maxLength={8000} onChange={(e) => setBody(e.target.value)} />
              </label>
              <button
                className="primary wide"
                onClick={saveDoc}
                disabled={busy || !title.trim() || !body.trim()}
              >
                保存资料
              </button>
            </>
          )}
          {modal === 'approve' && (
            <>
              <p className="subtitle">{task?.input.question}</p>
              <label>
                可编辑的笔记草稿
                <textarea rows={9} value={body} maxLength={8000} onChange={(e) => setBody(e.target.value)} />
              </label>
              <p className="meta">
                确认后写入 {session.user} 的笔记。保留原回答和 {refs.length} 条引用。
              </p>
              <button className="primary wide" onClick={approve} disabled={busy || !body.trim()}>
                确认保存
              </button>
            </>
          )}
          {modal === 'feedback' &&
            Object.entries({
              unsupported: '引用无法支持结论',
              incorrect: '内容有误',
              missing: '遗漏关键信息',
            }).map(([reason, label]) => (
              <button
                className="outline wide"
                key={reason}
                onClick={() =>
                  run(async () => {
                    await post('jobs/' + task!.id + '/feedback', { reason });
                    setModal(null);
                    setInfo('反馈已保存在本地');
                  })
                }
              >
                {label}
              </button>
            ))}
        </Modal>
      )}
    </div>
  );
}
function App() {
  const [session, setSession] = useState<Session>(),
    [error, setError] = useState('');
  const sessionChannel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('rd.session');
    sessionChannel.current = channel;
    channel.onmessage = () => {
      setSession(undefined);
      setError('另一个标签页切换了练习账号，请刷新后继续。');
    };
    return () => channel.close();
  }, []);
  useEffect(() => {
    void request<Session>('session')
      .then(setSession)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return session ? (
    <Workspace
      key={session.csrf}
      session={session}
      switchTo={(next) => {
        sessionChannel.current?.postMessage('changed');
        setSession(next);
      }}
    />
  ) : (
    <div className="loader">
      {error || '正在连接本地工作台…'}
      {error && (
        <button className="outline" onClick={() => location.reload()}>
          刷新
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
