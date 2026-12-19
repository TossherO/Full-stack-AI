export function payload(
  question: string,
  passages: { key: string; quote: string; privatePath?: string }[],
): { question: string; evidence: { key: string; quote: string }[] } {
  return { question, evidence: passages.map(({ key, quote }) => ({ key, quote })) };
}
