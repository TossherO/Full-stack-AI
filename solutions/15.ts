export function diagnose(retrieved: boolean, quoted: boolean, supported: boolean): string {
  return !retrieved ? 'retrieval' : !quoted ? 'selection' : !supported ? 'generation' : 'ok';
}
