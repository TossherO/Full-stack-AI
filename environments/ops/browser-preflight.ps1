param([string]$PortableNode = '')
$ErrorActionPreference = 'Stop'
# Only public OS/build, fixed machine program files and an explicit repo-local Node.
$build = [Environment]::OSVersion.Version
$edgePaths = @(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
)
$edge = $edgePaths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
$nodeVersion = 'not-queried'
if ($PortableNode) {
  if ($PortableNode -notmatch '[\\/]\.local[\\/]ops[\\/]windows-node[\\/]node-v24\.21\.0-win-x64[\\/]node\.exe$') { throw 'Only the fixed repository portable Node may be queried.' }
  $nodeVersion = & $PortableNode --version
  if ($LASTEXITCODE -ne 0) { throw 'Portable Node query failed.' }
}
[ordered]@{
  readOnly = $true; windowsVersion = $build.ToString(); supportedWindows11 = ($build.Build -ge 22000)
  edgeVersion = $(if ($edge) { (Get-Item -LiteralPath $edge).VersionInfo.ProductVersion } else { 'not-found-in-machine-program-files' })
  portableNodeVersion = $nodeVersion; browserLaunch = 'not-run'; publicOriginConnectivity = 'not-run'
} | ConvertTo-Json -Compress
if ($build.Build -lt 22000 -or !$edge) { exit 1 }
