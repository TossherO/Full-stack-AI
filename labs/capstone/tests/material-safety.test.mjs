import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateUpstream } from '../check.mjs';
import { root, publicPath, sha256, packageIdentity, capstonePackageDocs, learningDocs } from '../lib.mjs';
const manifest = JSON.parse(readFileSync(resolve(root, 'resources/capstone/upstream/manifest.json'), 'utf8'));
test('九原件固定commit/映射/实际总字节与完整许可', () => {
  assert.deepEqual(validateUpstream(manifest), { files: 9, bytes: 233855, upstreamTests: 'not-run' });
});
test('拒绝九次重复、遗漏LICENSE、main URL与错目录', () => {
  const duplicate = structuredClone(manifest); duplicate.files = Array.from({ length: 9 }, () => duplicate.files[1]);
  assert.throws(() => validateUpstream(duplicate));
  const omit = structuredClone(manifest); omit.files.shift(); assert.throws(() => validateUpstream(omit));
  for (const field of ['sourceUrl', 'localPath']) {
    const wrong = structuredClone(manifest); wrong.files[0][field] = field === 'sourceUrl' ? 'https://raw.githubusercontent.com/infiniflow/ragflow/main/LICENSE' : 'temp/private.pdf';
    assert.throws(() => validateUpstream(wrong));
  }
});
test('拒绝错误total、变更字节和冒充上游已运行', () => {
  assert.throws(() => validateUpstream({ ...manifest, totalBytes: 1 }));
  assert.throws(() => validateUpstream({ ...manifest, upstreamTests: 'passed' }));
  assert.throws(() => validateUpstream(manifest, name => Buffer.concat([readFileSync(publicPath(name)), Buffer.from('changed')])));
});
test('许可替换为同大小非许可正文即使自改hash也拒绝', () => {
  const wrong = structuredClone(manifest), license = wrong.files.find(file => file.path === 'LICENSE'), fake = Buffer.alloc(license.bytes, 'x');
  license.sha256 = license.officialSha256 = sha256(fake);
  assert.throws(() => validateUpstream(wrong, name => name.endsWith('/LICENSE') ? fake : readFileSync(publicPath(name))), /UPSTREAM_LICENSE/);
});
test('public path拒绝private/上溯而不是只看gitignore', () => {
  for (const path of ['temp/private.pdf','resources/../temp/private.pdf','resources/.env.test','/etc/passwd','resources\\private']) assert.throws(() => publicPath(path));
});
test('集中章节的包身份仅纳入明确文档，不混入验收摘要或其他章节和学员笔记', () => {
  const identity = packageIdentity();
  assert.equal(identity.schemaVersion, 2);
  assert.equal(identity.scope, 'centralized-capstone-learning-package');
  assert.equal(learningDocs.length, 12);
  assert.deepEqual(identity.files.filter(row => row.path.startsWith('docs/')).map(row => row.path), [...capstonePackageDocs].sort());
  assert.equal(identity.files.some(row => row.path.includes('/submission/') || row.path.startsWith('docs/capstone/') || row.path === 'docs/verification.md'), false);
  assert.equal(identity.capstonePackageHash, sha256(JSON.stringify(identity.files)));
});
