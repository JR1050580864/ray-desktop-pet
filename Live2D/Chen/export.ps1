# Recompile only Chen, isolating the artist's settings and unsaved projects.
[CmdletBinding()]
param([switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
$check = Join-Path $PSScriptRoot 'verify-export.cjs'
if ($VerifyOnly) {
    & node $check
    if ($LASTEXITCODE) { throw 'Chen verification failed.' }
    return
}
$null = Get-Command node -CommandType Application
$null = Get-Command python -CommandType Application
$tools = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) '.tools'
$compiler = Join-Path $tools 'PSD2Live-headless'
$src = Join-Path $PSScriptRoot 'Chen.psd'
$out = Join-Path $PSScriptRoot 'export'
if (-not (Test-Path -LiteralPath (Join-Path $compiler 'bin/p2l-cli.exe'))) {
    throw 'Missing .tools/PSD2Live-headless (PSD2Live 4.1.3).'
}
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $src).Hash
$temp = Join-Path $tools ('chen-bind-' + [guid]::NewGuid().ToString('N'))
$stage = Join-Path $temp 'export'
$null = New-Item -ItemType Directory -Path $stage -Force
try {
    & python -B -X utf8 (Join-Path $PSScriptRoot 'bind.py') $compiler $temp $src
    if ($LASTEXITCODE) { throw 'PSD2Live binding failed.' }
    & node $check $stage $hash
    if ($LASTEXITCODE) { throw 'Staged model verification failed.' }
    $null = New-Item -ItemType Directory -Path $out -Force
    Get-ChildItem -LiteralPath $stage | Copy-Item -Destination $out -Recurse -Force
} finally {
    # Remove just the scratch space of this run, never user model directories.
    $resolved = (Resolve-Path -LiteralPath $temp).Path
    if ((Split-Path $resolved -Parent) -eq (Resolve-Path -LiteralPath $tools).Path -and
        (Split-Path $resolved -Leaf) -match '^chen-bind-[a-f0-9]{32}$') {
        # Windows may still have the compiler's native zstd DLL mapped for a
        # moment after the command completes. Do not lose the build result.
        for ($attempt = 0; $attempt -lt 6; $attempt++) {
            if (-not (Test-Path -LiteralPath $resolved)) { break }
            try {
                Remove-Item -Recurse -Force -LiteralPath $resolved -ErrorAction Stop
                break
            } catch {
                if ($attempt -eq 5) {
                    Write-Warning "Could not clean PSD2Live scratch directory $resolved. $($_.Exception.Message)"
                } else {
                    Start-Sleep -Milliseconds (150 * ($attempt + 1))
                }
            }
        }
    }
}
