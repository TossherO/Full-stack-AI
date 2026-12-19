import type { Span } from '../packages/contracts/index.ts';
export function covers(quote: Span, gold: Span): boolean {
  return (
    quote.doc === gold.doc &&
    quote.version === gold.version &&
    quote.start <= gold.start &&
    quote.end >= gold.end
  );
}
