import { readFileSync, readlinkSync, existsSync, lstatSync, realpathSync, mkdirSync, writeFileSync, renameSync, readdirSync, chmodSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { parseEnv } from 'node:util';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const project = 'fullstack-ai/researchdesk/ops/v1';
export const releaseProject = 'fullstack-ai/researchdesk/ops/release/v1';
export const local = resolve(root, '.local/ops');
export const backend = resolve(root, 'projects/researchdesk/backend');
export const frontend = resolve(root, 'projects/researchdesk/frontend');
export const aiPython = resolve(root, '.local/ai/conda/bin/python');
export const caddy = resolve(local, 'tools/caddy');
export const idPattern = /^[a-z][a-z0-9-]{7,70}$/;
export const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const delay = ms => new Promise(done => setTimeout(done, ms));
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export function nodeCheck() { if (process.version !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()) throw new Error('NODE_VERSION'); }
export function safePath(path, boundary = local) {
  if (!isAbsolute(path) || path === boundary || relative(boundary, path).startsWith('..')) throw new Error('PATH_BOUNDARY');
  for (let cursor = path; ; cursor = dirname(cursor)) {
    if (existsSync(cursor) && (lstatSync(cursor).isSymbolicLink() || realpathSync(cursor) !== cursor)) throw new Error('PATH_SYMLINK');
    if (cursor === boundary) break;
    if (dirname(cursor) === cursor) throw new Error('PATH_BOUNDARY');
  }
  return path;
}
export function privateFile(path, boundary = root) {
  safePath(path, boundary);
  const info = lstatSync(path);
  if (!info.isFile() || info.uid !== process.getuid() || info.mode & 0o077) throw new Error('PRIVATE_FILE');
  return path;
}
export function prepare() {
  nodeCheck();
  const privateParent = resolve(root, '.local');
  safePath(privateParent, root);
  if (!existsSync(privateParent)) mkdirSync(privateParent, { mode: 0o700 });
  if (!lstatSync(privateParent).isDirectory() || lstatSync(privateParent).uid !== process.getuid()) throw new Error('PRIVATE_PARENT');
  chmodSync(privateParent, 0o700); // Repository-local parent only; no recursive chmod or system changes.
  safePath(local, root);
  if (existsSync(local) && !existsSync(resolve(local, '.project'))) throw new Error('UNKNOWN_OPS_DIRECTORY');
  if (!existsSync(local)) { mkdirSync(local, { mode: 0o700 }); writeFileSync(resolve(local, '.project'), project + '\n', { mode: 0o600, flag: 'wx' }); }
  privateFile(resolve(local, '.project'));
  if (readFileSync(resolve(local, '.project'), 'utf8').trim() !== project || lstatSync(local).mode & 0o077) throw new Error('OPS_MARKER');
  for (const name of ['tools', 'runs', 'releases', 'reports', 'backups']) {
    const path = safePath(resolve(local, name));
    if (!existsSync(path)) mkdirSync(path, { mode: 0o700 });
    if (!lstatSync(path).isDirectory() || lstatSync(path).mode & 0o077) throw new Error('PRIVATE_DIRECTORY');
  }
}
export function writePrivate(path, value, exclusive = false) {
  safePath(path);
  if (existsSync(path)) privateFile(path);
  const bytes = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n';
  if (exclusive) writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  else {
    const temporary = path + '.tmp-' + randomUUID();
    writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 }); renameSync(temporary, path);
  }
}
export function readPrivate(path) { privateFile(path); return JSON.parse(readFileSync(path, 'utf8')); }
export function publicFiles(directory, prefix = '') {
  const result = [];
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    // Explicit public metadata (.nvmrc/workflow) is added by sourceTreeHash separately.
    // Never descend a hidden directory and then accidentally hash its non-hidden files.
    if (entry.name.startsWith('.') || ['node_modules', 'dist', '__pycache__'].includes(entry.name)) continue;
    const path = resolve(directory, entry.name), name = prefix + entry.name;
    if (lstatSync(path).isSymbolicLink()) throw new Error('SOURCE_SYMLINK');
    if (entry.isDirectory()) result.push(...publicFiles(path, name + '/'));
    else if (entry.isFile() && !entry.name.startsWith('.') && !name.endsWith('.log')) result.push(name);
  }
  return result;
}
export function sourceTreeHash() {
  const files = ['.nvmrc'];
  if (existsSync(resolve(root, '.github/workflows/ops-reference.yml'))) files.push('.github/workflows/ops-reference.yml');
  for (const prefix of ['projects/researchdesk', 'scripts', 'environments/backend', 'environments/data', 'environments/ai', 'environments/ops', 'labs/ops']) {
    if (existsSync(resolve(root, prefix))) files.push(...publicFiles(resolve(root, prefix)).map(path => `${prefix}/${path}`));
  }
  const rows = files.sort().map(path => [path, digest(readFileSync(resolve(root, path)))]);
  return digest(JSON.stringify(rows));
}
export function artifactPathAllowed(path) {
  if (path.includes('..') || path.includes('\\') || path.startsWith('/') || path.split('/').some(s => ['temp', 'node_modules', 'tests', 'test-results'].includes(s) || s.startsWith('.env') || s.startsWith('.setup'))) return false;
  return path === '.nvmrc'
    || /^projects\/researchdesk\/frontend\/dist\/(?:[^/]+\.html|assets\/[^/]+\.(?:js|css|svg|png|woff2?))$/.test(path)
    || /^projects\/researchdesk\/backend\/(?:package(?:-lock)?\.json|migrations\/\d{4}_[a-z_]+\.sql|dist\/src\/[a-zA-Z0-9_./-]+\.js)$/.test(path)
    || /^projects\/researchdesk\/ai-service\/(?:pyproject\.toml|src\/[a-zA-Z0-9_/-]+\.py|fixtures\/(?:corpus|cases|protocol-v1)\.json)$/.test(path)
    || /^environments\/ai\/(?:requirements\.lock|conda-linux-64\.explicit\.txt)$/.test(path)
    || /^environments\/ops\/Caddyfile\.(?:learner|reference)$/.test(path);
}
function allFiles(directory, prefix = '', materialized = false) {
  const result = [];
  for (const e of readdirSync(directory, { withFileTypes: true })) {
    if (e.isSymbolicLink()) throw new Error('ARTIFACT_SYMLINK');
    const name = prefix + e.name;
    if (materialized && name === 'projects/researchdesk/backend/node_modules' && e.isDirectory()) continue;
    if (e.isDirectory()) result.push(...allFiles(resolve(directory, e.name), name + '/', materialized));
    else if (e.isFile()) result.push(name); else throw new Error('ARTIFACT_SPECIAL_FILE');
  }
  return result;
}
export function assertMaterializationRecord(record, manifest, dependencyHash) {
  if (record?.releaseId !== manifest.releaseId || record.node !== process.version
    || record.lockHash !== manifest.files.find(f => f.path.endsWith('backend/package-lock.json')).sha256
    || !/^[a-f0-9]{64}$/.test(record.dependencyHash) || record.dependencyHash !== dependencyHash) throw new Error('DEPENDENCY_DRIFT');
  return record;
}
export function verifyManifest(directory, { materialized = false, allowUnmaterialized = false } = {}) {
  if (allowUnmaterialized && !materialized) throw new Error('MATERIALIZATION_OPTION');
  safePath(directory);
  const manifest = JSON.parse(readFileSync(privateFile(resolve(directory, 'manifest.json')), 'utf8'));
  if (manifest.project !== releaseProject || manifest.schemaVersion !== 1 || !idPattern.test(manifest.releaseId)
    || directory !== resolve(local, 'releases', manifest.releaseId) || !['test', 'dev'].includes(manifest.target)
    || !['learner', 'reference'].includes(manifest.mode) || manifest.node !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()
    || !Array.isArray(manifest.files) || !manifest.files.length || !/^[a-f0-9]{64}$/.test(manifest.sourceTreeHash)) throw new Error('MANIFEST_IDENTITY');
  const names = new Set();
  for (const item of manifest.files) {
    if (!artifactPathAllowed(item.path) || names.has(item.path) || !/^[a-f0-9]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.size)) throw new Error('MANIFEST_ALLOWLIST');
    names.add(item.path); const path = safePath(resolve(directory, item.path));
    if (!lstatSync(path).isFile() || lstatSync(path).size !== item.size || digest(readFileSync(path)) !== item.sha256) throw new Error('ARTIFACT_HASH');
  }
  if (manifest.coreHash !== digest(JSON.stringify(manifest.files))) throw new Error('MANIFEST_CORE_HASH');
  for (const required of ['.nvmrc', 'projects/researchdesk/backend/package-lock.json', 'projects/researchdesk/backend/dist/src/server.js', 'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py',
    ...['index', 'reference', 'integration', 'integration-reference', 'data', 'data-reference', 'ai', 'ai-reference'].map(n => `projects/researchdesk/frontend/dist/${n}.html`)]) if (!names.has(required)) throw new Error('ARTIFACT_REQUIRED');
  if ([...names].filter(n => /^projects\/researchdesk\/backend\/migrations\/000[1-4]_/.test(n)).length !== 4) throw new Error('MIGRATION_HISTORY_REQUIRED');
  for (const path of allFiles(directory, '', materialized)) {
    if (['manifest.json', 'materialization.json'].includes(path)) continue;
    if (materialized && path.startsWith('projects/researchdesk/backend/node_modules/')) continue;
    if (!names.has(path)) throw new Error('ARTIFACT_EXTRA_FILE');
  }
  const deps = resolve(directory, 'projects/researchdesk/backend/node_modules'), marker = resolve(directory, 'materialization.json');
  if (materialized) {
    const hasDeps = existsSync(deps), hasMarker = existsSync(marker);
    if (!hasDeps && !hasMarker && !allowUnmaterialized) throw new Error('MATERIALIZATION_REQUIRED');
    if (hasDeps !== hasMarker) throw new Error('MATERIALIZATION_INCOMPLETE');
    if (hasDeps) assertMaterializationRecord(readPrivate(marker), manifest, dependencyTreeHash(deps));
  }
  return manifest;
}
export function dependencyTreeHash(directory) {
  safePath(directory);
  if (!existsSync(directory) || !lstatSync(directory).isDirectory()) throw new Error('DEPENDENCIES_MISSING');
  const rows = [];
  function walk(path, prefix = '') {
    for (const name of readdirSync(path).sort()) {
      const file = resolve(path, name), rel = prefix + name, stat = lstatSync(file);
      if (stat.isSymbolicLink()) {
        if (!realpathSync(file).startsWith(directory + '/')) throw new Error('DEPENDENCY_LINK_BOUNDARY');
        rows.push([rel, 'link', readlinkSync(file)]);
      } else if (stat.isDirectory()) { rows.push([rel, 'directory']); walk(file, rel + '/'); }
      else if (stat.isFile()) rows.push([rel, 'file', stat.size, digest(readFileSync(file))]);
      else throw new Error('DEPENDENCY_SPECIAL_FILE');
    }
  }
  walk(directory); return digest(JSON.stringify(rows));
}
export function command(binary, args, { cwd = root, env = {}, timeout = 120000, quiet = false } = {}) {
  const networking = ['curl', 'npm'].includes(binary) ? Object.fromEntries(['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'all_proxy', 'no_proxy'].filter(k => process.env[k]).map(k => [k, process.env[k]])) : {};
  const r = spawnSync(binary, args, { cwd, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', ...networking, ...env }, timeout, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
  if (r.status !== 0 || r.error) throw new Error('COMMAND_FAILED');
  return r.stdout?.trim();
}
export function argumentsOf(args, allowed) {
  const result = {};
  for (const arg of args) {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    if (!arg.startsWith('--') || !allowed.includes(key) || Object.hasOwn(result, key)) throw new Error('ARGUMENTS');
    if (['reference', 'runtime', 'restore-fixture', 'keep-services', 'negative', 'three-rounds', 'help'].includes(key) && rest.length) throw new Error('ARGUMENTS');
    result[key] = rest.length ? rest.join('=') : true;
  }
  return result;
}
export const moduleAt = path => import(pathToFileURL(resolve(backend, 'dist/src', path)).href);
export function backendConfig(target = 'test') {
  if (!['test', 'dev'].includes(target)) throw new Error('TARGET');
  const path = privateFile(resolve(root, `environments/backend/.env.${target}`));
  const cfg = parseEnv(readFileSync(path, 'utf8'));
  if (cfg.BACKEND_ENV !== target) throw new Error('BACKEND_MARKER');
  for (const [key, suffix] of [['DATABASE_URL', 'app'], ['MIGRATION_DATABASE_URL', 'migrator']]) {
    const url = new URL(cfg[key]);
    if (url.hostname !== '127.0.0.1' || url.port !== String(target === 'test' ? 15433 : 15432) || url.pathname !== `/researchdesk_${target}` || decodeURIComponent(url.username) !== `researchdesk_${target}_${suffix}` || !url.password || url.search || url.hash) throw new Error('BACKEND_IDENTITY');
  }
  return cfg;
}
export function percentile(values, p) {
  if (!values.length) return null;
  if (!values.every(n => Number.isFinite(n) && n >= 0) || !Number.isFinite(p) || p < 0 || p > 1) throw new Error('SAMPLES');
  return [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)];
}
export const entry = url => process.argv[1] && resolve(process.argv[1]) === fileURLToPath(url);
export function failClosed(error) {
  const code = /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'OPERATION_FAILED';
  console.error(`OPS ${code}；未输出私有异常/凭据，不自动降级或重置数据。`); process.exitCode = 1;
}
