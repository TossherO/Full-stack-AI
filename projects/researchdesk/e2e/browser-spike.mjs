import { chromium } from '@playwright/test';
import { release } from 'node:os';
if (process.platform !== 'win32' || process.version !== 'v24.21.0' || Number(release().split('.')[2]) < 22000) throw new Error('Spike requires fixed native Windows11 Node.');
const browser = await chromium.launch({ channel: 'msedge', headless: true, chromiumSandbox: true });
try {
  const context = await browser.newContext();
  try {
    const page = await context.newPage(); await page.setContent('<main><h1>O0 isolated Edge</h1></main>');
    if (await page.getByRole('heading', { name: 'O0 isolated Edge', exact: true }).innerText() !== 'O0 isolated Edge') throw new Error('Real browser page assertion failed.');
    console.info(JSON.stringify({ platform: process.platform, windowsVersion: release(), node: process.version, playwright: '1.63.0', channel: 'msedge', chromiumSandbox: true, actualBrowserVersion: browser.version(), blankPageAssertion: 'passed', siteConnectivity: 'not-run', contexts: 'new isolated context; no persistent user profile' }));
  } finally { await context.close(); }
} finally { await browser.close(); }
