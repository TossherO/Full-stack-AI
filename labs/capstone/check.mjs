import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, filesUnder, publicPath, packageIdentity, sha256, learningDocs, capstonePackageDirectories } from './lib.mjs';

export const upstreamPaths = Object.freeze(['LICENSE','README_zh.md','web/src/services/knowledge-service.ts','web/src/utils/api.ts','api/apps/__init__.py','api/apps/restful_apis/chunk_api.py','common/settings.py','rag/nlp/search.py','test/testcases/restful_api/test_retrieval.py']);
export function validateUpstream(manifest, read = name => readFileSync(publicPath(name))) {
  const commit = 'a024bea0cd93f39e6652a42bf84dd20c55bc560b';
  if (manifest?.schemaVersion !== 1 || manifest.repository !== 'https://github.com/infiniflow/ragflow' || manifest.version !== 'v0.27.2' || manifest.commit !== commit || manifest.upstreamTests !== 'not-run' || manifest.maxBytes !== 1048576 || !Array.isArray(manifest.files)
    || manifest.files.map(file => file.path).sort().join('\n') !== [...upstreamPaths].sort().join('\n')) throw new Error('UPSTREAM_SCOPE');
  let total = 0;
  for (const file of manifest.files) {
    if (file.localPath !== `resources/capstone/upstream/ragflow-v0.27.2/${file.path}` || file.sourceUrl !== `https://raw.githubusercontent.com/infiniflow/ragflow/${commit}/${file.path}` || !/^[a-f0-9]{64}$/.test(file.sha256) || file.officialSha256 !== file.sha256 || !Number.isSafeInteger(file.bytes)) throw new Error('UPSTREAM_MAPPING');
    const bytes = read(file.localPath);
    if (bytes.includes(0) || !Buffer.from(bytes.toString('utf8')).equals(bytes) || bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error('UPSTREAM_BYTES');
    total += bytes.length;
    if (file.path === 'LICENSE' && !(bytes.toString('utf8').includes('Apache License') && bytes.toString('utf8').includes('Version 2.0'))) throw new Error('UPSTREAM_LICENSE');
  }
  if (total !== manifest.totalBytes || total !== 233855 || total > manifest.maxBytes) throw new Error('UPSTREAM_TOTAL');
  return { files: manifest.files.length, bytes: total, upstreamTests: 'not-run' };
}

export function checkMaterials() {
  const errors = [], markdown = [...new Set([...capstonePackageDirectories.flatMap(filesUnder).filter(path => path.endsWith('.md')), ...learningDocs])].sort();
  let links = 0;
  for (const name of markdown) {
    if (name.startsWith('resources/capstone/upstream/')) continue; // 原件保留上游布局，缺省不抓外链图片。
    const body = readFileSync(publicPath(name), 'utf8'), lines = body.split('\n');
    let fenced = false;
    for (let index = 0; index < lines.length; index++) {
      if (/^```/.test(lines[index])) { fenced = !fenced; continue; }
      if (!fenced && /^#{1,6} /.test(lines[index]) && lines[index + 1]?.trim()) errors.push(`${name}:${index + 1}:heading-spacing`);
    }
    if (fenced) errors.push(`${name}:open-fence`);
    for (const match of body.matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
      const target = match[1];
      if (/^(?:https?:|mailto:|#)/.test(target)) continue;
      links++;
      const destination = resolve(root, name, '..', target.split('#')[0]);
      if (!destination.startsWith(root + '/') || !existsSync(destination)) errors.push(`${name}:missing-or-outside-link:${target}`);
    }
  }
  const manifestPath = resolve(root, 'resources/capstone/upstream/manifest.json');
  if (!existsSync(manifestPath)) errors.push('upstream-manifest-missing');
  else {
    try { validateUpstream(JSON.parse(readFileSync(manifestPath, 'utf8'))); }
    catch (error) { errors.push(error.message?.match(/^[A-Z_]+$/)?.[0] ?? 'upstream-invalid'); }
  }
  return { passed: !errors.length, markdownFiles: markdown.length, localLinks: links, errors, ...packageIdentity(), limits: ['structure-and-source-integrity-only', 'not-learner-skill-validation', 'not-application-release-gate'] };
}

export function main(args = process.argv.slice(2)) {
  const reference = args.includes('--reference');
  const groups = args.filter(arg => arg.startsWith('--group='));
  if (args.some(arg => arg !== '--reference' && !arg.startsWith('--group=')) || args.filter(arg => arg === '--reference').length > 1 || groups.length > 1) throw new Error('ARGUMENTS');
  const group = groups[0]?.slice(8) ?? 'all';
  if (!['all','materials','evidence','algorithms','safety','mechanism'].includes(group)) throw new Error('GROUP');
  if (process.version !== readFileSync(resolve(root, '.nvmrc'), 'utf8').trim()) throw new Error('NODE_VERSION');
  const reports = [];
  if (['all','materials'].includes(group)) {
    const value = checkMaterials();
    console.info(JSON.stringify({ group: 'materials', passed: value.passed, markdownFiles: value.markdownFiles, localLinks: value.localLinks, capstonePackageHash: value.capstonePackageHash, errors: value.errors }));
    reports.push(value.passed);
  }
  const run = (name, files) => {
    const result = spawnSync(process.execPath, ['--test', '--test-isolation=none', ...files], { cwd: root, stdio: 'inherit', env: { ...process.env, CAPSTONE_IMPLEMENTATION: reference ? 'reference' : 'starter' }, timeout: 60000 });
    const passed = result.status === 0 && !result.error; reports.push(passed);
    console.info(JSON.stringify({ group: name, mode: reference ? 'reference' : 'learner', passed }));
  };
  if (['all','evidence'].includes(group)) run('evidence', ['labs/capstone/tests/evidence-contract.test.mjs']);
  if (['all','algorithms'].includes(group)) run('algorithms', ['labs/capstone/exercises/tests/algorithms.test.mjs']);
  if (['all','safety'].includes(group)) {
    const safety = filesUnder('labs/capstone/tests').filter(path => path.endsWith('.test.mjs') && !path.endsWith('/evidence-contract.test.mjs'));
    run('safety', safety);
  }
  if (['all','mechanism'].includes(group)) {
    const tests = filesUnder('labs/capstone/02-engineering-improvement').filter(path => /(?:\.test\.mjs|\/test\.mjs)$/.test(path));
    if (!tests.length) throw new Error('MECHANISM_TEST_MISSING');
    run('mechanism', tests);
  }
  if (!reports.every(Boolean)) process.exitCode = 1;
  return { passed: reports.every(Boolean), mode: reference ? 'reference' : 'learner', actualSql: 'not-run-use-separate-command', browser: 'not-run-use-ops-verify', learner: reference ? 'not-validated' : 'test-results-only' };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.info(JSON.stringify(main())); }
  catch (error) { console.error('CAPSTONE_CHECK_' + (error.message?.match(/^[A-Z_]+$/)?.[0] ?? 'FAILED')); process.exitCode = 1; }
}
