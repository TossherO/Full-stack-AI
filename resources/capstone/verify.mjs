import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// Read-only integrity check: no network, imports of upstream code, installs or services.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const base = path.join(here, 'upstream/ragflow-v0.27.2');
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'upstream/manifest.json'), 'utf8'));
const expected = ['LICENSE', 'README_zh.md', 'web/src/services/knowledge-service.ts', 'web/src/utils/api.ts', 'api/apps/__init__.py', 'api/apps/restful_apis/chunk_api.py', 'common/settings.py', 'rag/nlp/search.py', 'test/testcases/restful_api/test_retrieval.py'];
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.repository, 'https://github.com/infiniflow/ragflow');
assert.equal(manifest.version, 'v0.27.2');
assert.equal(manifest.commit, 'a024bea0cd93f39e6652a42bf84dd20c55bc560b');
assert.equal(manifest.upstreamTests, 'not-run');
assert.equal(manifest.maxBytes, 1048576);
assert.deepEqual(manifest.files.map(file => file.path).sort(), [...expected].sort());
const actualPaths = [];
function walk(directory, relative = '') {
  assert.equal(fs.lstatSync(directory).isSymbolicLink(), false, 'symlink directory rejected');
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const suffix = relative ? `${relative}/${entry.name}` : entry.name;
    assert.equal(entry.isSymbolicLink(), false, `symlink rejected: ${suffix}`);
    if (entry.isDirectory()) walk(path.join(directory, entry.name), suffix);
    else { assert(entry.isFile(), 'only regular text files allowed'); actualPaths.push(suffix); }
  }
}
walk(base);
assert.deepEqual(actualPaths.sort(), [...expected].sort(), 'unexpected or missing upstream file');
let total = 0;
for (const file of manifest.files) {
  assert.equal(file.localPath, `resources/capstone/upstream/ragflow-v0.27.2/${file.path}`);
  assert.equal(file.sourceUrl, `https://raw.githubusercontent.com/infiniflow/ragflow/${manifest.commit}/${file.path}`);
  const resolved = path.resolve(root, file.localPath);
  assert(resolved.startsWith(`${base}${path.sep}`), 'out-of-scope file');
  const bytes = fs.readFileSync(resolved);
  assert.equal(bytes.includes(0), false, 'binary bytes rejected');
  assert.equal(Buffer.from(bytes.toString('utf8')).compare(bytes), 0, 'invalid UTF-8');
  assert.equal(bytes.length, file.bytes);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha, file.sha256, `local SHA mismatch: ${file.path}`);
  assert.equal(sha, file.officialSha256, `official SHA mismatch: ${file.path}`);
  total += bytes.length;
}
assert.equal(total, manifest.totalBytes);
assert.equal(total, 233855);
assert(total <= manifest.maxBytes);
const license = fs.readFileSync(path.join(base, 'LICENSE'), 'utf8');
assert(license.includes('Apache License') && license.includes('Version 2.0'));
console.log(JSON.stringify({ status: 'passed', scope: 'selected-text-integrity-only', files: expected.length, bytes: total, upstreamTests: 'not-run' }));
