import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, lstatSync, realpathSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// Explicit learner-facing documents: never traverse a user's additional notes.
export const learningDocs = Object.freeze([
  'docs/00-setup-and-method.md',
  'docs/01-frontend.md',
  'docs/02-backend.md',
  'docs/03-data-and-concurrency.md',
  'docs/04-ai-engineering.md',
  'docs/05-testing-delivery-operations.md',
  'docs/06-capstone-and-career.md',
  'docs/researchdesk.md',
  'docs/templates.md',
  'docs/sources.md',
  'docs/verification.md',
  'docs/development-history.md',
]);
export const capstonePackageDocs = Object.freeze([
  'docs/06-capstone-and-career.md',
  'docs/researchdesk.md',
  'docs/templates.md',
  'docs/sources.md',
]);
export const capstonePackageDirectories = Object.freeze(['resources/capstone', 'labs/capstone']);
export function publicPath(name) {
  if (typeof name !== 'string' || !name || name.includes('\\') || name.startsWith('/') || name.split('/').some(part => ['.', '..', 'temp', 'node_modules', 'dist'].includes(part) || !part || part.startsWith('.'))) throw new Error('PUBLIC_PATH');
  const path = resolve(root, name);
  for (let cursor = path; cursor !== root; cursor = dirname(cursor)) if (existsSync(cursor) && (lstatSync(cursor).isSymbolicLink() || realpathSync(cursor) !== cursor)) throw new Error('PUBLIC_SYMLINK');
  return path;
}
export function filesUnder(name) {
  const path = publicPath(name), files = [];
  for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist', '__pycache__', 'submission'].includes(entry.name)) continue;
    const child = `${name}/${entry.name}`;
    if (entry.isSymbolicLink()) throw new Error('PUBLIC_SYMLINK');
    if (entry.isDirectory()) files.push(...filesUnder(child));
    else if (entry.isFile()) files.push(child);
    else throw new Error('PUBLIC_FILE_TYPE');
  }
  return files;
}
export function packageIdentity() {
  const files = [...capstonePackageDirectories.flatMap(filesUnder), ...capstonePackageDocs];
  const rows = [...new Set(files)].sort().map(path => ({ path, sha256: sha256(readFileSync(publicPath(path))) }));
  return { schemaVersion: 2, scope: 'centralized-capstone-learning-package', excludes: ['submission', '.local', 'private-reports', 'docs/verification.md', 'other-chapter-files', 'additional-user-notes'], files: rows, capstonePackageHash: sha256(JSON.stringify(rows)) };
}
export function privateReport(name, value) {
  if (!/^[a-z0-9][a-z0-9-]{0,100}\.json$/.test(name)) throw new Error('REPORT_NAME');
  const parent = resolve(root, '.local/capstone'), reports = resolve(parent, 'reports');
  for (const path of [resolve(root, '.local'), parent, reports]) {
    if (existsSync(path) && (lstatSync(path).isSymbolicLink() || realpathSync(path) !== path || lstatSync(path).uid !== process.getuid())) throw new Error('PRIVATE_PATH');
    if (!existsSync(path)) mkdirSync(path, { mode: 0o700 });
    chmodSync(path, 0o700);
  }
  const path = resolve(reports, name);
  if (relative(reports, path).startsWith('..') || existsSync(path)) throw new Error('REPORT_EXISTS');
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  return `.local/capstone/reports/${name}`;
}
