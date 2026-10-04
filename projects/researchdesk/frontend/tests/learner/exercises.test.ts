import { describe, expect, it } from 'vitest';
import { filterDocuments, toggleBookmark, updateNote } from '../../src/learner/exercises';
import type { Note, ResearchDocument } from '../../src/types';

const documents: ResearchDocument[] = [
  { id: 'a', title: 'React 状态设计', sourceUrl: 'https://example.invalid/a', tags: ['前端'] },
  { id: 'b', title: '模拟 AI 摘要', sourceUrl: 'https://example.invalid/b', tags: ['AI'] },
];

describe('学员核心函数：初始 TODO 应失败，不能改为 skip', () => {
  it('查询 trim 与大小写归一化，同时按标签筛选', () => {
    const original = structuredClone(documents);
    expect(filterDocuments(documents)).toEqual(documents);
    expect(filterDocuments(documents, { query: '', tag: 'all' })).toEqual(documents);
    expect(filterDocuments(documents, { query: '', tag: '' })).toEqual(documents);
    expect(filterDocuments(documents, { query: ' REACT ', tag: '前端' })).toEqual([documents[0]]);
    expect(filterDocuments(documents, { query: '', tag: 'AI' })).toEqual([documents[1]]);
    expect(documents).toEqual(original);
  });
  it('无匹配与空输入得到空列表', () => {
    expect(filterDocuments(documents, { query: '不存在', tag: '' })).toEqual([]);
    expect(filterDocuments([], { query: '', tag: '' })).toEqual([]);
  });
  it('笔记按 id 新增或替换，不改输入数组/对象', () => {
    const old: Note = { id: 'n1', documentId: 'a', text: '旧笔记' };
    const notes = [old];
    const next: Note = { ...old, text: '新笔记' };
    expect(updateNote(notes, next)).toEqual([next]);
    expect(updateNote([], next)).toEqual([next]);
    expect(notes).toEqual([old]);
    expect(old.text).toBe('旧笔记');
  });
  it('收藏添加、取消且不改原数组', () => {
    const ids = ['a'];
    expect(toggleBookmark(ids, 'b')).toEqual(['a', 'b']);
    expect(toggleBookmark(ids, 'a')).toEqual([]);
    expect(ids).toEqual(['a']);
  });
});
