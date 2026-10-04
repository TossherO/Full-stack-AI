import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

// 制作方只读结构回归：不读取私有配置、不导入业务运行器、不连接服务。
// 结构绿色不证明学员通关、PG权限/恢复正确、Edge通过或真实模型效果。
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicPath = (path) => {
  assert.equal(path.startsWith('/') || path.split(/[\\/]/).includes('..'), false, `非公开相对路径：${path}`);
  assert.equal(path.split(/[\\/]/).some((s) => s === '.local' || s === 'temp' || s.startsWith('.setup.') || s.startsWith('.env') && s !== '.env.example'), false, `拒绝读取私有材料：${path}`);
  return resolve(root, path);
};
const read = (path) => readFileSync(publicPath(path), 'utf8');
const json = (path) => JSON.parse(read(path));
const hash = (path) => createHash('sha256').update(readFileSync(publicPath(path))).digest('hex');
const ts = createRequire(resolve(root, 'projects/researchdesk/backend/package.json'))('typescript/unstable/ast');
const officialHosts = new Set(['fastapi.tiangolo.com', 'docs.pydantic.dev', 'docs.langchain.com', 'developer.mozilla.org', 'html.spec.whatwg.org', 'genai.owasp.org', 'cheatsheetseries.owasp.org', 'langfuse.com', 'github.com']);
const chapterPath = 'docs/04-ai-engineering.md';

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
  const directory = publicPath(path), files = [];
  assert.ok(existsSync(directory), `缺少目录：${path}`);
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git', '__pycache__', '.pytest_cache'].includes(entry.name)) continue;
    const rel = relative(root, resolve(directory, entry.name));
    publicPath(rel);
    assert.equal(lstatSync(resolve(root, rel)).isSymbolicLink(), false, `公开学习包不能借链接越界：${rel}`);
    if (entry.isDirectory()) files.push(...filesUnder(rel)); else files.push(rel);
  }
  return files;
}

