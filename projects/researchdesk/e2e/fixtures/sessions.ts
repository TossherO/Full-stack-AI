import { mkdirSync, readFileSync, writeFileSync, renameSync, chmodSync, existsSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BrowserContext, Response } from '@playwright/test';
const sidPattern = /^[A-Za-z0-9_-]{24,128}$/;
const contextIds = new WeakMap<BrowserContext, Set<string>>();
export function recordSyntheticSetCookies(context: BrowserContext, headers: string[]) {
  const ids = contextIds.get(context); if (!ids) throw new Error('Session recorder is required for this isolated browser context.');
  for (const header of headers) {
    const match = /^researchdesk(?:\.reference)?\.sid=([^;]*)/.exec(header);
    if (!match?.[1]) continue;
    let value: string; try { value = decodeURIComponent(match[1]); } catch { continue; }
    if (!value.startsWith('s:') || value.lastIndexOf('.') <= 2) continue;
    const sid = value.slice(2, value.lastIndexOf('.')); if (sidPattern.test(sid)) ids.add(sid);
  }
}
/** Private exact-cleanup receipt, not authentication state. Never print SID/signature. */
export function captureBrowserSessions(context: BrowserContext, workspace: string, runId: string) {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(runId)) throw new Error('Invalid session receipt run identity.');
  const ids = new Set<string>(); const pending = new Set<Promise<void>>(); const errors: unknown[] = [];
  contextIds.set(context, ids);
  const collect = async (response: Response) => {
    if (!response.url().startsWith('http://127.0.0.1:4173/api/')) return;
    recordSyntheticSetCookies(context, await response.headerValues('set-cookie'));
  };
  const listener = (response: Response) => {
    const task = collect(response).catch(error => { errors.push(error); }); pending.add(task); void task.finally(() => pending.delete(task));
  };
  context.on('response', listener);
  return async () => {
    context.off('response', listener);
    await Promise.all([...pending]);
    contextIds.delete(context);
    if (errors.length) throw new Error('Could not record this context session receipts; exact cleanup must not be assumed.');
    const dir = resolve(workspace, '.local/ops/runs', runId);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = resolve(dir, 'browser-sessions.json');
    if (existsSync(file)) {
      if (!lstatSync(file).isFile() || lstatSync(file).isSymbolicLink()) throw new Error('Unsafe existing session receipt.');
      const old = JSON.parse(readFileSync(file, 'utf8')) as { runId: string; sessionIds: string[] };
      if (Object.keys(old).sort().join(',') !== 'runId,sessionIds' || old.runId !== runId || !Array.isArray(old.sessionIds) || old.sessionIds.length > 500 || !old.sessionIds.every(x => typeof x === 'string' && sidPattern.test(x))) throw new Error('Session receipt is not owned by this run.');
      old.sessionIds.forEach(id => ids.add(id));
    }
    if (ids.size > 500) throw new Error('Session receipt exceeds the bounded run scope.');
    const temporary = resolve(dir, `browser-sessions.${randomUUID()}.tmp`);
    writeFileSync(temporary, `${JSON.stringify({ runId, sessionIds: [...ids].sort() }, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, file);
    if (process.platform !== 'win32') { chmodSync(dir, 0o700); chmodSync(file, 0o600); }
    // WSL controller owns POSIX permissions when this is written through a Windows UNC path.
  };
}
