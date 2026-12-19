export function canRead(tool: string, doc: string, allowed: string[], calls: number): boolean {
  return tool === 'read' && allowed.includes(doc) && calls < 2;
}
