import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { release } from 'node:os';
const project = fileURLToPath(new URL('.', import.meta.url));
const workspace = resolve(process.env.OPS_BROWSER_WORKSPACE ?? resolve(project, '../../..'));
const mode = process.env.OPS_E2E_MODE ?? 'learner';
if (!['learner', 'reference', 'negative'].includes(mode)) throw new Error('Unknown OPS_E2E_MODE.');
const channel = process.env.OPS_BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'bundled');
if (!['msedge', 'bundled'].includes(channel)) throw new Error('Use existing msedge or bundled Chromium.');
if (channel === 'msedge' && process.platform !== 'win32') throw new Error('The Edge client must run on supported native Windows.');
const privateRoot = resolve(workspace, '.local/ops/browser');
const runId = process.env.OPS_BROWSER_RUN_ID ?? 'discovery-only';
if (!/^[A-Za-z0-9_-]{8,100}$/.test(runId)) throw new Error('Invalid browser run identity.');
const roundRoot = resolve(privateRoot, mode, runId);
export default defineConfig({
  testDir: './tests', testMatch: mode === 'negative' ? 'negative.spec.ts' : 'journeys.spec.ts',
  globalSetup: './fixtures/global-setup.ts',
  fullyParallel: false, workers: 1, retries: 0, forbidOnly: true, failOnFlakyTests: true,
  timeout: 90_000, globalTimeout: 12 * 60_000, expect: { timeout: 12_000 },
  outputDir: resolve(roundRoot, 'results'),
  reporter: [['line'], ['json', { outputFile: resolve(roundRoot, 'result.json') }], ['html', { outputFolder: resolve(roundRoot, 'report'), open: 'never' }]],
  metadata: { runId, releaseId: process.env.OPS_BROWSER_RELEASE_ID ?? 'discovery-only', testImplementation: mode, playwrightVersion: '1.63.0', nodeVersion: process.version, platform: process.platform, osRelease: release(), chromiumSandbox: true },
  use: {
    baseURL: 'http://127.0.0.1:4173', navigationTimeout: 15_000, actionTimeout: 12_000,
    trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'off',
    launchOptions: { chromiumSandbox: true },
  },
  projects: [{
    name: channel === 'msedge' ? 'edge' : 'chromium',
    use: { ...devices[channel === 'msedge' ? 'Desktop Edge' : 'Desktop Chrome'], ...(channel === 'msedge' ? { channel: 'msedge' } : {}) },
  }],
  // No webServer: this package never starts, stops, resets or migrates services.
});
