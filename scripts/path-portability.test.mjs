// Read-only source checks and disposable public copies only. These checks do not
// certify native builds, installed Conda prefixes or services in arbitrary paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const minimalFiles = Object.freeze([
  '.nvmrc',
  'labs/capstone/check.mjs',
  'labs/capstone/lib.mjs',
  'labs/capstone/tools/sql-exercises.mjs',
  'scripts/data-backup-restore.mjs',
  'environments/data/native-redis-control.mjs',
]);
const lockFiles = Object.freeze([
  'environments/ai/conda-linux-64.explicit.txt',
  'environments/ai/requirements.lock',
  'projects/researchdesk/frontend/package-lock.json',
  'projects/researchdesk/backend/package-lock.json',
  'projects/researchdesk/e2e/package-lock.json',
]);
const excludedDirectories = new Set([
  'temp', 'node_modules', 'dist', 'coverage', 'playwright-report', 'test-results',
  '__pycache__', '.pytest_cache', '.ruff_cache', 'submission', 'evidence',
]);
const publicExtensions = new Set([
  '.md', '.mdx', '.mjs', '.js', '.ts', '.tsx', '.json', '.yml', '.yaml', '.txt',
  '.py', '.sql', '.sh', '.ps1', '.css', '.html', '.svg', '.toml',
  '.png', '.jpg', '.jpeg', '.webp', '.woff', '.woff2', '.ico',
]);

function sourcePath(name) {
  assert.equal(name.startsWith('/') || name.includes('\\') || name.split('/').includes('..'), false, 'source must be repository-relative');
  assert.equal(name.split('/').some(part => ['.local', 'temp', '.git', '.aws', '.agents', '.codex', 'node_modules', 'dist', 'submission'].includes(part)
    || part.startsWith('.setup.') || part.startsWith('.env') && part !== '.env.example'), false, 'private source is forbidden');
  const path = resolve(root, name);
  for (let current = path; current !== root; current = dirname(current)) {
    const info = lstatSync(current);
    assert.equal(info.isSymbolicLink(), false, `source symlink is forbidden: ${name}`);
    assert.equal(realpathSync(current), current, `source aliases are forbidden: ${name}`);
  }
  return path;
}

function temporaryFixture(t) {
  const parent = realpathSync(tmpdir());
  const directory = mkdtempSync(join(parent, 'fullstack-ai-path-test-'));
  const created = lstatSync(directory);
  assert.equal(created.uid, process.getuid(), 'test fixture must belong to this user');
  t.after(() => {
    assert.equal(dirname(directory), parent, 'cleanup must remain inside the original temporary parent');
    assert.match(relative(parent, directory), /^fullstack-ai-path-test-[A-Za-z0-9]+$/);
    const current = lstatSync(directory);
    assert.ok(current.isDirectory() && !current.isSymbolicLink(), 'fixture root must remain a real directory');
    assert.equal(realpathSync(directory), directory, 'fixture root aliases cannot be cleaned');
    assert.equal(current.uid, process.getuid(), 'fixture owner changed');
    assert.equal(current.dev, created.dev, 'fixture device changed');
    assert.equal(current.ino, created.ino, 'fixture inode changed');
    // Only this exact fresh mkdtemp tree is ours. Internal symlinks are removed,
    // never followed, and no installed environment or learner submission is copied.
    rmSync(directory, { recursive: true, force: false });
  });
  const unrelatedCwd = join(directory, 'unrelated-current-directory');
  mkdirSync(unrelatedCwd, { mode: 0o700 });
  return { directory, unrelatedCwd };
}

function copyPublicFile(name, destination) {
  const source = sourcePath(name);
  assert.ok(lstatSync(source).isFile(), `public source must be a regular file: ${name}`);
  const target = resolve(destination, name);
  assert.ok(target.startsWith(destination + '/'), 'copy target must stay inside its new fixture');
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  copyFileSync(source, target);
  assert.equal(sha256(readFileSync(target)), sha256(readFileSync(source)), `copy changed public bytes: ${name}`);
}

function copyPublicTree(name, destination, copied) {
  const source = sourcePath(name);
  assert.ok(lstatSync(source).isDirectory(), `public source must be a directory: ${name}`);
  mkdirSync(resolve(destination, name), { recursive: true, mode: 0o700 });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (excludedDirectories.has(entry.name) || entry.name.startsWith('.') && entry.name !== '.env.example') continue;
    const child = `${name}/${entry.name}`;
    assert.equal(entry.isSymbolicLink(), false, `public tree contains a symlink: ${child}`);
    if (entry.isDirectory()) copyPublicTree(child, destination, copied);
    else {
      assert.ok(entry.isFile(), `public tree contains a non-file: ${child}`);
      if (entry.name === '.env.example' || publicExtensions.has(extname(entry.name)) || /^(?:.*-)?LICENSE(?:-.*)?$/.test(entry.name)
        || /^Caddyfile\.(?:learner|reference)$/.test(entry.name)) {
        copyPublicFile(child, destination);
        copied.push(child);
      }
    }
  }
}

function runNode(file, args, cwd) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024,
    // Do not forward provider credentials, NODE_OPTIONS or inherited application
    // configuration. These commands need no credentials, network or services.
    env: { PATH: process.env.PATH ?? '', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(result.error, undefined, `Node execution failed: ${result.error?.code ?? ''}`);
  assert.equal(result.signal, null, `Node execution received a signal: ${result.signal}`);
  assert.ok(Number.isInteger(result.status), 'Node execution must return a real exit status');
  return result;
}

