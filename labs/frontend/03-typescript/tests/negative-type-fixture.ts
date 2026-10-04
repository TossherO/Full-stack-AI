import type { ResearchDocument } from '../../../../projects/researchdesk/frontend/src/types.ts';
import { firstOrUndefined } from '../starter/exercises.ts';
import type { Result } from '../starter/exercises.ts';

/** 独立负向夹具：这三处必须被拒绝；不在正常或参考配置中包含。 */
const wrongDocument: ResearchDocument = {
  id: 'd1', title: '错误字段实验', sourceUrl: 'https://example.invalid/d1', tags: '不是数组',
};
const wrongResult: Result<ResearchDocument> = { ok: false, value: wrongDocument };
const uncheckedFirst: ResearchDocument = firstOrUndefined<ResearchDocument>([]);

void wrongResult;
void uncheckedFirst;

