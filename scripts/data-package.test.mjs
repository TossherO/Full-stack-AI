import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, resolve, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 制作方的只读交付回归：不连接PG/Redis，不启动服务，不导入业务运行器。
// 本文件不能证明学员通关、事务正确、故障恢复或真实Edge验收。
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const require = createRequire(resolve(root, 'projects/researchdesk/backend/package.json'));
// 固定TypeScript7提供纯JS scanner；不启动native编译器API或新增依赖。
const ts = require('typescript/unstable/ast');
const officialHosts = new Set(['www.postgresql.org', 'postgresql.org', 'node-postgres.com', 'redis.io', 'docs.bullmq.io', 'dev.mysql.com']);
const chapterPath = 'docs/03-data-and-concurrency.md';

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
  const directory = resolve(root, path);
  assert.ok(existsSync(directory), `缺少目录${path}`);
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(entry.name)) continue;
    const file = resolve(directory, entry.name);
    assert.equal(lstatSync(file).isSymbolicLink(), false, `学习包不能通过链接越界：${relative(root, file)}`);
    const rel = relative(root, file);
    if (entry.isDirectory()) files.push(...filesUnder(rel));
    else files.push(rel);
  }
  return files;
}

function scriptTokens(path) {
  const code = read(path);
  const scanner = ts.createScanner(true, ts.LanguageVariant.Standard, code);
  const result = [], templateBraces = [];
  // 有界循环避免未来scanner接口改变后出现无声无限等待。
  for (let index = 0; index <= code.length; index++) {
    let kind = scanner.scan();
    if (kind === ts.SyntaxKind.EndOfFile) return result;
    // scanner由解析器负责模板插值尾部的rescan；在此只维护嵌套花括号。
    if (kind === ts.SyntaxKind.CloseBraceToken && templateBraces.length && templateBraces.at(-1) === 0) {
      kind = scanner.reScanTemplateToken(false);
      if (kind === ts.SyntaxKind.TemplateTail) templateBraces.pop();
    } else if (templateBraces.length && kind === ts.SyntaxKind.OpenBraceToken) templateBraces[templateBraces.length - 1]++;
    else if (templateBraces.length && kind === ts.SyntaxKind.CloseBraceToken) templateBraces[templateBraces.length - 1]--;
    if (kind === ts.SyntaxKind.TemplateHead) templateBraces.push(0);
    const string = kind === ts.SyntaxKind.StringLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral;
    result.push({ kind, string, value: string ? scanner.getTokenValue() : scanner.getTokenText() });
  }
  assert.fail(`${path}词法扫描超过内容长度预算`);
  return result;
}

function importPaths(path) {
  const result = [], tokens = scriptTokens(path);
  for (let index = 0; index < tokens.length; index++) {
    const item = tokens[index], next = tokens[index + 1], argument = tokens[index + 2];
    if (['from','import'].includes(item.value) && next?.string) result.push(next.value);
    if (['import','require'].includes(item.value) && next?.value === '(' && argument?.string) result.push(argument.value);
  }
  return result;
}

function literalTexts(path) { return scriptTokens(path).filter((token) => token.string).map((token) => token.value); }

function sqlTokens(sql) {
  const withoutComments = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  return [...withoutComments.matchAll(/'(?:''|[^'])*'|[a-z_][a-z_0-9]*|\d+|:=|<=|>=|<>|[().,+<>=]/gi)].map((entry) => entry[0].toLowerCase());
}

function hasSequence(tokens, sequence) {
  return tokens.some((_, start) => sequence.every((token, index) => tokens[start + index] === token));
}

function tableBody(tokens, name) {
  const prefix = ['create', 'table', 'public', '.', name, '('];
  const offset = tokens.findIndex((_, start) => prefix.every((token, index) => tokens[start + index] === token));
  assert.notEqual(offset, -1, `缺少表${name}`);
  const result = []; let depth = 1;
  for (let index = offset + prefix.length; index < tokens.length && depth > 0; index++) {
    if (tokens[index] === '(') depth++;
    if (tokens[index] === ')') depth--;
    if (depth > 0) result.push(tokens[index]);
  }
  assert.equal(depth, 0, `${name}表定义未闭合`);
  return result;
}