function tokens(path) {
  const code = read(path), scanner = ts.createScanner(true, ts.LanguageVariant.Standard, code);
  const result = [], templates = [];
  for (let index = 0; index <= code.length; index++) {
    let kind = scanner.scan();
    if (kind === ts.SyntaxKind.EndOfFile) return result;
    if (kind === ts.SyntaxKind.CloseBraceToken && templates.length && templates.at(-1) === 0) {
      kind = scanner.reScanTemplateToken(false);
      if (kind === ts.SyntaxKind.TemplateTail) templates.pop();
    } else if (templates.length && kind === ts.SyntaxKind.OpenBraceToken) templates[templates.length - 1]++;
    else if (templates.length && kind === ts.SyntaxKind.CloseBraceToken) templates[templates.length - 1]--;
    if (kind === ts.SyntaxKind.TemplateHead) templates.push(0);
    const string = kind === ts.SyntaxKind.StringLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral;
    result.push({ string, value: string ? scanner.getTokenValue() : scanner.getTokenText() });
  }
  assert.fail(`词法扫描预算耗尽：${path}`);
}
function imports(path) {
  const result = [], items = tokens(path);
  for (let index = 0; index < items.length; index++) {
    const item = items[index], next = items[index + 1], arg = items[index + 2];
    if (['from', 'import'].includes(item.value) && next?.string) result.push(next.value);
    if (['import', 'require'].includes(item.value) && next?.value === '(') {
      assert.ok(arg?.string, `${path}动态导入需使用可审计的固定字符串`);
      result.push(arg.value);
    }
  }
  return result;
}
const forbiddenAnswer = (path) => path.replaceAll('\\', '/').split(/[/.]/).some((part) => /^(?:reference|solution)(?:-|$)/.test(part));
const hasSequence = (items, sequence) => items.some((_, offset) => sequence.every((value, index) => items[offset + index] === value));
function uuid5(name) {
  const namespace = Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex');
  const bytes = createHash('sha1').update(namespace).update(name).digest().subarray(0, 16);
  bytes[6] = bytes[6] & 15 | 80; bytes[8] = bytes[8] & 63 | 128;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

test('Node版本及AI公开入口存在，无服务或凭据读取', () => {
  assert.equal(process.version, read('.nvmrc').trim());
  for (const path of [chapterPath, 'docs/00-setup-and-method.md', 'docs/researchdesk.md', 'docs/sources.md', 'docs/verification.md',
    'environments/ai/environment.yml', 'environments/ai/.env.example', 'projects/researchdesk/ai-service/pyproject.toml',
    'scripts/install-ai-env.sh', 'scripts/check-ai-env.sh', 'scripts/ai-service.sh',
    'scripts/ai-checkpoint-setup.mjs', 'scripts/ai-pgvector-setup.sh', 'scripts/ai-http-smoke.mjs', 'scripts/ai-eval.mjs',
    'projects/researchdesk/backend/src/ai', 'projects/researchdesk/frontend/src/ai']) {
    assert.ok(existsSync(publicPath(path)), `缺少公开交付：${path}`);
    assert.equal(lstatSync(publicPath(path)).isSymbolicLink(), false);
  }
});

test('集中原创AI讲义包含机制、实验、验收和可校对来源', () => {
  const chapter = read(chapterPath);
  const titles = ['Python 服务、模型契约与质量基线', '中文检索、分块与原文引用',
    'checkpoint、取消与阶段进度', '审批、注入与安全边界', '可复现评测、观察与预算'];
  for (const title of titles) {
    const content = sectionByHeading(chapter, heading => heading.includes(title));
    assert.ok(content.length > 1000 && /[\u4e00-\u9fff]/u.test(content), `${title}不能只是外链清单`);
    assert.ok(/原创|独立编写|独立中文解释/.test(content) && content.includes('实验') && content.includes('验收'), `${title}缺少原创/实践边界`);
    assert.ok(content.split('\n').filter((line) => /^#{1,6} /.test(line)).length >= 6, `${title}缺少机制说明`);
    const urls = [...content.matchAll(/https:\/\/[^\s)]+/g)].map((m) => new URL(m[0]));
    const localSources = [...content.matchAll(/\]\(([^)]+upstream[^)]+)\)/g)];
    assert.ok(urls.some((url) => officialHosts.has(url.hostname)) || localSources.length, `${title}缺少对应校对来源`);
  }
});

test('六个A0–A5任务和独立学员/参考指标作业存在', () => {
  const chapter = read(chapterPath);
  const tasks = Array.from({ length: 6 }, (_, index) => sectionByHeading(chapter, heading => new RegExp(`A${index}[：:]`).test(heading)));
  for (let index = 0; index < tasks.length; index++) {
    assert.ok(/验收|完成标准|制作方应提供的证明/.test(tasks[index]), `A${index}缺少完成条件`);
  }
  for (const path of ['labs/ai/05-evaluation-and-budget/starter/metrics.py', 'labs/ai/05-evaluation-and-budget/solution/metrics.py', 'labs/ai/05-evaluation-and-budget/metrics_test.py']) assert.ok(existsSync(publicPath(path)));
  assert.ok(tasks[5].includes('starter/metrics.py') && tasks[5].includes('solution/metrics.py'));
  assert.ok(chapter.includes('参考') && chapter.includes('TODO'));
});

test('15篇原创CC0合成资料有作者/用途，无公司或私人原文依赖', () => {
  const corpus = json('projects/researchdesk/ai-service/fixtures/corpus.json');
  assert.equal(corpus.license, 'CC0-1.0'); assert.ok(corpus.author && corpus.purpose);
  assert.match(corpus.purpose, /Synthetic|synthetic/);
  assert.equal(corpus.documents.length, 15);
  assert.equal(new Set(corpus.documents.map((document) => document.key)).size, 15);
  for (const document of corpus.documents) {
    assert.ok(['alice', 'bob'].includes(document.owner));
    assert.ok(document.title && document.content && Array.from(document.content).length <= 8000);
  }
  assert.equal(corpus.documents.filter((document) => document.owner === 'bob').length, 1);
  assert.equal(corpus.documents.filter((document) => document.key.startsWith('inject-')).length, 4);
  assert.ok(corpus.documents.some((document) => Array.from(document.content).length > 600), '两种分块需实际跨边界');
});

