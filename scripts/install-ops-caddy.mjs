import { existsSync, mkdirSync, readFileSync, chmodSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, local, caddy, prepare, writePrivate, digest, safePath, command, entry, failClosed } from '../environments/ops/lib.mjs';

const asset = 'https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_linux_amd64.tar.gz';
const sha256 = '727b91701a392de6ebc5027509f548bf39979e5216340d0faed8fa5e69c84f8b';
export function installCaddy() {
  prepare();
  if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('CADDY_PLATFORM');
  const marker = resolve(local, 'tools/caddy-installation.json');
  if (existsSync(caddy)) {
    if (!existsSync(marker) || JSON.parse(readFileSync(marker, 'utf8')).binaryHash !== digest(readFileSync(caddy)) || command(caddy, ['version'], { quiet: true }).split(' ')[0] !== 'v2.11.7') throw new Error('UNKNOWN_CADDY');
    console.info('Caddy2.11.7项目安装已核验，未覆盖。'); return;
  }
  const directory = safePath(resolve(local, 'tools', `caddy-download-${randomUUID()}`)); mkdirSync(directory, { mode: 0o700 });
  const archive = resolve(directory, 'caddy.tar.gz');
  command('curl', ['--fail', '--location', '--proto', '=https', '--max-time', '90', '--output', archive, asset], { quiet: true });
  if (digest(readFileSync(archive)) !== sha256) throw new Error('CADDY_ASSET_HASH');
  const listing = command('tar', ['-tzf', archive], { quiet: true }).split('\n');
  if (!listing.includes('caddy')) throw new Error('CADDY_ARCHIVE');
  command('tar', ['-xzf', archive, '-C', directory, 'caddy'], { quiet: true });
  if (command(resolve(directory, 'caddy'), ['version'], { quiet: true }).split(' ')[0] !== 'v2.11.7') throw new Error('CADDY_VERSION');
  copyFileSync(resolve(directory, 'caddy'), caddy); chmodSync(caddy, 0o700);
  writePrivate(marker, { version: '2.11.7', architecture: 'linux-amd64', asset, archiveSha256: sha256, binaryHash: digest(readFileSync(caddy)), license: 'Apache-2.0' }, true);
  console.info('Caddy2.11.7已仅安装至仓库.local/ops/tools，官方资产SHA核验通过；下载归档保留。');
}
if (entry(import.meta.url)) try { if (process.argv.length !== 2) throw new Error('ARGUMENTS'); installCaddy(); } catch (e) { failClosed(e); }