test('Node固定版本与数据学习包核心入口存在', () => {
  assert.equal(process.version, read('.nvmrc').trim());
  for (const path of [chapterPath, 'docs/00-setup-and-method.md', 'docs/researchdesk.md', 'docs/sources.md', 'docs/verification.md',
    'environments/data/.env.example',
    'scripts/install-data-redis.sh', 'scripts/data-redis.sh', 'scripts/check-data-env.sh',
    'scripts/data-backup-restore.mjs', 'scripts/data-sql-labs.mjs',
    'projects/researchdesk/backend/src/data/router.ts', 'projects/researchdesk/backend/src/data/worker.ts',
    'projects/researchdesk/backend/src/data/dispatcher.ts', 'projects/researchdesk/frontend/src/data/client.ts']) {
    assert.ok(existsSync(resolve(root, path)), `缺少${path}`);
    assert.equal(lstatSync(resolve(root, path)).isSymbolicLink(), false);
  }
});

test('集中原创数据讲义具备机制、反例、实验、验收及官方校对来源', () => {
  const chapter = read(chapterPath);
  const titles = ['从资料与笔记预测SQL结果', '索引解决访问路径，游标解决遍历边界',
    '让冲突可复现，再用版本条件修复', '备份要能恢复，缓存要能丢弃', '把业务事实放PG，而不是放队列日志'];
  for (const title of titles) {
    const content = sectionByHeading(chapter, heading => heading.includes(title));
    const headings = content.split('\n').filter((line) => /^#{1,6} /.test(line));
    for (const topic of ['机制', '反例', '本地实验', '验收']) assert.ok(headings.some((line) => line.includes(topic)), `${title}缺少${topic}`);
    assert.ok(content.length > 600, `${title}不能只是外链目录`);
    assert.ok(content.includes('原创'), `${title}应说明原创范围`);
    const urls = [...content.matchAll(/https:\/\/[^\s)]+/g)].map((entry) => new URL(entry[0]));
    assert.ok(urls.some((url) => officialHosts.has(url.hostname)), `${title}缺少对应官方来源`);
  }
});

test('六个D0–D5任务存在，并把学员/参考/真实验收分开', () => {
  const chapter = read(chapterPath);
  const tasks = Array.from({ length: 6 }, (_, index) => sectionByHeading(chapter, heading => new RegExp(`D${index}[：:]`).test(heading)));
  for (const index of [1, 2, 3]) {
    const content = tasks[index];
    assert.ok(content.includes('starter') && content.includes('solution'), `D${index}缺少练习/参考边界`);
  }
  assert.ok(tasks[4].includes('test') && tasks[4].includes('恢复'));
  assert.ok(tasks[5].includes('fake') && tasks[5].includes('验收'));
});

