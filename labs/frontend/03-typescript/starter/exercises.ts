import type { DocumentDetail, Note, ResearchDocument } from '../../../../projects/researchdesk/frontend/src/types.ts';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** TODO：先收窄 unknown；空白标题有确定的回退值。 */
export function normalizeTitle(value: unknown): string {
  throw new Error('TODO：实现 normalizeTitle');
}

/** TODO：根据 ok 判别两个分支，不能直接读所有分支的 value。 */
export function describeResult(result: Result<ResearchDocument>): string {
  throw new Error('TODO：实现 describeResult');
}

/** TODO：保留元素类型，同时诚实描述空数组。 */
export function firstOrUndefined<T>(items: readonly T[]): T | undefined {
  throw new Error('TODO：实现 firstOrUndefined');
}

/** TODO：约束只要求 id，但返回值仍保留调用方的全部元素类型。 */
export function findById<T extends { id: string }>(items: readonly T[], id: string): T | undefined {
  throw new Error('TODO：实现 findById');
}

/** TODO：运行时验证 content，创建新对象和新的 tags 数组。 */
export function toDetail(document: ResearchDocument, content: unknown): DocumentDetail {
  throw new Error('TODO：实现 toDetail');
}

/** TODO：验证并清理 text；空笔记不进入数据模型。 */
export function createNote(id: string, documentId: string, text: unknown): Note {
  throw new Error('TODO：实现 createNote');
}

