import type { ResearchDocument } from '../../../../projects/researchdesk/frontend/src/types.ts';
import { findById, firstOrUndefined } from './exercises.ts';
import type { Result } from './exercises.ts';

/** 正向类型示例；不使用抑制诊断的注释冒充类型错误验收。 */
export function positiveTypeExamples(): void {
  const document: ResearchDocument = { id: 'd1', title: '类型实验', sourceUrl: 'https://example.invalid/d1', tags: ['TS'] };
  const result: Result<ResearchDocument> = { ok: true, value: document };
  if (result.ok) {
    const title: string = result.value.title;
    void title;
  }
  const candidate: ResearchDocument | undefined = firstOrUndefined([document]);
  void candidate;
  const scored = findById([{ id: 'd1', score: 7 }], 'd1');
  if (scored !== undefined) {
    const score: number = scored.score;
    void score;
  }
}

