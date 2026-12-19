export function trace(event: {
  id: string;
  phase: string;
  ms: number;
  prompt?: string;
  cookie?: string;
}): { id: string; phase: string; ms: number } {
  const { id, phase, ms } = event;
  return { id, phase, ms };
}
