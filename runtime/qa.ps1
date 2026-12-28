param([ValidateSet("2D","3D","all","movie","compare","smoke","turn","trace")] [string]$Mode="all")
$ErrorActionPreference = 'Stop'
$bin = Join-Path $PSScriptRoot 'node_modules\electron\dist\electron.exe'
$arguments = @('.', '--qa')
if ($Mode -in @('movie','compare','smoke','turn','trace')) { $arguments = @('.', "--$Mode") }
elseif ($Mode -ne 'all') { $arguments += "--only=$Mode" }
$outDir = Join-Path $PSScriptRoot '.qa'
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$log = Join-Path $outDir 'run.log'
$err = Join-Path $outDir 'run.err'
Set-Content -LiteralPath (Join-Path $outDir 'failure.txt') -Value '' -NoNewline
$p = Start-Process -FilePath $bin -ArgumentList $arguments -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -Wait
if ($p.ExitCode -ne 0) {
  Get-Content -Encoding UTF8 $log,$err,(Join-Path $outDir 'failure.txt') -Tail 12 -ErrorAction SilentlyContinue
  throw "QA failed $($p.ExitCode)"
}
if ($Mode -in @('movie','compare','turn')) { Write-Output 'Video encoded'; return }
if ($Mode -eq 'trace') { Write-Output 'Pointer replay complete'; return }
if ($Mode -eq 'smoke') { Write-Output 'Window checks passed'; return }
$report = Get-Content -Raw -Encoding UTF8 (Join-Path $outDir 'report.json') | ConvertFrom-Json
$report.PSObject.Properties | ForEach-Object { "$($_.Name)  $($_.Value.meshes) meshes, viewport coverage $($_.Value.shots.front.coverage)" }