test('path regression uses the repository-pinned Node without starting services', () => {
  assert.equal(process.version, readFileSync(sourcePath('.nvmrc'), 'utf8').trim());
});

test('README and centralized handbooks have no author-specific home paths', () => {
  const names = ['README.md', ...readdirSync(sourcePath('docs'), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md')).map(entry => `docs/${entry.name}`)];
  const userPaths = [
    /\/home\/(?!runner(?:\/|$))[A-Za-z0-9_.-]+\//,
    /\/Users\/[^/\s<>]+\//,
    /\/mnt\/[a-z]\/Users\/[^/\s<>]+\//i,
    /[A-Za-z]:[\\/]Users[\\/][^\\/\s<>]+[\\/]/,
  ];
  for (const name of names) for (const pattern of userPaths) assert.doesNotMatch(readFileSync(sourcePath(name), 'utf8'), pattern, name);
});

test('all five CI byte-bound input lock files still match their SHA-256', () => {
  const lock = JSON.parse(readFileSync(sourcePath('environments/ops/ci.lock.json'), 'utf8'));
  assert.deepEqual(Object.keys(lock.locks).sort(), [...lockFiles].sort());
  for (const name of lockFiles) assert.equal(sha256(readFileSync(sourcePath(name))), lock.locks[name], name);
});

for (const name of ['renamed-course', 'course with spaces', '中文学习仓库', 'course%23#fixture']) {
  test(`capstone CLI entry guards execute in ${name} from an unrelated cwd`, t => {
    const fixture = temporaryFixture(t), destination = join(fixture.directory, name);
    mkdirSync(destination, { mode: 0o700 });
    for (const file of minimalFiles) copyPublicFile(file, destination);
    for (const [file, error] of [
      ['labs/capstone/check.mjs', /CAPSTONE_CHECK_ARGUMENTS/],
      ['labs/capstone/tools/sql-exercises.mjs', /CAPSTONE_SQL_FAILED/],
    ]) {
      // Argument validation must fail before reading any private configuration or
      // connecting SQL. The old URL.pathname guard silently returned exit 0 for
      // encoded path names, so a skipped main function cannot pass this regression.
      const result = runNode(join(destination, file), ['--invalid-portability-argument'], fixture.unrelatedCwd);
      assert.notEqual(result.status, 0, `${file} silently skipped its CLI main function`);
      assert.match(result.stderr, error, `${file} did not reach its existing argument guard`);
      assert.equal(result.stdout, '', 'negative CLI must not print runtime or credential data');
    }
    assert.equal(existsSync(join(destination, '.local')), false, 'negative CLI must not create private runtime state');
    for (const directory of ['backend', 'data', 'ai']) assert.equal(existsSync(join(destination, `environments/${directory}/.env.test`)), false);
  });
}

test('public documentation and capstone materials execute after a spaced Chinese checkout rename', t => {
  const fixture = temporaryFixture(t), destination = join(fixture.directory, '中文 course with spaces % #');
  mkdirSync(destination, { mode: 0o700 });
  const copied = [];
  for (const file of ['README.md', 'LICENSE', '.nvmrc', '.github/workflows/ops-reference.yml']) { copyPublicFile(file, destination); copied.push(file); }
  for (const directory of ['docs', 'labs', 'resources', 'environments', 'scripts', 'projects/researchdesk']) copyPublicTree(directory, destination, copied);
  assert.ok(copied.length > 400, 'material regression needs the complete public learning package');
  assert.deepEqual(copied.filter(file => file.endsWith('/.env.example')).sort(),
    ['ai', 'backend', 'data', 'ops'].map(name => `environments/${name}/.env.example`).sort(), 'only the four public environment templates are copied');
  assert.equal(copied.some(file => file.split('/').some(part => excludedDirectories.has(part) || ['.local', '.git', '.aws', '.agents', '.codex'].includes(part))), false);
  assert.equal(copied.some(file => file.split('/').some(part => part.startsWith('.env') && part !== '.env.example' || part.startsWith('.setup.'))), false);

  const docs = runNode(join(destination, 'scripts/check-docs.mjs'), [], fixture.unrelatedCwd);
  assert.equal(docs.status, 0, `relocated documentation check failed: ${docs.stderr || docs.stdout}`);
  const documentation = JSON.parse(docs.stdout);
  assert.deepEqual(documentation.errors, []);
  assert.equal(documentation.scope, 'whole-course-public-documentation');
  assert.equal(documentation.checkedDocuments, 18);
  assert.ok(documentation.localLinks > 800);

  const materials = runNode(join(destination, 'labs/capstone/check.mjs'), ['--reference', '--group=materials'], fixture.unrelatedCwd);
  assert.equal(materials.status, 0, `relocated capstone material check failed: ${materials.stderr || materials.stdout}`);
  const reports = materials.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.ok(reports.some(report => report.group === 'materials' && report.passed === true && report.markdownFiles >= 13));
  const summary = reports.at(-1);
  assert.equal(summary.passed, true);
  assert.equal(summary.actualSql, 'not-run-use-separate-command');
  assert.equal(summary.browser, 'not-run-use-ops-verify');
  assert.equal(existsSync(join(destination, '.local')), false, 'material CLI must not create private runtime state');
});
