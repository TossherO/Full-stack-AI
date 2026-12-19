// 阅读 course/units/29.md，运行 npm run learn -- 29。
export function trace(event: {
  id: string;
  phase: string;
  ms: number;
  prompt?: string;
  cookie?: string;
}): { id: string; phase: string; ms: number } {
  throw new Error('W29 练习尚未实现');
}
