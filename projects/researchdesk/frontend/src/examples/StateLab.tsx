import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Note, ResearchDocument } from '../types';
import { documents as fixtureDocuments } from '../mocks/fixtures';

interface StateLabProps {
  documents?: ResearchDocument[];
}

export function StateLab({ documents = fixtureDocuments }: StateLabProps) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [saveMessage, setSaveMessage] = useState('尚未保存笔记。');

  // 过滤结果和当前详情是派生值，不再保存成第二份 state。
  const needle = query.trim().toLocaleLowerCase();
  const visibleDocuments = documents.filter((document) =>
    document.title.toLocaleLowerCase().includes(needle)
    && (tag === 'all' || document.tags.includes(tag)));
  const tags = [...new Set(documents.flatMap((document) => document.tags))];
  const selected = documents.find((document) => document.id === selectedId);
  const savedNote = notes.find((note) => note.documentId === selectedId);
  const draft = selected ? drafts[selected.id] ?? savedNote?.text ?? '' : '';
  const bookmarked = selected ? bookmarks.includes(selected.id) : false;

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const next: Note = { id: `note-${selected.id}`, documentId: selected.id, text: draft };
    setNotes((previous) => previous.some((note) => note.id === next.id)
      ? previous.map((note) => note.id === next.id ? next : note)
      : [...previous, next]);
    setSaveMessage(`已保存「${selected.title}」的笔记。`);
  }

  return (
    <section aria-labelledby="state-lab-heading">
      <h2 id="state-lab-heading">状态实验：ID、派生值与不可变更新</h2>
      <p className="notice">仅使用内存状态；刷新会丢失笔记和收藏。筛选隐藏已选资料时，详情仍按稳定 ID 保持，不把列表下标当作身份。</p>
      <div className="panel controls-grid">
        <div>
          <label htmlFor="state-query">搜索资料标题</label>
          <input id="state-query" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div>
          <label htmlFor="state-tag">资料标签</label>
          <select id="state-tag" value={tag} onChange={(event) => setTag(event.target.value)}>
            <option value="all">全部标签</option>
            {tags.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </div>
      <div className="workspace">
        <section className="panel" aria-labelledby="state-list-heading">
          <h3 id="state-list-heading">资料列表</h3>
          <p>匹配 {visibleDocuments.length} 条；收藏 {bookmarks.length} 条。</p>
          {visibleDocuments.length === 0 && <p role="status">没有匹配资料。</p>}
          <ul className="document-list">
            {visibleDocuments.map((document) => (
              <li key={document.id}>
                <button type="button" className="document-button" aria-pressed={document.id === selectedId}
                  onClick={() => setSelectedId(document.id)}>
                  <span>打开 {document.title}</span>
                  <span className="muted">{document.tags.join(' · ')} · {document.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel" aria-labelledby="state-detail-heading">
          <h3 id="state-detail-heading">选中详情与笔记</h3>
          {selected ? (
            <>
              <h4>{selected.title}</h4>
              <p>稳定 ID：<code>{selected.id}</code></p>
              <p className="muted">示例来源（不请求）：<code>{selected.sourceUrl}</code></p>
              {!visibleDocuments.some((document) => document.id === selected.id)
                && <p className="notice">当前筛选隐藏了已选资料；详情仍保持这个 ID。</p>}
              <button type="button" aria-pressed={bookmarked} onClick={() => setBookmarks((previous) =>
                previous.includes(selected.id) ? previous.filter((id) => id !== selected.id) : [...previous, selected.id])}>
                {bookmarked ? '取消收藏当前资料' : '收藏当前资料'}
              </button>
              <form onSubmit={saveNote} className="note-form">
                <label htmlFor="state-note">笔记内容</label>
                <textarea id="state-note" rows={5} value={draft} onChange={(event) => {
                  const value = event.target.value;
                  setDrafts((previous) => ({ ...previous, [selected.id]: value }));
                }} />
                <button type="submit">保存笔记</button>
              </form>
              <p>已保存笔记：{savedNote?.text || '尚无内容'}</p>
            </>
          ) : <p>没有选中资料。</p>}
          <p role="status" aria-label="笔记保存状态">{saveMessage}</p>
        </section>
      </div>
    </section>
  );
}
