// Small, explicit Windows UNC/cache probe. No download, full app install, service,
// old cache copy or failed-workspace write. Each invocation owns a new marked tree.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, lstatSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sha, safePath, windowsNpmArchives, verifyWindowsNpmArchive } from '../tools/rebuild-lib.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = Object.fromEntries(process.argv.slice(2).map(arg => { const i = arg.indexOf('='); assert.ok(i > 2); return [arg.slice(2, i), arg.slice(i + 1)]; }));
assert.deepEqual(Object.keys(args).sort(), ['mode', 'workspace']);
assert.ok(['relative', 'cacache', 'full'].includes(args.mode));
assert.match(args.workspace, /^\/tmp\/rd-capstone-[A-Za-z0-9]{6}$/);
safePath(args.workspace, '/tmp', { existing: true });
assert.equal(lstatSync(args.workspace).uid, process.getuid());
const runtime = resolve(args.workspace, '.local/ops/windows-node/node-v24.21.0-win-x64');
const node = safePath(resolve(runtime, 'node.exe'), args.workspace, { existing: true });
assert.equal(sha(readFileSync(node)), 'ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32');
const lockBytes = readFileSync(resolve(repo, 'projects/researchdesk/e2e/package-lock.json'));
const originalLock = JSON.parse(lockBytes), locked = windowsNpmArchives(lockBytes, sha(lockBytes));
const selected = args.mode === 'full' ? locked.selected : [locked.selected.find(p => p.name === 'undici-types')];
assert.ok(selected.every(Boolean));
const directory = mkdtempSync('/tmp/rd-capstone-unc-probe-');
writeFileSync(resolve(directory, '.project'), 'fullstack-ai/researchdesk/capstone/windows-cache-probe/v1\n', { flag: 'wx', mode: 0o600 });
// Keep Node's package-scope lookup inside our own UNC helper directory rather
// than probing the unsupported \\wsl.localhost\package.json parent share.
writeFileSync(resolve(directory, 'package.json'), '{"private":true,"type":"commonjs"}\n', { flag: 'wx', mode: 0o600 });
for (const name of ['cache/npm', 'tmp', 'appdata', 'localappdata', 'client', 'tgz']) mkdirSync(resolve(directory, name), { recursive: true, mode: 0o700 });
writeFileSync(resolve(directory, '.npmrc'), 'offline=true\nstrict-ssl=true\nupdate-notifier=false\naudit=false\nfund=false\n', { flag: 'wx', mode: 0o600 });
writeFileSync(resolve(directory, '.globalnpmrc'), '', { flag: 'wx', mode: 0o600 });
const archives = selected.map(row => {
  const archiveBytes = readFileSync(safePath(resolve(args.workspace, '.local/capstone/windows-tgz', row.file), args.workspace, { existing: true }));
  const receipt = verifyWindowsNpmArchive(archiveBytes, row), relativePath = 'tgz/' + row.file;
  writeFileSync(resolve(directory, relativePath), archiveBytes, { flag: 'wx', mode: 0o600 });
  return { ...row, ...receipt, relativePath };
});
const row = archives[0];
if (args.mode === 'relative') writeFileSync(resolve(directory, 'input.tgz'), readFileSync(resolve(directory, row.relativePath)), { flag: 'wx', mode: 0o600 });
const pkg = { name: 'capstone-offline-cache-probe', version: '0.0.0', private: true, dependencies: { 'undici-types': row.version } };
const lock = { name: pkg.name, version: pkg.version, lockfileVersion: 3, requires: true, packages: { '': { name: pkg.name, version: pkg.version, dependencies: pkg.dependencies }, 'node_modules/undici-types': originalLock.packages['node_modules/undici-types'] } };
if (args.mode === 'full') {
  writeFileSync(resolve(directory, 'client/package.json'), readFileSync(resolve(repo, 'projects/researchdesk/e2e/package.json')), { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(directory, 'client/package-lock.json'), lockBytes, { flag: 'wx', mode: 0o600 });
} else for (const [name, value] of [['package.json', pkg], ['package-lock.json', lock]]) writeFileSync(resolve(directory, 'client', name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
const command = (binary, argv) => {
  const result = spawnSync(binary, argv, { cwd: directory, encoding: 'utf8', timeout: 60000 });
  assert.equal(result.error, undefined, result.error?.code); assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};
const win = path => command('wslpath', ['-w', path]);
const manifest = { project: 'fullstack-ai/researchdesk/capstone/windows-cache-probe/v1', directory: win(directory), runtime: win(runtime), uid: process.getuid(), mode: args.mode,
  lockSha256: sha(lockBytes), archives };
writeFileSync(resolve(directory, 'probe.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
writeFileSync(resolve(directory, 'put-cache.cjs'), String.raw`const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const m=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(m.project!=='fullstack-ai/researchdesk/capstone/windows-cache-probe/v1'||process.cwd()!==m.directory)throw Error('Probe owner mismatch');
const cacache=require(path.join(m.runtime,'node_modules/npm/node_modules/cacache'));
const cache=path.join(m.directory,'cache/npm/_cacache');
(async()=>{for(const row of m.archives){const content=fs.readFileSync(path.join(m.directory,row.relativePath));
if('sha512-'+crypto.createHash('sha512').update(content).digest('base64')!==row.integrity||crypto.createHash('sha256').update(content).digest('hex')!==row.sha256||content.length!==row.bytes)throw Error('Probe pinned archive mismatch');
const actual=await cacache.put(cache,'capstone:verified-tgz:'+row.url,content,{integrity:row.integrity,algorithms:['sha512'],size:row.bytes});
if(String(actual)!==row.integrity)throw Error('Probe cache put SRI mismatch');
const recovered=await cacache.get.byDigest(cache,row.integrity,{size:row.bytes,memoize:false});
if(!recovered.equals(content))throw Error('Probe cache digest read mismatch');
console.log(JSON.stringify({name:row.name,cacachePut:true,byDigestRead:true,integrity:String(actual),bytes:recovered.length}));}})().catch(e=>{console.error(e.code||e.message);process.exitCode=1;});
`, { flag: 'wx', mode: 0o600 });
const script = resolve(directory, 'probe.ps1');
writeFileSync(script, String.raw`param([Parameter(Mandatory=$true)][string]$ManifestPath)
$ErrorActionPreference='Stop'; Set-StrictMode -Version Latest
$m=Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if ((Get-Content -LiteralPath (Join-Path $m.directory '.project') -Raw).Trim() -ne $m.project -or $m.project -ne 'fullstack-ai/researchdesk/capstone/windows-cache-probe/v1') { throw 'New probe marker mismatch.' }
$node=Join-Path $m.runtime 'node.exe'; $npm=Join-Path $m.runtime 'node_modules\npm\bin\npm-cli.js'
if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32') { throw 'Pinned Windows Node mismatch.' }
$env:TEMP=Join-Path $m.directory 'tmp';$env:TMP=$env:TEMP;$env:APPDATA=Join-Path $m.directory 'appdata';$env:LOCALAPPDATA=Join-Path $m.directory 'localappdata'
$env:npm_config_cache=Join-Path $m.directory 'cache\npm';$env:npm_config_userconfig=Join-Path $m.directory '.npmrc';$env:npm_config_globalconfig=Join-Path $m.directory '.globalnpmrc'
$env:npm_config_offline='true';$env:npm_config_strict_ssl='true';$env:npm_config_update_notifier='false';$env:npm_config_prefer_online='false';$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD='1'
$common=@('--offline','--prefer-online=false','--update-notifier=false','--strict-ssl=true','--ignore-scripts','--no-audit','--no-fund','--cache',$env:npm_config_cache,'--userconfig',$env:npm_config_userconfig,'--globalconfig',$env:npm_config_globalconfig)
Set-Location -LiteralPath $m.directory
if ($m.mode -eq 'relative') { & $node $npm @common cache add '.\input.tgz' } else { & $node (Join-Path $m.directory 'put-cache.cjs') $ManifestPath }
if ($LASTEXITCODE -ne 0) { throw 'Fresh probe cache import failed; no fallback.' }
Set-Location -LiteralPath (Join-Path $m.directory 'client')
& $node $npm @common ci
if ($LASTEXITCODE -ne 0) { throw 'Fresh one-package locked offline npm ci failed.' }
foreach($row in $m.archives){$installed=Get-Content -LiteralPath (Join-Path (Join-Path $m.directory 'client') ($row.path+'/package.json')) -Raw | ConvertFrom-Json
if ($installed.version -ne $row.version) { throw 'Probe installed version mismatch.' }}
if ($m.mode -eq 'full' -and (Get-FileHash -LiteralPath (Join-Path $m.directory 'client\package-lock.json') -Algorithm SHA256).Hash.ToLowerInvariant() -ne $m.lockSha256) { throw 'Original full lock bytes changed.' }
Write-Output (@{probeMode=$m.mode;lockedOfflineNpmCi=$true;newEmptyCache=$true;installedPackages=@($m.archives).Count;tlsVerificationDisabled=$false;onlineFallback=$false} | ConvertTo-Json -Compress)
`, { flag: 'wx', mode: 0o600 });
console.info(JSON.stringify({ probeDirectory: directory, mode: args.mode, officialArchives: archives.map(p=>({name:p.name,sha256:p.sha256,integrity:p.integrity,bytes:p.bytes})), download: 'not-run', fullAppInstallation: 'not-run', services: 'not-run' }));
const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', win(script), '-ManifestPath', win(resolve(directory, 'probe.json'))], { cwd: directory, encoding: 'utf8', timeout: 5 * 60000 });
writeFileSync(resolve(directory, 'stdout.log'), result.stdout ?? '', { flag: 'wx', mode: 0o600 });
writeFileSync(resolve(directory, 'stderr.log'), result.stderr ?? '', { flag: 'wx', mode: 0o600 });
console.info(result.stdout?.trim()); console.error(result.stderr?.trim());
assert.equal(result.error, undefined, result.error?.code); assert.equal(result.status, 0, `Probe failed: ${directory}; exit=${result.status}`);
