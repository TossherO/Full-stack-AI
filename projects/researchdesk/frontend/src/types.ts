/** 本阶段仅为前端练习契约，不代表业务后端已经实现。 */
export interface ResearchDocument {
  id: string;
  title: string;
  sourceUrl: string;
  tags: string[];
}

export interface DocumentDetail extends ResearchDocument {
  content: string;
}

export interface Note {
  id: string;
  documentId: string;
  text: string;
}

/** 判别联合：只有 error 分支允许读取 message，所有状态都有已显示文本。 */
export type SummaryState =
  | { status: 'idle'; text: string }
  | { status: 'loading'; text: string }
  | { status: 'streaming'; text: string }
  | { status: 'completed'; text: string }
  | { status: 'cancelled'; text: string }
  | { status: 'error'; text: string; message: string };
