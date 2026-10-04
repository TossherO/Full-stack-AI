// Delivery checks, not learner completion or a substitute for a real browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const filesUnder = (directory) => fs.readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? filesUnder(path.join(directory, entry.name))
    : entry.isFile() ? [path.join(directory, entry.name)] : []);
const browserFiles = [path.join(root, 'labs/frontend'), path.join(root, 'resources/frontend/upstream-examples')]
  .flatMap(filesUnder);
const aliases = {
  smoke: 'labs/frontend/00-environment-smoke',
  'html-starter': 'labs/frontend/01-html-css/starter',
  'html-reference': 'labs/frontend/01-html-css/solution',
  'js-starter': 'labs/frontend/02-js-log-replayer/starter',
  'js-reference': 'labs/frontend/02-js-log-replayer/solution',
  examples: 'labs/frontend/examples',
  'mdn-events': 'resources/frontend/upstream-examples/mdn-events',
};

test('交付检查使用根 .nvmrc 指定的 Node', () => {
  assert.equal(process.version, fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim());
});

test('全部本地 ES 模块语法正确', () => {
  for (const file of browserFiles.filter((file) => /\.(mjs|js)$/.test(file))) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${path.relative(root, file)}: ${result.stderr}`);
  }
});

test('HTML资源存在，入口没有依赖远程脚本/样式', () => {
  for (const file of browserFiles.filter((file) => file.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/\b(src|href)\s*=\s*["']([^"']+)["']/g)) {
      const target = match[2];
      if (target.startsWith('#')) continue;
      assert.ok(!/^(https?:)?\/\//.test(target), `远程资源：${file}: ${target}`);
      const local = path.resolve(path.dirname(file), target.split(/[?#]/)[0]);
      assert.ok(fs.existsSync(local), `资源不存在：${path.relative(root, file)} → ${target}`);
    }
    const ids = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, `重复ID：${file}`);
    for (const match of html.matchAll(/<label\b[^>]*\bfor\s*=\s*["']([^"']+)["']/g)) {
      assert.ok(ids.includes(match[1]), `label未关联输入：${file}: ${match[1]}`);
    }
  }
});

test('MDN固定快照未被无意修改', () => {
  const hashes = {
    'random-color-addeventlistener.html': '9f360eba4fc06394f24ff8e6f12682646222dafcc5e1302bdc95df8f41c6cc05',
    'preventdefault-validation.html': 'c75ea3e74830d761e1dc9730930a0c15e025a0b16e277c5f670dff7482657b3b',
    LICENSE: '36ffd9dc085d529a7e60e1276d73ae5a030b020313e6c5408593a6ae2af39673',
  };
  for (const [file, hash] of Object.entries(hashes)) {
    const bytes = fs.readFileSync(path.join(root, aliases['mdn-events'], file));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), hash, file);
  }
});

test('启动器拒绝任意路径、特权端口和额外参数', () => {
  for (const args of [['../../'], ['smoke', '80'], ['smoke', 'bad'], ['smoke', '8000', 'extra']]) {
    const result = spawnSync('bash', [path.join(root, 'scripts/serve-frontend-lab.sh'), ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2, args.join(' '));
  }
});

test('启动器拒绝入口内链接和仓库内的祖先目录链接', () => {
  for (const kind of ['ancestor', 'inside']) {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'fullstack-ai-serve-test-'));
    try {
      fs.mkdirSync(path.join(temporary, 'scripts'));
      fs.copyFileSync(path.join(root, 'scripts/serve-frontend-lab.sh'), path.join(temporary, 'scripts/serve-frontend-lab.sh'));
      if (kind === 'ancestor') {
        fs.mkdirSync(path.join(temporary, 'temp/frontend/00-environment-smoke'), { recursive: true });
        fs.copyFileSync(path.join(root, aliases.smoke, 'index.html'), path.join(temporary, 'temp/frontend/00-environment-smoke/index.html'));
        fs.symlinkSync(path.join(temporary, 'temp'), path.join(temporary, 'labs'));
      } else {
        fs.mkdirSync(path.join(temporary, aliases.smoke), { recursive: true });
        fs.copyFileSync(path.join(root, aliases.smoke, 'index.html'), path.join(temporary, aliases.smoke, 'index.html'));
        fs.symlinkSync(path.join(temporary, 'scripts'), path.join(temporary, aliases.smoke, 'unsafe-link'));
      }
      const result = spawnSync('bash', [path.join(temporary, 'scripts/serve-frontend-lab.sh'), 'smoke'], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /符号链接/);
    } finally {
      // Only remove the isolated directory created by this test.
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
});

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function withServer(alias, callback) {
  const port = await freePort();
  const child = spawn('bash', [path.join(root, 'scripts/serve-frontend-lab.sh'), alias, String(port)], {
    cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  let startupError;
  child.on('error', (error) => { startupError = error; });
  child.stdout.on('data', (chunk) => { logs = (logs + chunk).slice(-4000); });
  child.stderr.on('data', (chunk) => { logs = (logs + chunk).slice(-4000); });
  const closed = new Promise((resolve) => child.once('close', resolve));
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (startupError) throw startupError;
      if (child.exitCode !== null) throw new Error(`服务提前退出：${logs}`);
      try {
        const response = await fetch(base, { signal: AbortSignal.timeout(1000) });
        await response.arrayBuffer();
        if (response.ok) { ready = true; break; }
      } catch { /* the owned child may still be starting */ }
      await wait(100);
    }
    assert.ok(ready, `${alias}启动超时：${logs}`);
    await callback(base);
  } finally {
    if (child.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    await Promise.race([closed, wait(2000)]);
  }
}

for (const [alias, relative] of Object.entries(aliases)) {
  test(`HTTP入口 ${alias}：本地资源可读，仓库与私人路径不可读`, { timeout: 30_000 }, async () => {
    await withServer(alias, async (base) => {
      const htmlResponse = await fetch(`${base}/index.html`);
      assert.equal(htmlResponse.status, 200);
      const html = await htmlResponse.text();
      for (const match of html.matchAll(/\b(src|href)\s*=\s*["']([^"']+)["']/g)) {
        if (match[2].startsWith('#')) continue;
        const response = await fetch(new URL(match[2], `${base}/index.html`));
        assert.equal(response.status, 200, `${alias}: ${match[2]}`);
        await response.arrayBuffer();
      }
      if (alias === 'smoke') {
        const response = await fetch(`${base}/health.json`);
        assert.equal(response.status, 200);
        assert.equal((await response.json()).ok, true);
      }
      if (alias.startsWith('js-')) {
        const response = await fetch(`${base}/fixtures/normal.json`);
        assert.equal(response.status, 200);
        const data = await response.json();
        assert.ok(Array.isArray(data) && data.length > 0);
        const moduleResponse = await fetch(`${base}/js/data.mjs`);
        assert.equal(moduleResponse.status, 200);
        assert.match(moduleResponse.headers.get('content-type'), /javascript|ecmascript/);
        await moduleResponse.arrayBuffer();
      }
      for (const denied of ['/docs/01-frontend.md', '/temp/%E7%A7%8B%E6%8B%9B%E7%AE%80%E5%8E%86.pdf', '/%2e%2e/temp/%E7%A7%8B%E6%8B%9B%E7%AE%80%E5%8E%86.pdf']) {
        const response = await fetch(base + denied, { method: 'HEAD' });
        assert.equal(response.status, 404, `${alias}未隔离路径：${denied}`);
      }
      assert.equal(fs.realpathSync(path.join(root, relative)), path.join(root, relative));
    });
  });
}
