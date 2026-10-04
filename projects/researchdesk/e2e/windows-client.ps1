param(
  [Parameter(Mandatory=$true)][string]$RepoRoot,
  [ValidateSet('prepare','refresh','spike','run')][string]$Action = 'spike',
  [ValidateSet('reference','learner','negative')][string]$Mode = 'learner',
  [string]$Descriptor = ''
)
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Version.Build -lt 22000 -or ![Environment]::Is64BitOperatingSystem) { throw 'This isolated client requires supported Windows11 x64.' }
$RepoRoot = [System.IO.Path]::GetFullPath($RepoRoot)
$local = Join-Path $RepoRoot '.local\ops'
if ((Get-Content -LiteralPath (Join-Path $local '.project') -Raw).Trim() -ne 'fullstack-ai/researchdesk/ops/v1') { throw 'Invalid private workspace marker.' }
$runtime = Join-Path $local 'windows-node\node-v24.21.0-win-x64'
$node = Join-Path $runtime 'node.exe'
$client = Join-Path $local 'windows-e2e'
$clientMarker = 'fullstack-ai/researchdesk/ops/windows-e2e/v1'
$expectedNodeHash = 'ba4e6d110e8c1592a1ecd390f6b05f3da124b13871a5be62b341a07a853c6c32'
if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedNodeHash) { throw 'Portable Node integrity mismatch.' }
if (Test-Path -LiteralPath $client) {
  if ((Get-Content -LiteralPath (Join-Path $client '.project') -Raw).Trim() -ne $clientMarker) { throw 'Unknown client directory; no overwrite.' }
} elseif ($Action -eq 'prepare') {
  New-Item -ItemType Directory -Path $client | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $client '.project'), $clientMarker + "`n")
} else { throw 'Run explicit prepare-client first.' }
foreach ($name in @('tmp','cache','cache\npm','cache\playwright','appdata','localappdata')) {
  $target = Join-Path $client $name
  if (!(Test-Path -LiteralPath $target)) { New-Item -ItemType Directory -Path $target | Out-Null }
}
# Process-local cache/temp/profile-related paths, never system PATH or personal configs.
$env:TEMP = Join-Path $client 'tmp'; $env:TMP = $env:TEMP
$env:APPDATA = Join-Path $client 'appdata'; $env:LOCALAPPDATA = Join-Path $client 'localappdata'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $client 'cache\playwright'; $env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1'
$env:npm_config_cache = Join-Path $client 'cache\npm'
$env:npm_config_userconfig = Join-Path $client '.npmrc'; $env:npm_config_globalconfig = Join-Path $client '.globalnpmrc'
$env:OPS_BROWSER_WORKSPACE = $RepoRoot; $env:OPS_BROWSER_CHANNEL = 'msedge'
Set-Location -LiteralPath $client
$version = & $node --version
if ($LASTEXITCODE -ne 0 -or $version.Trim() -ne 'v24.21.0') { throw 'Portable Windows Node version mismatch.' }
$cwdCheck = & $node (Join-Path $RepoRoot 'projects\researchdesk\e2e\windows-runtime-probe.mjs')
if ($LASTEXITCODE -ne 0) { throw 'UNC cwd/read-write check failed.' }
Write-Output $cwdCheck
if ($Action -eq 'prepare' -or $Action -eq 'refresh') {
  $source = Join-Path $RepoRoot 'projects\researchdesk\e2e'
  if ($Action -eq 'refresh' -and (Get-FileHash -LiteralPath (Join-Path $source 'package-lock.json') -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath (Join-Path $client 'package-lock.json') -Algorithm SHA256).Hash) { throw 'Dependency lock changed; explicit prepare-client required.' }
  # No Linux node_modules, private descriptors, traces or entire-repository copy.
  foreach ($name in @('package.json','package-lock.json','tsconfig.json','playwright.config.ts','run.mjs','browser-spike.mjs')) { Copy-Item -LiteralPath (Join-Path $source $name) -Destination (Join-Path $client $name) -Force }
  foreach ($name in @('fixtures','reference','learner','tests')) {
    $destination = Join-Path $client $name
    if (!(Test-Path -LiteralPath $destination)) { New-Item -ItemType Directory -Path $destination | Out-Null }
    Get-ChildItem -LiteralPath (Join-Path $source $name) -File | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $destination $_.Name) -Force }
  }
  $npm = Join-Path $runtime 'node_modules\npm\bin\npm-cli.js'
  $npmVersion = & $node $npm --version
  if ($LASTEXITCODE -ne 0 -or $npmVersion.Trim() -ne '11.19.0') { throw 'Pinned npm mismatch; do not install a global npm.' }
  if ($Action -eq 'prepare') {
    & $node $npm ci --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Private Windows npm ci failed.' }
  }
  & $node 'node_modules\typescript\bin\tsc' --noEmit
  if ($LASTEXITCODE -ne 0) { throw 'Windows browser package typecheck failed.' }
  Write-Output '{"windowsClientPrepared":true,"browserInstalled":false,"systemPathChanged":false}'
} elseif ($Action -eq 'spike') {
  & $node 'browser-spike.mjs'
  if ($LASTEXITCODE -ne 0) { throw 'Existing Edge automation spike failed.' }
} else {
  if (!$Descriptor -or $Descriptor -notmatch '[\\/]browser-public\.json$' -or !([System.IO.Path]::GetFullPath($Descriptor).StartsWith($local + '\', [System.StringComparison]::OrdinalIgnoreCase))) { throw 'Explicit private descriptor under this workspace required.' }
  $env:OPS_BROWSER_PUBLIC = $Descriptor
  & $node 'run.mjs' $Mode
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
