export function nextStep(ambiguous: boolean, enough: boolean, retries: number): string {
  return ambiguous ? 'clarify' : enough ? 'answer' : retries === 0 ? 'search' : 'abstain';
}
