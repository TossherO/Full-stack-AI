param([Parameter(Mandatory=$true)][int]$BrowserPid)
$ErrorActionPreference = 'Stop'
if ($BrowserPid -le 1) { throw 'Invalid owned browser PID.' }
$process = Get-Process -Id $BrowserPid -ErrorAction Stop
$exe = $process.Path
$allowed = @((Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'))
if (!$exe -or !($allowed | Where-Object { [String]::Equals($_, $exe, [StringComparison]::OrdinalIgnoreCase) })) { throw 'Only the exact machine Edge executable of the owned CDP browser PID may be inspected.' }
[ordered]@{ sha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant(); kind = 'machine-msedge'; revision = 'rolling-existing-stable'; verification = 'owned browser CDP PID -> Get-Process path -> exact machine Edge bytes' } | ConvertTo-Json -Compress
