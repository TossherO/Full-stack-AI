export function paired(baseline: boolean[], candidate: boolean[]): { wins: number; losses: number } {
  return {
    wins: candidate.filter((v, i) => v && !baseline[i]).length,
    losses: baseline.filter((v, i) => v && !candidate[i]).length,
  };
}
