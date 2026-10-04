import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, lstatSync } from 'node:fs';
import { dirname, resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

// 制作方交付检查：不是学员 API/数据库/浏览器验收。
// 不安装依赖、不连接数据库、不清理集群，只运行自己的 loopback 原生实验。
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const chapterPath = 'docs/02-backend.md';

// 按标题取一节，跳过代码围栏；不把合并后的子标题误当新讲义。
function sectionByHeading(content, matches) {
  const lines = content.split('\n'); let fence, start = -1, depth;
  for (let index = 0; index < lines.length; index++) {
    const marker = lines[index].match(/^\s*(`{3,}|~{3,})/);
    if (marker) { if (!fence) fence = marker[1][0]; else if (fence === marker[1][0]) fence = undefined; continue; }
    if (fence) continue;
    const heading = lines[index].match(/^(#{1,6})\s+(.+)$/);
    if (!heading) continue;
    if (start < 0 && matches(heading[2])) { start = index; depth = heading[1].length; }
    else if (start >= 0 && heading[1].length <= depth) return lines.slice(start, index).join('\n');
  }
  assert.notEqual(start, -1, '集中章节缺少指定讲义或练习标题');
  return lines.slice(start).join('\n');
}

function filesUnder(path) {
  const absolute = resolve(root, path);
  assert.ok(existsSync(absolute), `缺少目录 ${path}`);
  const result = [];
  for (const item of readdirSync(absolute, { withFileTypes: true })) {
    if (['node_modules', 'dist'].includes(item.name)) continue;
    const file = resolve(absolute, item.name);
    assert.equal(lstatSync(file).isSymbolicLink(), false, `不接受学习包符号链接 ${file}`);
    const rel = relative(root, file);
    if (item.isDirectory()) result.push(...filesUnder(rel));
    else result.push(rel);
  }
  return result;
}

async function runNode(args, env = {}, limit = 15_000) {
  return await new Promise((resolveResult, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let ended = false;
    const guard = setTimeout(() => {
      if (!ended) child.kill('SIGTERM');
      reject(new Error(`本次检查子进程超期：${args.join(' ')}`));
    }, limit);
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.once('error', (error) => { clearTimeout(guard); reject(error); });
    child.once('exit', (code, signal) => {
      ended = true;
      clearTimeout(guard);
      resolveResult({ code, signal, output });
    });
  });
}

test('Node 版本遵循仓库 .nvmrc', () => {
  assert.equal(process.version, read('.nvmrc').trim());
});

test('集中后端讲义、B1–B5 与项目/环境入口实际存在', () => {
  for (const path of [
    chapterPath, 'docs/00-setup-and-method.md', 'docs/researchdesk.md', 'docs/sources.md', 'docs/verification.md',
    'labs/backend/01-node-http',
  ]) {
    assert.ok(existsSync(resolve(root, path)), `缺少 ${path}`);
    assert.equal(lstatSync(resolve(root, path)).isSymbolicLink(), false);
  }
  const chapter = read(chapterPath);
  const titles = ['一条 HTTP 请求怎样开始，又怎样结束', 'API 契约是一组承诺，不是一个路由表',
    '持久化不仅是把数组换成 SQL', '登录成功，不等于所有资源都能访问', '让真实请求穿过浏览器，而不只是演示 Mock'];
  for (const title of titles) {
    const content = sectionByHeading(chapter, heading => heading.includes(title));
    for (const marker of ['机制', '易错', '验收', '来源']) assert.ok(content.includes(marker), `${title} 缺少 ${marker}`);
    assert.ok(content.length > 1_000, `${title} 不应只有外链目录`);
  }
  for (let index = 1; index <= 4; index++) assert.ok(/验收|必须实际测试/.test(sectionByHeading(chapter, heading => new RegExp(`B${index}[：:｜]`).test(heading))));
  assert.ok(sectionByHeading(chapter, heading => heading.includes('真实 HTTP 联调与交接')).includes('人工检查'));
});

test('自编中文 Markdown 本地链接存在，代码围栏成对', () => {
  const files = ['README.md', ...filesUnder('docs').filter((path) => extname(path) === '.md')];
  for (const path of files) {
    // 上游原件由固定manifest单独检查；集中说明不冒充完整镜像。
    const content = read(path);
    let fence;
    const withoutCode = content.split('\n').map((line) => {
      const match = line.match(/^\s*(`{3,}|~{3,})/);
      if (match) {
        if (!fence) fence = match[1][0];
        else if (fence === match[1][0]) fence = undefined;
        return '';
      }
      return fence ? '' : line;
    }).join('\n');
    assert.equal(fence, undefined, `${path} 围栏未闭合`);
    for (const match of withoutCode.matchAll(/\[[^\]]+\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const href = match[1].replace(/^<|>$/g, '');
      if (/^(https?:|mailto:|#)/.test(href)) continue;
      const target = resolve(root, dirname(path), decodeURIComponent(href.split('#')[0]));
      assert.equal(relative(root, target).startsWith('..'), false, `${path} 链接越出学习仓库 ${href}`);
      if (relative(root, target).startsWith('.local/')) assert.ok(content.includes('私有'), `${path} 须说明私有生成物`);
      else assert.ok(existsSync(target), `${path} 缺少本地链接 ${href}`);
    }
  }
});

test('两份精选上游固定 commit、SHA256、许可与适配警告', () => {
  const manifest = JSON.parse(read('resources/backend/upstream-examples/manifest.json'));
  assert.equal(manifest.files.length, 3); // 两份教学原件及一份完整 MIT 许可证。
  for (const file of manifest.files) {
    assert.match(file.commit, /^[0-9a-f]{40}$/);
    assert.ok(file.source.includes(file.commit));
    assert.match(file.sha256, /^[0-9a-f]{64}$/);
    assert.equal(createHash('sha256').update(readFileSync(resolve(root, file.path))).digest('hex'), file.sha256, `快照改变 ${file.path}`);
  }
  const express = read('resources/backend/upstream-examples/express/error-handling-excerpt.md');
  assert.ok(express.includes('CC BY 4.0') && express.includes('修改：'));
  assert.ok(read('resources/backend/upstream-examples/connect-pg-simple/LICENSE').includes('Copyright (c) 2016 Pelle Wessman'));
  assert.ok(read('resources/backend/upstream-examples/connect-pg-simple/README.md').includes('不要执行'));
});

test('默认业务入口与测试选择 learner，独立参考不会自动补完', () => {
  const packageJson = JSON.parse(read('projects/researchdesk/backend/package.json'));
  assert.equal(packageJson.type, 'module');
  assert.equal(packageJson.private, true);
  assert.ok(!packageJson.scripts.dev.includes('--reference'));
  assert.ok(packageJson.scripts['dev:reference'].includes('--reference'));
  assert.ok(packageJson.scripts['test:integration'].includes('learner'));
  assert.ok(packageJson.scripts['test:reference:db'].includes('reference'));
  assert.ok(packageJson.scripts['test:contract'].endsWith('learner'));
  assert.ok(packageJson.scripts['test:contract:reference'].endsWith('reference'));
  for (const path of filesUnder('projects/researchdesk/backend/src/learner')) {
    const code = read(path);
    assert.equal(/(?:from\s*|import\s*\(|require\s*\()\s*['"][^'"]*reference/.test(code), false, `${path} 导入参考答案`);
  }
  const server = read('projects/researchdesk/backend/src/server.ts');
  assert.ok(server.includes("'127.0.0.1'"));
  assert.ok(server.includes("? 'reference' : 'learner'"));
  assert.equal(/express\.static\s*\(/.test(server), false);
});

test('业务契约、输入 schema 与版本化迁移存在', () => {
  const spec = JSON.parse(read('projects/researchdesk/backend/openapi.json'));
  assert.equal(spec.openapi, '3.0.3');
  for (const path of ['/api/auth/login', '/api/auth/logout', '/api/documents', '/api/notes/{id}']) {
    assert.ok(spec.paths[path], `契约缺少 ${path}`);
  }
  assert.ok(existsSync(resolve(root, 'projects/researchdesk/backend/src/contracts/index.ts')));
  const migrations = filesUnder('projects/researchdesk/backend/migrations').filter((path) => path.endsWith('.sql'));
  assert.ok(migrations.length >= 2);
  for (const path of migrations) {
    const sql = read(path).replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
    assert.equal(/\bWITH\s*\(\s*OIDS\s*=/i.test(sql), false, `${path} 不应照搬旧 OIDS 语法`);
  }
});

test('原生 HTTP 模块只用 Node 内置依赖，无 import 时监听或静态根目录', async () => {
  for (const path of filesUnder('labs/backend/01-node-http').filter((path) => path.endsWith('.mjs'))) {
    const result = await runNode(['--check', path]);
    assert.equal(result.code, 0, result.output);
  }
  for (const mode of ['starter', 'solution']) {
    const code = read(`labs/backend/01-node-http/${mode}/server.mjs`);
    for (const match of code.matchAll(/from\s*['"]([^'"]+)['"]/g)) assert.ok(match[1].startsWith('node:'), '原生实验不能引入 npm 框架');
    assert.equal(/\.listen\s*\(/.test(code), false, '模块 import 不应自动监听');
    assert.equal(/(?:from\s*|import\s*\()\s*['"][^'"]*solution/.test(code), false, '学员不能回退参考');
    assert.ok(code.includes('16 * 1024'));
  }
  const run = read('labs/backend/01-node-http/run.mjs');
  assert.ok(run.includes("process.argv[2] ?? 'starter'"));
  assert.ok(run.includes("'127.0.0.1'"));
  assert.equal(/readFile\([^)]*req\.url/.test(run), false);
});

test('独立原生 solution 通过十五条真实 HTTP 契约', async () => {
  const result = await runNode(['labs/backend/01-node-http/tests/server.contract.mjs'], { LAB_IMPLEMENTATION: 'solution' });
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /tests 15/);
  assert.match(result.output, /pass 15/);
});

test('原生初始 TODO 不悄悄变成参考绿色', async () => {
  const code = read('labs/backend/01-node-http/starter/server.mjs');
  if (!code.includes('TODO B1: implement request handling')) return; // 学员已真实实现时不阻止其继续学习。
  const result = await runNode(['labs/backend/01-node-http/tests/server.contract.mjs'], { LAB_IMPLEMENTATION: 'starter' });
  assert.notEqual(result.code, 0, '初始TODO不应自动通过');
  assert.match(result.output, /fail 15/);
  assert.match(result.output, /501 !== 200/);
});
