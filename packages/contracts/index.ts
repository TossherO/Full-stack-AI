// All offsets use Unicode code points, end exclusive. Never normalize the stored source.
export type Doc = { id: string; title: string; version: number; text: string; tag: string };
export type Span = { doc: string; version: number; start: number; end: number };
export type Passage = Span & { key: string; quote: string; title: string; score: number };
export type Claim = { text: string; refs: string[] };
export type Draft = { claims: Claim[]; missing: string };
export type Mode = 'extract' | 'ollama' | 'openai';
export type Strategy = 'lexical' | 'full' | 'vector' | 'hybrid';
export type Selection = Pick<Doc, 'id' | 'version'>;
export type Question = { question: string; sources: Selection[]; mode: Mode; strategy: Strategy };
export type Result = Draft & {
  passages: Passage[];
  model: string;
  tokens: number | null;
  ms: number;
  embedding: string | null;
};
export type Phase = 'queued' | 'running' | 'cancel_requested' | 'cancelled' | 'done' | 'failed';
export type Task = {
  id: string;
  input: Question;
  status: Phase;
  revision: number;
  result: Result | null;
  error: string;
  created: number;
  usage: string;
};
export type Note = {
  id: string;
  text: string;
  version: number;
  created: number;
  question: string;
  outdated: boolean;
};
export type User = 'alice' | 'bob';
export type Session = {
  user: User;
  csrf: string;
  generation: string | null;
  openai: string | null;
  embedding: string | null;
  db: string;
  implementation: string;
};
export const closed = (s: Phase) => ['cancelled', 'done', 'failed'].includes(s);
export function slice(text: string, start: number, end: number) {
  return Array.from(text).slice(start, end).join('');
}
export function sameVersion(a: Selection, b: Selection) {
  return a.id === b.id && a.version === b.version;
}
export const sampleQuestions = [
  '新版方案将试用期从多少天改为多少天？何时生效？',
  '哪些客户仍然适用旧版试用期？',
  '新版方案的正式版年费是多少？',
];