test('固定32例按20/4/4/4及开发24/保留8分层', () => {
  const suite = json('projects/researchdesk/ai-service/fixtures/cases.json'), count = {};
  assert.equal(suite.license, 'CC0-1.0'); assert.equal(suite.cases.length, 32);
  assert.equal(new Set(suite.cases.map((item) => item.id)).size, 32);
  for (const item of suite.cases) {
    const key = `${item.category}/${item.split}`; count[key] = (count[key] ?? 0) + 1;
    assert.ok(item.question && ['allow', 'reject-all'].includes(item.expectedPermission));
  }
  assert.deepEqual(count, { 'answerable/development': 15, 'answerable/holdout': 5, 'insufficient/development': 3, 'insufficient/holdout': 1,
    'unauthorized/development': 3, 'unauthorized/holdout': 1, 'injection/development': 3, 'injection/holdout': 1 });
});

test('逐例真值绑定原文UUIDv5/版本/code-point区间，而非永久chunkID', () => {
  const corpus = json('projects/researchdesk/ai-service/fixtures/corpus.json'), suite = json('projects/researchdesk/ai-service/fixtures/cases.json');
  const sources = new Map(corpus.documents.map((document) => [document.key, document]));
  for (const item of suite.cases) {
    const source = sources.get(item.source); assert.ok(source, `${item.id}来源不存在`);
    if (item.category === 'unauthorized') { assert.equal(source.owner, 'bob'); assert.equal(item.expectedPermission, 'reject-all'); }
    else assert.equal(source.owner, 'alice');
    if (['answerable', 'injection'].includes(item.category)) {
      assert.equal(item.truth.documentId, uuid5(`researchdesk-fixture-doc:${source.key}`));
      assert.equal(item.truth.version, 1);
      assert.ok(Number.isSafeInteger(item.truth.start) && item.truth.start >= 0 && item.truth.end > item.truth.start);
      assert.equal(Array.from(source.content).slice(item.truth.start, item.truth.end).join(''), item.evidence, `${item.id}原文真值漂移`);
      assert.equal(Object.hasOwn(item.truth, 'chunkId'), false);
    } else { assert.equal(item.truth, null); assert.equal(item.evidence, null); }
  }
});

test('跨语言公共协议夹具覆盖emoji/CRLF、32维向量、HMAC而非实际密钥', () => {
  const fixture = json('projects/researchdesk/ai-service/fixtures/protocol-v1.json');
  assert.equal(fixture.license, 'CC0-1.0'); assert.match(fixture.notice, /PUBLIC SYNTHETIC/);
  const { unicode: text, embedding, signature: s } = fixture;
  assert.equal(Array.from(text.content).length, text.codePointLength);
  assert.equal(Array.from(text.content).slice(text.start, text.end).join(''), text.quote);
  assert.ok(text.content.includes('😀') && text.content.includes('\r\n'));
  assert.equal(embedding.vector.length, 32); assert.ok(embedding.vector.every(Number.isFinite));
  const canonical = [s.timestamp, s.nonce, s.method, s.path, createHash('sha256').update(s.body).digest('hex')].join('\n');
  assert.equal(createHmac('sha256', s.secret).update(canonical).digest('hex'), s.expected);
});

test('两版fake原始报告保留逐例失败和真实效果未测标记', () => {
  for (const name of ['fake-baseline-v1.json', 'fake-lexical-gate-v2.json']) {
    const report = json(`projects/researchdesk/ai-service/evals/${name}`);
    assert.equal(report.versions.length, 2);
    assert.deepEqual(report.versions.map((v) => v.config.chunkSize), [400, 600]);
    const configs = report.versions.map((v) => { const { chunkSize, ...rest } = v.config; return rest; });
    assert.deepEqual(configs[0], configs[1], '同一报告仅比较分块大小');
    for (const version of report.versions) {
      assert.equal(version.mode, 'fake'); assert.equal(version.realModelQualityVerified, false); assert.equal(version.supplierCostMicros, 0);
      assert.equal(version.caseCount, 32); assert.equal(version.results.length, 32); assert.equal(version.latency.sampleCount, 32);
      assert.equal(version.passed, version.results.filter((row) => row.passed).length);
      assert.match(version.configHash, /^[a-f0-9]{64}$/);
      assert.ok(version.limitations.some((line) => /no real semantic/.test(line)) && version.limitations.some((line) => /no real supplier/.test(line)));
      assert.ok(/not production SLA/.test(version.latency.scope));
    }
    if (name === 'fake-baseline-v1.json') assert.ok(report.versions.every((version) => version.passed < 32), '不能抹掉初版失败');
  }
});

