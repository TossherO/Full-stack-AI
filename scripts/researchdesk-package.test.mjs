// Delivery checks: do not claim learner completion, real layout, or backend behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = path.join(root, 'projects/researchdesk/frontend');
const read = (name) => fs.readFileSync(path.join(project, name), 'utf8');
const filesUnder = (directory) => fs.readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? filesUnder(path.join(directory, entry.name))
    : entry.isFile() ? [path.join(directory, entry.name)] : []);

test('运行器与锁文件一致，直接包精确锁定', () => {
  assert.equal(process.version, fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim());
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.lockfileVersion, 3);
  for (const section of ['dependencies', 'devDependencies']) {
    assert.deepEqual(lock.packages[''][section], pkg[section]);
    for (const version of Object.values(pkg[section])) assert.match(version, /^\d+\.\d+\.\d+$/);
  }
});

test('学员入口不导入示例答案，应用不依赖远程资源或可信HTML', () => {
  for (const file of filesUnder(path.join(project, 'src'))) {
    const source = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|https?:\/\/[^'"\s]+\.(?:woff2?|png|jpg)(?:['"\s]|$)/);
    if (file.includes(`${path.sep}learner${path.sep}`)) {
      assert.doesNotMatch(source, /(?:from\s*|import\s*\()['"][^'"]*(?:examples|solution)/);
    }
  }
  for (const entry of ['index.html', 'reference.html']) {
    assert.doesNotMatch(read(entry), /<(?:script|link|img)[^>]+(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
  }
});

test('正常类型先通过，三种真实负向错误被编译器拒绝', () => {
  const compiler = path.join(project, 'node_modules/typescript/bin/tsc');
  const compile = (config) => spawnSync(process.execPath, [compiler, '-p', config, '--pretty', 'false'], {
    cwd: project, encoding: 'utf8', timeout: 30_000,
  });
  for (const name of ['tsconfig.json', 'tsconfig.reference.json']) {
    const good = compile(path.join(root, 'labs/frontend/03-typescript', name));
    assert.equal(good.status, 0, good.stdout + good.stderr);
  }
  const bad = compile(path.join(root, 'labs/frontend/03-typescript/tsconfig.negative.json'));
  assert.equal(bad.status, 1, bad.stdout + bad.stderr);
  assert.match(bad.stdout, /TS2322/);
  assert.match(bad.stdout, /TS2353/);
  assert.equal((bad.stdout.match(/error TS\d+/g) ?? []).length, 3, bad.stdout);
  assert.doesNotMatch(bad.stdout, /TS2307|TS2688/, '缺包不能作为正确的负向证明');
});

test('React与网道中文快照及许可原件保持固定摘要', () => {
  const snapshots = {
    'react-zh/managing-state.mdx': '33bcfc515352998c18eee8528af79cd9b429c59506c72a23831a0a8bafd6900c',
    'react-zh/synchronizing-with-effects.mdx': '851df506c601c8f69a5051f5082320796b0d77de521bc8dbcd71027bafdeee80',
    'react-zh/LICENSE-DOCS.md': '61b098d905d9799fc4f4625b476dac117630a1740a02e032594ff2fccbbb6206',
    'wangdoc-typescript/any.md': '81a29d116ad0cad5e240463c860c99fa4e0c351ae2315010a1d615cf4278d9ba',
    'wangdoc-typescript/narrowing.md': 'b263f56840b89f318724bdafccd2389d0385957835376cde69e810357b0f6f52',
    'wangdoc-typescript/generics.md': 'e753aaa2252382587213c60836e21fa3a5dc0961013ab2d0f798f79e27c16709',
    'wangdoc-typescript/LICENSE-CC-BY-SA-3.0.txt': '3f941b3b89cf7b8370ceb83cc76d2120d471b58735d8ca60238a751a48d7f72f',
  };
  for (const [file, hash] of Object.entries(snapshots)) {
    const bytes = fs.readFileSync(path.join(root, 'resources/frontend/upstream-examples', file));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), hash, file);
  }
});

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function withVite(preview, callback) {
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve); });
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  const args = [path.join(project, 'node_modules/vite/bin/vite.js')];
  if (preview) args.push('preview');
  args.push('--port', String(port));
  const child = spawn(process.execPath, args, { cwd: project, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = ''; let startupError;
  child.on('error', (error) => { startupError = error; });
  child.stdout.on('data', (chunk) => { logs = (logs + chunk).slice(-5000); });
  child.stderr.on('data', (chunk) => { logs = (logs + chunk).slice(-5000); });
  const closed = new Promise((resolve) => child.once('close', resolve));
  const base = `http://127.0.0.1:${port}`;
  const request = (url, options = {}) => fetch(base + url, { ...options, signal: AbortSignal.timeout(2500) });
  // 原始HTTP path保留编码父目录；fetch/URL会先归一化某些dot segments。
  const head = (url) => new Promise((resolve, reject) => {
    const req = http.request(base, { method: 'HEAD', path: url }, (response) => {
      response.resume();
      resolve({ status: response.statusCode, contentType: response.headers['content-type'] ?? '' });
    });
    req.setTimeout(2500, () => req.destroy(new Error('HEAD超时')));
    req.once('error', reject);
    req.end();
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (startupError) throw startupError;
      if (child.exitCode !== null) throw new Error(`Vite提前退出：${logs}`);
      try { if ((await request('/')).ok) { ready = true; break; } } catch { /* startup */ }
      await pause(100);
    }
    assert.ok(ready, logs);
    await callback(request, head);
  } finally {
    if (child.pid && child.exitCode === null) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    await closed;
  }
}

for (const preview of [false, true]) {
  test(`${preview ? '构建预览' : 'Vite开发'}：双入口、模块/资源与仓库外隔离`, { timeout: 30_000 }, async () => {
    await withVite(preview, async (request, head) => {
      for (const [url, title] of [['/', 'ResearchDesk · 学员项目'], ['/reference.html', 'ResearchDesk · 独立机制示例']]) {
        const response = await request(url);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.ok(html.includes(title));
        for (const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
          const resource = await request(match[1]);
          assert.equal(resource.status, 200, match[1]);
        }
      }
      // 只请求私人文件的HEAD；SPA fallback可以返回200，但必须是HTML而不是私人PDF。
      const filename = encodeURIComponent('秋招简历.pdf');
      for (const url of [`/temp/${filename}`, `/%2e%2e/%2e%2e/temp/${filename}`]) {
        const response = await head(url);
        assert.ok([200, 403, 404].includes(response.status));
        if (response.status === 200) assert.match(response.contentType, /text\/html/);
      }
      const outside = `/@fs${root}/README.md`;
      const response = await head(outside);
      if (!preview) assert.equal(response.status, 403, '开发fs.allow必须拒绝仓库根文档');
      else if (response.status === 200) assert.match(response.contentType, /text\/html/);
      const privateFs = await head(`/@fs${root}/temp/${filename}`);
      if (!preview) assert.equal(privateFs.status, 403);
      else if (privateFs.status === 200) assert.match(privateFs.contentType, /text\/html/);
    });
  });
}
