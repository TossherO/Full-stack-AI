#!/usr/bin/env bash
# Optional future GitHub-hosted bootstrap. Never run installers on the user's current machine.
# The mandatory guard precedes EVERY mutation/download. This is an accident-prevention boundary,
# not a sandbox against malicious PR code (ordinary PR, contents:read, no deployment secrets).
set -euo pipefail
fail() { printf 'OPS CI bootstrap refused: %s; no fallback/reset/system installation.\n' "$1" >&2; exit 2; }
[[ $# -eq 1 && $1 == '--ci-only' ]] || fail 'use exactly --ci-only on an ephemeral hosted runner'
[[ ${GITHUB_ACTIONS:-} == true && ${CI:-} == true ]] || fail 'not GitHub Actions'
[[ ${RUNNER_ENVIRONMENT:-} == github-hosted && ${RUNNER_OS:-} == Linux && ${RUNNER_ARCH:-} == X64 ]] || fail 'not hosted Linux x64'
[[ $(id -u) -ne 0 && $(id -un) == runner ]] || fail 'not the unprivileged hosted runner account'
[[ ${GITHUB_EVENT_NAME:-} == pull_request || ${GITHUB_EVENT_NAME:-} == workflow_dispatch ]] || fail 'unsupported workflow event'
[[ ${GITHUB_SERVER_URL:-} == https://github.com && ${ImageOS:-} == ubuntu24 ]] || fail 'wrong hosted image/server'
[[ ${GITHUB_RUN_ID:-} =~ ^[1-9][0-9]*$ && ${GITHUB_RUN_ATTEMPT:-} =~ ^[1-9][0-9]*$ ]] || fail 'missing run identity'
[[ ${GITHUB_REPOSITORY:-} =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || fail 'missing repository identity'
[[ ${GITHUB_WORKSPACE:-} == /home/runner/work/* && ${RUNNER_TEMP:-} == /home/runner/work/_temp ]] || fail 'not ephemeral hosted work paths'
for tool in node npm gcc make perl curl tar sha256sum realpath xz bzip2 mktemp; do
  command -v "$tool" >/dev/null || fail 'missing preinstalled native build tool'
done
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
[[ "$repo_root" == "$GITHUB_WORKSPACE" && $(realpath -- "$GITHUB_WORKSPACE") == "$GITHUB_WORKSPACE" ]] || fail 'workspace identity/symlink'
[[ -d "$RUNNER_TEMP" && $(realpath -- "$RUNNER_TEMP") == "$RUNNER_TEMP" && -O "$RUNNER_TEMP" ]] || fail 'runner temp identity'
[[ $(node --version) == v24.21.0 && $(npm --version) == 11.19.0 ]] || fail 'Node/npm exact version mismatch'
[[ ! -e "$repo_root/.local" && ! -L "$repo_root/.local" ]] || fail 'workspace already has local state'
[[ ${PLAYWRIGHT_DOWNLOAD_HOST:-} == '' && ${PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST:-} == '' && ${SELENIUM_REMOTE_URL:-} == '' ]] || fail 'browser host/remote override'
[[ ${CONDA_PREFIX:-} == '' && ${CONDA_DEFAULT_ENV:-} == '' ]] || fail 'an existing Conda environment is active'
cd -- "$repo_root"

# All checks here are read-only. Existing secrets/configuration and editable node_modules cannot be reused.
node --input-type=module - "$repo_root" <<'NODE'
import { readFileSync, realpathSync, lstatSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
const root = process.argv[2];
const reject = () => { throw new Error('CI_READ_ONLY_GUARD'); };
const os = readFileSync('/etc/os-release', 'utf8');
if (!/^ID=["']?ubuntu["']?$/m.test(os) || !/^VERSION_ID=["']?24\.04["']?$/m.test(os)) reject();
for (const path of [root, process.env.RUNNER_TEMP, process.env.GITHUB_ENV, process.env.GITHUB_PATH]) {
  if (!path || /[\r\n]/.test(path) || realpathSync(path) !== path || lstatSync(path).isSymbolicLink()) reject();
  for (let cursor = path; cursor !== '/'; cursor = dirname(cursor)) if (lstatSync(cursor).isSymbolicLink()) reject();
}
for (const key of ['GITHUB_ENV', 'GITHUB_PATH']) {
  if (!process.env[key].startsWith(`${process.env.RUNNER_TEMP}/_runner_file_commands/`) || !lstatSync(process.env[key]).isFile()
      || lstatSync(process.env[key]).uid !== process.getuid()) reject();
}
if (root !== `/home/runner/work/${process.env.GITHUB_REPOSITORY.split('/')[1]}/${process.env.GITHUB_REPOSITORY.split('/')[1]}`) reject();
for (const name of ['backend', 'data', 'ai']) {
  for (const suffix of ['.env.dev', '.env.test', '.setup.dev', '.setup.test']) if (existsSync(resolve(root, `environments/${name}/${suffix}`))) reject();
}
for (const name of ['frontend', 'backend', 'e2e']) if (existsSync(resolve(root, `projects/researchdesk/${name}/node_modules`))) reject();
const lock = JSON.parse(readFileSync(resolve(root, 'environments/ops/ci.lock.json'), 'utf8'));
if (lock.project !== 'fullstack-ai/researchdesk/ops/ci/v1' || lock.schemaVersion !== 1 || lock.node.version !== '24.21.0'
    || lock.node.npm !== '11.19.0' || lock.python.version !== '3.12.14' || lock.miniforge.release !== '26.7.2-0'
    || lock.miniforge.sha256 !== '281b0ac7d550802efc81af633225a5e6116d29ae72f3ab4eae7168c3931a4c05') reject();
for (const [path, hash] of Object.entries(lock.locks)) {
  const actual = createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
  if (!/^[a-f0-9]{64}$/.test(hash) || actual !== hash || lstatSync(resolve(root, path)).isSymbolicLink()) reject();
}
const spec = readFileSync(resolve(root, 'environments/ai/conda-linux-64.explicit.txt'), 'utf8');
if (!/^@EXPLICIT$/m.test(spec) || !spec.includes('/python-3.12.14-')) reject();
for (const line of spec.split('\n').filter(line => line && !line.startsWith('#') && line !== '@EXPLICIT')) {
  if (!/^https:\/\/conda\.anaconda\.org\/conda-forge\/(linux-64|noarch)\/[A-Za-z0-9_.-]+\.conda$/.test(line)) reject();
}
console.info('CI-only hosted workspace and unchanged lock inputs verified; remote acceptance remains not-run.');
NODE

umask 077
task_ci_tmp=$(mktemp -d "$RUNNER_TEMP/researchdesk-bootstrap.XXXXXXXX")
[[ "$task_ci_tmp" == "$RUNNER_TEMP"/researchdesk-bootstrap.* && -O "$task_ci_tmp" && $(realpath -- "$task_ci_tmp") == "$task_ci_tmp" ]] || fail 'temporary directory identity'
task_ci_miniforge="$task_ci_tmp/miniforge"
task_ci_installer="$task_ci_tmp/Miniforge3-26.7.2-0-Linux-x86_64.sh"
task_ci_python="$repo_root/.local/ai/conda/bin/python"
task_ci_browsers="$repo_root/.local/ops/browser-cache"
task_ci_url='https://github.com/conda-forge/miniforge/releases/download/26.7.2-0/Miniforge3-26.7.2-0-Linux-x86_64.sh'
task_ci_sha='281b0ac7d550802efc81af633225a5e6116d29ae72f3ab4eae7168c3931a4c05'
export CONDARC=/dev/null CONDA_PKGS_DIRS="$task_ci_tmp/conda-pkgs" CONDA_ENVS_PATH="$task_ci_tmp/conda-envs"
export npm_config_cache="$task_ci_tmp/npm-cache" PIP_CACHE_DIR="$task_ci_tmp/pip-cache"
export PLAYWRIGHT_BROWSERS_PATH="$task_ci_browsers" PLAYWRIGHT_HTML_OPEN=never
export BACKEND_BUILD_JOBS=2 DATA_BUILD_JOBS=2
mkdir -m 700 "$task_ci_tmp/logs"
printf 'Installing fixed tools inside this ephemeral CI job only. No service starts in bootstrap.\n'
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 180 \
  --output "$task_ci_installer" "$task_ci_url"
printf '%s  %s\n' "$task_ci_sha" "$task_ci_installer" | sha256sum --check --status || fail 'Miniforge installer SHA-256'
[[ ! -e "$task_ci_miniforge" && ! -L "$task_ci_miniforge" ]] || fail 'Miniforge prefix already exists'
bash "$task_ci_installer" -b -p "$task_ci_miniforge" >"$task_ci_tmp/logs/miniforge.log" 2>&1 || fail 'fixed Miniforge installation; private log retained'
[[ $("$task_ci_miniforge/bin/conda" --version) == 'conda 26.7.2' ]] || fail 'fixed Conda installer version'
node environments/ai/native-ai-control.mjs prepare-environment
[[ ! -e "$repo_root/.local/ai/conda" && ! -L "$repo_root/.local/ai/conda" ]] || fail 'AI prefix already exists'
# Exact URL list, no solve/fallback, no base update, no lock regeneration and no uv dependency.
"$task_ci_miniforge/bin/conda" create --yes --prefix "$repo_root/.local/ai/conda" --no-default-packages \
  --file "$repo_root/environments/ai/conda-linux-64.explicit.txt" >"$task_ci_tmp/logs/conda-create.log" 2>&1 || fail 'explicit Conda create; private log retained'
"$task_ci_python" -m pip --isolated install --index-url https://pypi.org/simple --require-hashes --no-deps --only-binary=:all: \
  --no-input --disable-pip-version-check -r environments/ai/requirements.lock >"$task_ci_tmp/logs/pip-install.log" 2>&1 || fail 'Python hash-locked wheels; private log retained'
"$task_ci_python" -m pip --isolated check >"$task_ci_tmp/logs/pip-check.log" 2>&1 || fail 'Python dependency consistency; private log retained'
node environments/ai/native-ai-control.mjs mark-environment

for task_ci_project in frontend backend e2e; do
  npm --prefix "$repo_root/projects/researchdesk/$task_ci_project" ci --ignore-scripts --no-audit --no-fund \
    >"$task_ci_tmp/logs/npm-$task_ci_project.log" 2>&1 || fail 'npm ci from committed lock; private log retained'
done
bash scripts/install-backend-postgres.sh >"$task_ci_tmp/logs/postgres-install.log" 2>&1 || fail 'native PostgreSQL installation; private log retained'
bash scripts/install-data-redis.sh >"$task_ci_tmp/logs/redis-install.log" 2>&1 || fail 'native Redis installation; private log retained'
node scripts/install-ops-caddy.mjs >"$task_ci_tmp/logs/caddy-install.log" 2>&1 || fail 'protected native Caddy installation; private log retained'
[[ ! -e "$task_ci_browsers" && ! -L "$task_ci_browsers" && $(realpath -- "$repo_root/.local/ops") == "$repo_root/.local/ops" ]] || fail 'browser cache already exists or escapes protected ops prefix'
mkdir -m 700 "$task_ci_browsers"
node projects/researchdesk/e2e/node_modules/@playwright/test/cli.js install chromium \
  >"$task_ci_tmp/logs/chromium-install.log" 2>&1 || fail 'matching Chromium download; private log retained'

# Probe the real browser now. Missing runner system libraries are errors, never apt/sudo/fallback.
node --input-type=module - "$repo_root" "$task_ci_tmp" <<'NODE' >"$task_ci_tmp/logs/browser-launch.log" 2>&1 || fail 'real bundled Chromium launch; private log retained'
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const root = process.argv[2];
const require = createRequire(resolve(root, 'projects/researchdesk/e2e/package.json'));
if (require('@playwright/test/package.json').version !== '1.63.0') throw new Error('PLAYWRIGHT_VERSION');
const { chromium } = require('@playwright/test');
const pinned = JSON.parse(readFileSync(resolve(root, 'projects/researchdesk/e2e/node_modules/playwright-core/browsers.json'), 'utf8')).browsers.find(b => b.name === 'chromium-headless-shell');
if (pinned?.revision !== '1243' || pinned.browserVersion !== '153.0.8010.12') throw new Error('CHROMIUM_REVISION');
const server = await chromium.launchServer({ chromiumSandbox: true });
let browser;
try {
  const executable = realpathSync(`/proc/${server.process().pid}/exe`);
  if (!executable.startsWith(`${process.env.PLAYWRIGHT_BROWSERS_PATH}/`)) throw new Error('BROWSER_EXECUTABLE');
  browser = await chromium.connect(server.wsEndpoint());
  const page = await browser.newPage();
  await page.setContent('<title>synthetic-native-ci</title>');
  if (await page.title() !== 'synthetic-native-ci') throw new Error('BROWSER_LAUNCH');
  if (browser.version() !== pinned.browserVersion) throw new Error('BROWSER_VERSION');
  const info = { playwright: '1.63.0', browser: 'bundled-chromium', revision: pinned.revision, version: browser.version(), executableSha256: createHash('sha256').update(readFileSync(executable)).digest('hex'), chromiumSandbox: true, launch: 'passed', applicationJourneys: 'not-run' };
  writeFileSync(resolve(process.argv[3], 'browser-bootstrap.json'), JSON.stringify(info) + '\n', { mode: 0o600, flag: 'wx' });
} finally { if (browser) await browser.close(); await server.close(); }
NODE

# Verify that bootstrap preserved all source lock files exactly. Only public tool/cache paths are
# exported to following steps; no DSN, password, internal secret, trace or model key is printed.
node --input-type=module - "$repo_root" "$task_ci_tmp" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const root = process.argv[2];
const lock = JSON.parse(readFileSync(resolve(root, 'environments/ops/ci.lock.json'), 'utf8'));
for (const [path, expected] of Object.entries(lock.locks)) if (createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex') !== expected) throw new Error('BOOTSTRAP_CHANGED_LOCK');
const receipt = { schemaVersion: 1, project: 'fullstack-ai/researchdesk/ops/ci/bootstrap/v1', passed: true, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, workspace: root, node: process.version, npm: '11.19.0', ciLockSha256: createHash('sha256').update(readFileSync(resolve(root, 'environments/ops/ci.lock.json'))).digest('hex'), browser: 'actual-bundled-chromium-launch', completedAt: new Date().toISOString() };
writeFileSync(resolve(process.argv[3], 'bootstrap.json'), JSON.stringify(receipt) + '\n', { mode: 0o600, flag: 'wx' });
NODE
printf 'PLAYWRIGHT_BROWSERS_PATH=%s\n' "$task_ci_browsers" >>"$GITHUB_ENV"
printf 'OPS_CI_BOOTSTRAP_DIR=%s\n' "$task_ci_tmp" >>"$GITHUB_ENV"
printf 'npm_config_cache=%s\n' "$task_ci_tmp/npm-cache" >>"$GITHUB_ENV"
printf 'Bootstrap tool/environment/browser-launch checks passed. Application/full/restore CI acceptance must still run.\n'