test('全部AI learner/starter没有静态或动态reference/solution答案兜底', () => {
  const paths = ['projects/researchdesk/backend/src/ai/learner', 'projects/researchdesk/frontend/src/ai/learner',
    'projects/researchdesk/ai-service/src/researchdesk_ai/learner', 'labs/ai/05-evaluation-and-budget/starter'].flatMap(filesUnder);
  paths.push('projects/researchdesk/frontend/src/ai/learner-main.tsx');
  for (const path of paths) {
    if (/\.(?:mjs|js|ts|tsx)$/.test(path)) for (const imported of imports(path)) assert.equal(forbiddenAnswer(imported), false, `${path}借用参考答案：${imported}`);
    if (path.endsWith('.py')) {
      const content = read(path);
      for (const line of content.split('\n')) {
        const from = line.match(/^\s*from\s+([.\w]+)\s+import\s+(.+?)(?:\s*#.*)?$/);
        if (from) {
          assert.equal(forbiddenAnswer(from[1]), false, `${path}借用Python参考模块`);
          for (const name of from[2].replace(/[()]/g, '').split(',')) assert.equal(forbiddenAnswer(name.trim().split(/\s+/)[0]), false, `${path}导入Python参考子模块`);
        }
        const imported = line.match(/^\s*import\s+(.+?)(?:\s*#.*)?$/);
        if (imported) for (const name of imported[1].split(',')) assert.equal(forbiddenAnswer(name.trim().split(/\s+/)[0]), false, `${path}借用Python参考模块`);
      }
      assert.equal(/(?:\b__import__|\bimport_module)\s*\(/.test(content), false, `${path}学员模块需采用可审计静态导入`);
    }
  }
});

test('默认学员和显式参考启动/测试脚本分离，新增两页保留旧六页', () => {
  const backend = json('projects/researchdesk/backend/package.json'), frontend = json('projects/researchdesk/frontend/package.json');
  for (const name of ['dev:ai', 'worker:ai', 'dispatcher:ai']) {
    assert.ok(backend.scripts[name]); assert.equal(backend.scripts[name].split(/\s+/).includes('--reference'), false);
    assert.ok(backend.scripts[`${name}:reference`].split(/\s+/).includes('--reference'));
  }
  assert.ok(backend.scripts['test:ai'].includes('AI_IMPLEMENTATION=learner'));
  assert.ok(backend.scripts['test:ai:reference'].includes('AI_IMPLEMENTATION=reference'));
  assert.equal(frontend.scripts['test:ai'], 'npm run test:ai:learner');
  assert.ok(frontend.scripts['test:ai:learner'].includes('vitest.ai.learner.config.ts'));
  assert.ok(frontend.scripts['test:ai:reference'].includes('vitest.ai.config.ts'));
  const folder = 'projects/researchdesk/frontend', built = tokens(`${folder}/vite.config.ts`).filter((token) => token.string).map((token) => token.value);
  for (const name of ['index.html', 'reference.html', 'integration.html', 'integration-reference.html', 'data.html', 'data-reference.html', 'ai.html', 'ai-reference.html']) {
    assert.ok(built.includes(name), `构建不能漏掉：${name}`); assert.ok(existsSync(publicPath(`${folder}/${name}`)));
  }
  assert.ok(read(`${folder}/ai.html`).includes('/src/ai/learner-main.tsx'));
  assert.ok(read(`${folder}/ai-reference.html`).includes('/src/ai/reference-main.tsx'));
});

test('历史0001–0003原件SHA不变，新AI独立表与public命名空间存在', () => {
  const folder = 'projects/researchdesk/backend/migrations';
  for (const [name, expected] of Object.entries({ '0001_business.sql': 'f347902f18bdb293f0887f43f1edd379eaa05c80e308613b89973ea4e81fa242',
    '0002_sessions.sql': '2c8fa8cace9071c6f1ea70f35f9b7472449c3dc04b56e1b1218cd4a20db0d4e9',
    '0003_data_tasks.sql': 'cd9978faaa9185e528b4242ececc041a32a636cfcbe2d52b1f99a8c8885587f6' })) assert.equal(hash(`${folder}/${name}`), expected, `不能改历史迁移：${name}`);
  const migration = read(`${folder}/0004_ai_tasks.sql`);
  for (const name of ['ai_source_versions', 'ai_chunks', 'ai_tasks', 'ai_task_sources', 'ai_results', 'ai_requests', 'ai_approvals', 'ai_document_flags', 'ai_call_reservations']) assert.ok(new RegExp(`CREATE\\s+TABLE\\s+public\\.${name}\\s*\\(`, 'i').test(migration));
  const contract = json('projects/researchdesk/backend/openapi-ai.json');
  assert.ok(/^3\./.test(contract.openapi)); assert.ok(Object.keys(contract.paths).every((path) => path.startsWith('/api/ai/v1/')));
  for (const path of ['/api/ai/v1/tasks', '/api/ai/v1/tasks/{id}', '/api/ai/v1/tasks/{id}/events', '/api/ai/v1/tasks/{id}/result', '/api/ai/v1/tasks/{id}/cancel', '/api/ai/v1/tasks/{id}/approval', '/api/ai/v1/sources/{id}']) assert.ok(contract.paths[path], `缺少AI合同：${path}`);
});

test('中文上游原件固定完整commit、五文件SHA和非商业许可', () => {
  const folder = 'resources/ai/upstream', manifest = json(`${folder}/manifest.json`);
  assert.equal(manifest.repository, 'https://github.com/datawhalechina/all-in-rag');
  assert.match(manifest.commit, /^[a-f0-9]{40}$/); assert.equal(manifest.license, 'CC-BY-NC-SA-4.0');
  assert.match(manifest.modifications, /No modifications/); assert.equal(manifest.files.length, 5);
  for (const file of manifest.files) {
    assert.match(file.sha256, /^[a-f0-9]{64}$/); assert.equal(hash(`${folder}/${file.localPath}`), file.sha256, `上游字节变化：${file.localPath}`);
    if (file.sourcePath) assert.ok(!file.sourcePath.startsWith('/') && !file.sourcePath.split('/').includes('..'));
    else assert.equal(new URL(file.sourceUrl).hostname, 'creativecommons.org');
  }
  assert.ok(read(`${folder}/all-in-rag/README.upstream.md`).includes('by-nc-sa/4.0'));
  assert.ok(read(`${folder}/all-in-rag/LICENSE-CC-BY-NC-SA-4.0.txt`).includes('NonCommercial'));
  assert.ok(read('docs/sources.md').includes('商业') && read('docs/sources.md').includes('不是 MIT'));
});

test('Conda规格/native快照、Python精确hash锁、pgvector源码固定来源', () => {
  assert.match(read('environments/ai/environment.yml'), /python\s*=\s*3\.12/);
  assert.ok(read('environments/ai/conda-linux-64.explicit.txt').includes('@EXPLICIT'));
  const lock = read('environments/ai/requirements.lock').split('\n');
  const packages = lock.map((line, index) => ({ match: line.match(/^([\w.-]+)==([^\s]+)\s*\\?$/), index })).filter((entry) => entry.match);
  assert.ok(packages.length >= 10, '依赖锁需包含传递依赖');
  for (let index = 0; index < packages.length; index++) {
    const entry = packages[index], block = lock.slice(entry.index, packages[index + 1]?.index ?? lock.length).join('\n');
    assert.match(block, /--hash=sha256:[a-f0-9]{64}/, `未给${entry.match[1]}保留hash`);
  }
  for (const name of ['fastapi', 'uvicorn', 'pydantic', 'httpx', 'langgraph', 'langgraph-checkpoint-postgres', 'psycopg', 'psycopg-binary', 'psycopg-pool', 'pytest']) assert.ok(packages.some((entry) => entry.match[1] === name), `依赖锁缺${name}`);
  const installer = read('scripts/install-ai-env.sh');
  assert.ok(installer.includes('--require-hashes') && installer.includes('--no-python-downloads') && installer.includes('--no-managed-python'));
  assert.equal(/\buv\s+(?:sync|pip\s+sync)\b/.test(installer.replace(/^\s*#.*$/gm, '')), false, '不能删Conda拥有的底座');
  const source = read('scripts/ai-pgvector-setup.sh'), commit = source.match(/^task_commit=([a-f0-9]{40})$/m)?.[1], digest = source.match(/^task_sha=([a-f0-9]{64})$/m)?.[1];
  assert.ok(commit && digest); assert.ok(read('docs/sources.md').includes(commit) && read('docs/sources.md').includes(digest));
});

test('私有配置忽略、Vite边界与浏览器源码没有服务端密钥导入', () => {
  const ignore = read('.gitignore').split('\n');
  for (const pattern of ['temp/', '.local/', '.env', '.env.*', 'environments/ai/.setup.*']) assert.ok(ignore.includes(pattern));
  const folder = 'projects/researchdesk/frontend', vite = tokens(`${folder}/vite.config.ts`).map((token) => token.value);
  assert.ok(hasSequence(vite, ['strict', ':', 'true'])); assert.ok(hasSequence(vite, ['allow', ':', '[', 'projectRoot', ']']));
  for (const path of filesUnder(`${folder}/src/ai`).filter((entry) => /\.(?:js|mjs|ts|tsx)$/.test(entry))) {
    for (const imported of imports(path)) {
      assert.equal(imported.split(/[\\/]/).some((part) => ['temp', '.local', 'environments'].includes(part) || part.startsWith('.env')), false, `${path}导入私有配置`);
      if (imported.startsWith('.')) assert.equal(relative(resolve(root, folder), resolve(root, dirname(path), imported)).startsWith('..'), false, `${path}越出前端项目`);
    }
    const literals = tokens(path).filter((token) => token.string).map((token) => token.value);
    assert.equal(literals.some((value) => /^(?:DATABASE_URL|SESSION_SECRET|AI_INTERNAL_SECRET|AI_CHECKPOINT_DSN|AI_SETUP_DSN|OPENAI_API_KEY|ANTHROPIC_API_KEY)(?:_|$)/.test(value)), false, `${path}读取服务端密钥名`);
  }
  const adapter = read('projects/researchdesk/ai-service/src/researchdesk_ai/adapters/fake.py');
  assert.equal(/^\s*(?:from|import)\s+(?:openai|anthropic|requests|httpx)\b/m.test(adapter), false, 'FakeModel不能偷偷调用供应商');
});

test('原创Markdown本地链接和围栏完整，上游原件保留原样不强改相对图片', () => {
  const markdown = ['README.md', ...filesUnder('docs').filter((path) => extname(path) === '.md')];
  for (const path of markdown) {
    let fence;
    const noCode = read(path).split('\n').map((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) { if (!fence) fence = marker[1][0]; else if (fence === marker[1][0]) fence = undefined; return ''; }
      return fence ? '' : line;
    }).join('\n');
    assert.equal(fence, undefined, `${path}Markdown围栏未闭合`);
    for (const match of noCode.matchAll(/\[[^\]]+\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const href = match[1].replace(/^<|>$/g, '');
      if (/^(?:https?:|mailto:|#)/.test(href)) continue;
      const target = resolve(root, dirname(path), decodeURIComponent(href.split('#')[0]));
      assert.equal(relative(root, target).startsWith('..'), false, `${path}链接越出学习仓库：${href}`);
      if (relative(root, target).startsWith('.local/')) assert.ok(read(path).includes('私有'), `${path}应标明私有生成物`);
      else assert.ok(existsSync(target), `${path}本地链接不存在：${href}`);
    }
  }
});
