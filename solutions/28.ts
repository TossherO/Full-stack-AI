export function decision(owner: boolean, fresh: boolean, approved: boolean, done: boolean): string {
  return !owner ? 'deny' : done ? 'reuse' : fresh && approved ? 'write' : 'deny';
}
