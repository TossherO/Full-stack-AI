import { readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import type { Browser } from '@playwright/test';
export async function actualBrowserBinary(browser: Browser, workspace: string) {
  const session = await browser.newBrowserCDPSession();
  let pid: number;
  try {
    const info = await session.send('SystemInfo.getProcessInfo');
    const processes = info.processInfo.filter(x => x.type === 'browser');
    if (processes.length !== 1 || !Number.isSafeInteger(processes[0]!.id) || processes[0]!.id <= 1) throw new Error('Owned browser process identity unavailable.');
    pid = processes[0]!.id;
  } finally { await session.detach(); }
  if (process.platform === 'linux') {
    const exe = realpathSync(readlinkSync(`/proc/${pid}/exe`));
    const cache = realpathSync(resolve(workspace, '.local/ops/browser-cache'));
    if (!exe.startsWith(`${cache}/`) || !exe.includes('1243') || !exe.endsWith('/chrome-headless-shell')) throw new Error('Expected actual owned revision1243 headless-shell executable in the private browser cache.');
    return { sha256: createHash('sha256').update(readFileSync(exe)).digest('hex'), kind: 'chromium-headless-shell', revision: '1243', verification: 'owned browser CDP PID -> /proc/PID/exe -> actual bytes' };
  }
  if (process.platform === 'win32') {
    const powershell = resolve(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
    const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', resolve(workspace, 'projects/researchdesk/e2e/browser-process-info.ps1'), '-BrowserPid', String(pid)], { cwd: process.cwd(), encoding: 'utf8', timeout: 10_000 });
    if (result.error || result.status !== 0) throw new Error('Owned machine Edge executable metadata check failed.');
    const value = JSON.parse(result.stdout.trim()) as { sha256: string; kind: string; revision: string; verification: string };
    if (!/^[a-f0-9]{64}$/.test(value.sha256) || value.kind !== 'machine-msedge' || value.revision !== 'rolling-existing-stable') throw new Error('Invalid actual Edge executable metadata.');
    return value;
  }
  throw new Error('Unsupported actual browser binary platform.');
}
