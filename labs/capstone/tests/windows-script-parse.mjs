// Read-only syntax/CLI-generation check; no cache add, download, install or browser launch.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { windowsOfflineCachePowerShell, windowsCacacheImporterSource } from '../tools/rebuild-lib.mjs';
const directory = mkdtempSync('/tmp/rd-capstone-ps-parse-');
const checker = resolve(directory, 'parse-only.ps1');
writeFileSync(checker, String.raw`param([Parameter(Mandatory=$true)][string]$SourcePath)
$taskTokens=$null
$taskParseErrors=$null
[void][System.Management.Automation.Language.Parser]::ParseFile($SourcePath,[ref]$taskTokens,[ref]$taskParseErrors)
Write-Output (@{parseErrors=@($taskParseErrors).Count;syntaxOnly=$true} | ConvertTo-Json -Compress)
`, { flag: 'wx', mode: 0o600 });
const command = (binary, args) => {
  const r = spawnSync(binary, args, { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.error, undefined, `${binary}: ${r.error?.code}`); assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const win = path => command('wslpath', ['-w', path]);
const parse = (name, bytes) => {
  const path = resolve(directory, name); writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  return JSON.parse(command('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', win(checker), '-SourcePath', win(path)]));
};
assert.equal(parse('offline-generated.ps1', windowsOfflineCachePowerShell()).parseErrors, 0);
assert.ok(parse('intentional-negative.ps1', 'param([string]$RepoRoot\n').parseErrors > 0);
const importer = resolve(directory, 'import-cache.cjs'); writeFileSync(importer, windowsCacacheImporterSource(), { flag: 'wx', mode: 0o600 });
command(process.execPath, ['--check', importer]);
const npmCli = resolve(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js');
const help = command(process.execPath, [npmCli, '--offline', '--prefer-online=false', '--update-notifier=false', '--strict-ssl=true', '--ignore-scripts', '--no-audit', '--no-fund',
  '--cache', resolve(directory, 'new-cache'), '--userconfig', resolve(directory, 'new-userconfig'), '--globalconfig', resolve(directory, 'new-globalconfig'), 'ci', '--help']);
assert.ok(help.includes('npm ci'));
console.info(JSON.stringify({ generatedPowerShellSyntax: 'passed', generatedCacacheImporterSyntax: 'passed', intentionalInvalidPowerShell: 'rejected', npmOfflineArgumentHelp: 'passed', download: 'not-run', cachePrefill: 'not-run', installation: 'not-run' }));
