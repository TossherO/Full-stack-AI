import { existsSync, readFileSync, readdirSync, mkdirSync, copyFileSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, backend, frontend, releaseProject, prepare, safePath, digest, dependencyTreeHash, command, sourceTreeHash, artifactPathAllowed, verifyManifest, readPrivate, writePrivate, argumentsOf, entry, failClosed, idPattern } from '../environments/ops/lib.mjs';

export function assertSourceStable(before, after) {
  if (!/^[a-f0-9]{64}$/.test(before) || before !== after) throw new Error('BUILD_SOURCE_DRIFT');
  return before;
}

export function copyTree(source, destination, relativePrefix, files) {
  for (const item of readdirSync(source, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (item.name === '__pycache__') continue;
    if (item.isSymbolicLink()) throw new Error('SOURCE_SYMLINK');
    const rel = `${relativePrefix}/${item.name}`, from = resolve(source, item.name), to = resolve(destination, item.name);
    if (relativePrefix.endsWith('/migrations') && item.name === 'README.md') continue;
    if (item.isDirectory()) copyTree(from, to, rel, files);
    else if (item.isFile()) {
      if (!artifactPathAllowed(rel)) throw new Error('BUILD_ALLOWLIST');
      mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); copyFileSync(from, to);
      files.push({ path: rel, sha256: digest(readFileSync(to)), size: lstatSync(to).size });
    } else throw new Error('SOURCE_SPECIAL_FILE');
  }
}
export async function buildRelease({ mode = 'learner', target = 'test', releaseId = `release-${randomUUID()}` } = {}) {
  prepare();
  if (!['learner', 'reference'].includes(mode) || !['test', 'dev'].includes(target) || !idPattern.test(releaseId)) throw new Error('BUILD_PROFILE');
  const directory = safePath(resolve(local, 'releases', releaseId));
  if (existsSync(directory)) throw new Error('RELEASE_EXISTS');
  const sourceHash = sourceTreeHash();
  command('npm', ['run', 'build'], { cwd: backend }); command('npm', ['run', 'build'], { cwd: frontend, env: { VITE_BACKEND_MODE: mode } });
  mkdirSync(directory, { mode: 0o700 }); const files = [];
  for (const rel of ['projects/researchdesk/frontend/dist', 'projects/researchdesk/backend/dist/src', 'projects/researchdesk/backend/migrations', 'projects/researchdesk/ai-service/src']) copyTree(resolve(root, rel), resolve(directory, rel), rel, files);
  for (const rel of ['.nvmrc', 'projects/researchdesk/backend/package.json', 'projects/researchdesk/backend/package-lock.json', 'projects/researchdesk/ai-service/pyproject.toml', 'environments/ai/requirements.lock', 'environments/ai/conda-linux-64.explicit.txt', 'environments/ops/Caddyfile.reference', 'environments/ops/Caddyfile.learner', ...['corpus', 'cases', 'protocol-v1'].map(n => `projects/researchdesk/ai-service/fixtures/${n}.json`)]) {
    const path = resolve(directory, rel); mkdirSync(dirname(path), { recursive: true, mode: 0o700 }); copyFileSync(resolve(root, rel), path);
    files.push({ path: rel, sha256: digest(readFileSync(path)), size: lstatSync(path).size });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  assertSourceStable(sourceHash, sourceTreeHash()); // Failed/partial candidate stays in its exact new directory for inspection.
  const manifest = { schemaVersion: 1, project: releaseProject, releaseId, target, mode, revision: null, node: readFileSync(resolve(root, '.nvmrc'), 'utf8').trim(), python: '3.12.14', sourceTreeHash: sourceHash, coreHash: digest(JSON.stringify(files)), files, createdAt: new Date().toISOString(), gateStatus: 'not-run', rollbackTarget: null };
  writePrivate(resolve(directory, 'manifest.json'), manifest, true); verifyManifest(directory);
  console.info(JSON.stringify({ releaseId, mode, target, fileCount: files.length, coreHash: manifest.coreHash, revision: null, gateStatus: 'not-run' }));
  return manifest;
}
export function materialize(releaseId) {
  prepare(); if (!idPattern.test(releaseId)) throw new Error('RELEASE_ID');
  // Only this installation preflight accepts a wholly unmaterialized public artifact.
  const directory = resolve(local, 'releases', releaseId), manifest = verifyManifest(directory, { materialized: true, allowUnmaterialized: true });
  const marker = resolve(directory, 'materialization.json');
  if (!existsSync(marker)) {
    if (existsSync(resolve(directory, 'projects/researchdesk/backend/node_modules'))) throw new Error('UNKNOWN_MATERIALIZATION');
    command('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: resolve(directory, 'projects/researchdesk/backend'), timeout: 180000 });
    writePrivate(marker, { releaseId, node: process.version, lockHash: manifest.files.find(f => f.path.endsWith('backend/package-lock.json')).sha256, dependencyHash: dependencyTreeHash(resolve(directory, 'projects/researchdesk/backend/node_modules')), completedAt: new Date().toISOString() }, true);
  }
  const record = readPrivate(marker);
  if (record.releaseId !== releaseId || record.node !== process.version || record.lockHash !== manifest.files.find(f => f.path.endsWith('backend/package-lock.json')).sha256) throw new Error('MATERIALIZATION_MARKER');
  if (record.dependencyHash !== dependencyTreeHash(resolve(directory, 'projects/researchdesk/backend/node_modules'))) throw new Error('DEPENDENCY_DRIFT');
  verifyManifest(directory, { materialized: true }); return manifest;
}
if (entry(import.meta.url)) try {
  const args = argumentsOf(process.argv.slice(2), ['reference', 'target', 'release-id', 'materialize']);
  if (args.materialize) { if (Object.keys(args).some(k => !['materialize'].includes(k))) throw new Error('ARGUMENTS'); console.info(JSON.stringify(materialize(args.materialize))); }
  else await buildRelease({ mode: args.reference ? 'reference' : 'learner', target: args.target ?? 'test', releaseId: args['release-id'] });
} catch (e) { failClosed(e); }
