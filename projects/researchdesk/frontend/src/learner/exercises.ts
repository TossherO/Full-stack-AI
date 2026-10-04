import type { Note, ResearchDocument } from '../types';

export interface DocumentFilters {
  query?: string;
  tag?: string;
}

/** TODO W7–9：标题包含去空白、忽略大小写的 query，并满足 tag（空字符串或 all 表示全部）。不要修改源数组。 */
export function filterDocuments(
  _documents: ResearchDocument[],
  _filters: DocumentFilters = {},
): ResearchDocument[] {
  throw new Error('TODO：实现 filterDocuments，再将它连接到学员 UI。');
}

/** TODO：按 note.id 不可变更新；不存在时追加。不要丢失其他文档的笔记。 */
export function updateNote(_notes: Note[], _note: Note): Note[] {
  throw new Error('TODO：实现 updateNote，并验证旧数组及旧对象没有被修改。');
}

/** TODO：已存在时移除，否则追加；返回新数组，不重复添加 ID。 */
export function toggleBookmark(_ids: string[], _id: string): string[] {
  throw new Error('TODO：实现 toggleBookmark，并连接收藏按钮。');
}