test('原创说明的本地链接存在，Markdown围栏闭合', () => {
  const markdown = ['README.md', ...filesUnder('docs').filter((path) => extname(path) === '.md')];
  for (const path of markdown) {
    let fence;
    const withoutCode = read(path).split('\n').map((line) => {
      const match = line.match(/^\s*(`{3,}|~{3,})/);
      if (match) { if (!fence) fence = match[1][0]; else if (fence === match[1][0]) fence = undefined; return ''; }
      return fence ? '' : line;
    }).join('\n');
    assert.equal(fence, undefined, `${path}围栏未闭合`);
    for (const match of withoutCode.matchAll(/\[[^\]]+\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const href = match[1].replace(/^<|>$/g, '');
      if (/^(https?:|mailto:|#)/.test(href)) continue;
      const target = resolve(root, dirname(path), decodeURIComponent(href.split('#')[0]));
      assert.equal(relative(root, target).startsWith('..'), false, `${path}链接越出学习仓库：${href}`);
      // 单次原始JSON是明确标注的私有生成物，不要求干净clone携带.local。
      if (relative(root, target).startsWith('.local/')) {
        assert.ok(read(path).includes('私有'), `${path}须标明私有生成物`);
      } else assert.ok(existsSync(target), `${path}本地链接不存在：${href}`);
    }
  }
});

test('八个SQL合同具有独立starter/solution/expected，fixture限定TEMP', async () => {
  const folder = 'labs/data/01-sql-and-constraints';
  const expected = json(`${folder}/expected.json`);
  const names = Array.from({ length: 8 }, (_, index) => `Q${index + 1}`);
  assert.deepEqual(Object.keys(expected), names);
  for (const mode of ['starter', 'solution']) {
    const path = `${folder}/${mode}/queries.mjs`;
    const { queries } = await import(pathToFileURL(resolve(root, path)).href);
    assert.deepEqual(queries.map((item) => item.id), names);
    assert.ok(queries.every((item) => typeof item.sql === 'function' && Array.isArray(item.values)));
    if (mode === 'solution') for (const item of queries) assert.ok(/^SELECT\b/.test(item.sql()));
    // 学员自行完成后不阻止继续；只有明确仍为初始TODO时要求保持红色。
    if (mode === 'starter' && read(path).includes('TODO D1')) for (const item of queries) assert.throws(item.sql, /TODO/);
  }
  const tokens = sqlTokens(read(`${folder}/fixture.sql`));
  for (const name of ['lab_owners', 'lab_documents', 'lab_notes', 'lab_tags', 'lab_tasks']) assert.ok(hasSequence(tokens, ['create', 'temp', 'table', name]));
  assert.ok(read('labs/data/02-indexes-and-pagination/fixture.sql').includes('50000'));
});

test('全部learner/starter模块没有静态或动态导入参考答案', () => {
  const learnerFiles = ['projects/researchdesk/backend/src/learner', 'projects/researchdesk/backend/src/data/learner',
    'projects/researchdesk/frontend/src/data/learner', 'labs/data/01-sql-and-constraints/starter',
    'labs/data/03-transactions-and-concurrency/starter'].flatMap(filesUnder).filter((path) => /\.(?:mjs|ts|tsx)$/.test(path));
  learnerFiles.push('projects/researchdesk/frontend/src/data/learner-main.tsx');
  for (const path of learnerFiles) for (const imported of importPaths(path)) {
    assert.equal(imported.replaceAll('\\','/').split('/').some((segment) => /^(?:reference|solution)(?:[-.]|$)/.test(segment)), false, `${path}借用答案：${imported}`);
  }
});

test('数据启动/派发/消费/测试入口明确区分默认学员与参考', () => {
  const metadata = json('projects/researchdesk/backend/package.json');
  assert.equal(metadata.private, true); assert.equal(metadata.type, 'module');
  for (const name of ['dev:data', 'data:worker', 'data:dispatcher']) {
    assert.ok(typeof metadata.scripts[name] === 'string' && typeof metadata.scripts[`${name}:reference`] === 'string');
    assert.equal(metadata.scripts[name].split(/\s+/).includes('--reference'), false);
    assert.equal(metadata.scripts[`${name}:reference`].split(/\s+/).includes('--reference'), true);
  }
  assert.ok(metadata.scripts['dev:data'].split(/\s+/).includes('--data'));
  for (const mode of ['learner', 'reference']) assert.ok(metadata.scripts[`test:data:${mode}`].split(/\s+/).includes(`DATA_IMPLEMENTATION=${mode}`));
  const runtimeLiterals = literalTexts('projects/researchdesk/backend/src/data/infrastructure/runtime.ts');
  assert.ok(runtimeLiterals.includes('--reference') && runtimeLiterals.includes('learner') && runtimeLiterals.includes('reference'));
  assert.ok(!importPaths('projects/researchdesk/backend/src/data/infrastructure/processor.ts').some((item) => /^(?:openai|@anthropic|@langchain)/.test(item)));
  assert.equal(hasSequence(scriptTokens('projects/researchdesk/backend/src/data/infrastructure/processor.ts').map((token) => token.value), ['fetch','(']), false, 'fake处理器不应发网络请求');
  const frontendScripts = json('projects/researchdesk/frontend/package.json').scripts;
  assert.equal(frontendScripts['test:data'], 'npm run test:data:learner');
  assert.ok(frontendScripts['test:data:learner'].includes('vitest.data.learner.config.ts'));
  assert.ok(frontendScripts['test:data:reference'].includes('vitest.data.config.ts'));
});

test('两份上游只读摘录固定commit/依赖版本/许可证与SHA256', () => {
  const folder = 'resources/data/upstream', manifest = json(`${folder}/manifest.json`);
  const dependencies = json('projects/researchdesk/backend/package.json').dependencies;
  assert.equal(manifest.excerpts.length, 2);
  for (const entry of manifest.excerpts) {
    assert.match(entry.commit, /^[a-f0-9]{40}$/);
    assert.equal(dependencies[entry.package], entry.version);
    assert.ok(new URL(entry.sourceUrl).pathname.includes(entry.commit));
    assert.ok(new URL(entry.licenseUrl).pathname.includes(entry.commit));
    assert.equal(entry.license, 'MIT'); assert.ok(entry.modifications);
    for (const [path, hash] of [[entry.localPath, entry.sha256], [entry.licensePath, entry.licenseSha256]]) {
      assert.equal(path.startsWith('/') || path.split('/').includes('..'), false);
      assert.match(hash, /^[a-f0-9]{64}$/);
      assert.equal(createHash('sha256').update(readFileSync(resolve(root, folder, path))).digest('hex'), hash, `快照改变：${path}`);
    }
    assert.ok(read(`${folder}/${entry.licensePath}`).includes(entry.copyright));
  }
});

test('新两HTML与旧四HTML全部保留，构建入口和本地脚本完整', () => {
  const folder = 'projects/researchdesk/frontend';
  const entries = ['index.html', 'reference.html', 'integration.html', 'integration-reference.html', 'data.html', 'data-reference.html'];
  const viteHtml = literalTexts(`${folder}/vite.config.ts`).filter((text) => text.endsWith('.html'));
  for (const entry of entries) assert.ok(viteHtml.includes(entry), `旧数据/前端构建入口不能缺失：${entry}`);
  for (const entry of entries) {
    const content = read(`${folder}/${entry}`);
    for (const match of content.matchAll(/\b(?:src|href)\s*=\s*['"]([^'"]+)['"]/g)) {
      const target = match[1]; if (target.startsWith('#')) continue;
      assert.equal(/^(?:https?:)?\/\//.test(target), false, `${entry}不应依赖远程脚本`);
      assert.ok(existsSync(resolve(root, folder, target.replace(/^\//, '').split(/[?#]/)[0])), `${entry}本地资源缺失`);
    }
  }
  assert.ok(read(`${folder}/data.html`).includes('/src/data/learner-main.tsx'));
  assert.ok(read(`${folder}/data-reference.html`).includes('/src/data/reference-main.tsx'));
});

test('私有env/temp/.local不进入静态或浏览器源码边界', () => {
  const frontend = 'projects/researchdesk/frontend';
  const vite = scriptTokens(`${frontend}/vite.config.ts`).map((token) => token.value);
  const offset = vite.findIndex((_, index) => vite[index] === 'fs' && vite[index + 1] === ':' && vite[index + 2] === '{');
  assert.notEqual(offset, -1, 'Vite需要显式fs边界');
  let depth = 1; const fsTokens = [];
  for (let index = offset + 3; index < vite.length && depth > 0; index++) {
    if (vite[index] === '{') depth++; if (vite[index] === '}') depth--;
    if (depth > 0) fsTokens.push(vite[index]);
  }
  assert.ok(hasSequence(fsTokens, ['strict',':','true']));
  assert.ok(hasSequence(fsTokens, ['allow',':','[','projectRoot',']']));
  assert.ok(hasSequence(vite, ['root',':','projectRoot']));
  assert.ok(hasSequence(vite, ['new','URL','(','.',',','import','.','meta','.','url',')']), 'Vite projectRoot必须解析自身项目目录');
  for (const path of filesUnder(`${frontend}/src`).filter((item) => /\.(?:ts|tsx|js|mjs)$/.test(item))) {
    for (const imported of importPaths(path)) {
      assert.equal(imported.split('/').some((segment) => ['temp', '.local', 'environments'].includes(segment) || segment.startsWith('.env')), false, `${path}导入私有目录`);
      if (imported.startsWith('.')) assert.equal(relative(resolve(root, frontend), resolve(root, dirname(path), imported)).startsWith('..'), false, `${path}越出前端目录`);
    }
    for (const value of literalTexts(path)) assert.ok(!['DATABASE_URL','MIGRATION_DATABASE_URL','CACHE_URL','QUEUE_URL','SESSION_SECRET'].includes(value), `${path}不应读取服务端私有配置`);
  }
  if (existsSync(resolve(root, `${frontend}/public`))) for (const path of filesUnder(`${frontend}/public`)) {
    const segments = path.split('/');
    assert.ok(!segments.some((segment) => ['temp','.local'].includes(segment) || segment.startsWith('.env')) && !path.endsWith('.pdf'), `公开目录含私有材料：${path}`);
  }
  for (const server of ['projects/researchdesk/backend/src/server.ts', 'projects/researchdesk/backend/src/app.ts']) {
    assert.equal(hasSequence(scriptTokens(server).map((token) => token.value), ['.','static','(']), false, '业务服务不应提供仓库静态根目录');
  }
  const ignore = read('.gitignore').split('\n');
  for (const path of ['temp/', '.local/', '.env', '.env.*']) assert.ok(ignore.includes(path));
});

test('历史迁移SHA不变，追加迁移具有版本/快照/幂等/租约fencing机制', () => {
  const folder = 'projects/researchdesk/backend/migrations';
  const hashes = { '0001_business.sql': 'f347902f18bdb293f0887f43f1edd379eaa05c80e308613b89973ea4e81fa242',
    '0002_sessions.sql': '2c8fa8cace9071c6f1ea70f35f9b7472449c3dc04b56e1b1218cd4a20db0d4e9' };
  for (const [file, hash] of Object.entries(hashes)) assert.equal(createHash('sha256').update(readFileSync(resolve(root, folder, file))).digest('hex'), hash, `不允许改历史迁移：${file}`);
  const tokens = sqlTokens(read(`${folder}/0003_data_tasks.sql`));
  for (const table of ['documents','notes']) assert.ok(hasSequence(tokens, ['alter','table','public','.',table,'add','column','version']));
  assert.ok(hasSequence(tokens, ['new','.','version',':=','old','.','version','+','1']));
  assert.ok(hasSequence(tokens, ['create','trigger','processing_snapshot','before','update','on','public','.','processing_tasks']));
  const tasks = tableBody(tokens, 'processing_tasks'), requests = tableBody(tokens, 'data_requests'), results = tableBody(tokens, 'processing_results');
  for (const field of ['document_version','input_text','input_sha256','dispatch_generation','dispatch_token','dispatch_lease_at','execution_token','execution_lease_at','attempt','max_attempts']) assert.ok(tasks.includes(field), `任务缺${field}`);
  assert.ok(hasSequence(tasks, ['unique','(','owner_id',',','document_id',',','document_version',',','operation',',','processor_version',')']));
  assert.ok(hasSequence(tasks, ['foreign','key','(','document_id',',','owner_id',')','references','public','.','documents']));
  assert.ok(hasSequence(tasks, ['check','(','attempt','between','0','and','max_attempts',')']));
  assert.ok(hasSequence(requests, ['primary','key','(','owner_id',',','scope',',','request_key',')']));
  assert.ok(requests.includes('request_hash'));
  assert.ok(hasSequence(results, ['task_id','uuid','primary','key']));
  assert.ok(hasSequence(tokens, ['is','distinct','from']), '快照更新需要实际比较机制');
  assert.equal(tokens.includes('cascade'), false, '不可用CASCADE隐藏资料关联');
});

test('data OpenAPI独立命名空间、严格版本DTO、有界幂等与旧合同兼容', () => {
  const data = json('projects/researchdesk/backend/openapi-data.json'), old = json('projects/researchdesk/backend/openapi.json');
  assert.ok(/^3\./.test(data.openapi));
  for (const path of ['/api/data/v1/documents','/api/data/v1/documents/{id}','/api/data/v1/notes/{id}',
    '/api/data/v1/imports','/api/data/v1/documents/{id}/tasks','/api/data/v1/tasks/{id}',
    '/api/data/v1/tasks/{id}/result','/api/data/v1/tasks/{id}/retry']) assert.ok(data.paths[path], `缺少数据契约${path}`);
  assert.ok(Object.keys(data.paths).every((path) => path.startsWith('/api/data/v1/')));
  assert.ok(old.paths['/api/documents'] && old.paths['/api/auth/login']);
  const schemas = Object.values(data.components.schemas);
  assert.ok(schemas.some((schema) => schema.properties?.version?.minimum === 1 && schema.additionalProperties === false));
  assert.ok(schemas.some((schema) => schema.properties?.expectedVersion?.minimum === 1 && schema.required?.includes('expectedVersion')));
  const parameters = Object.values(data.paths).flatMap((path) => Object.values(path)).flatMap((operation) => operation.parameters ?? []);
  assert.ok(parameters.some((parameter) => parameter.name === 'Idempotency-Key' && parameter.in === 'header'
    && parameter.required === true && (parameter.schema?.pattern === '^[A-Za-z0-9_-]{8,80}$'
      || (parameter.schema?.minLength >= 8 && parameter.schema?.maxLength <= 80))));
});
