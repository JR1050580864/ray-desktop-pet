# Called by the corresponding operator's export script.
[CmdletBinding()]
param(
    [ValidateSet('Humus','Marcille','Yao','Dagda','Lutuo','Zhisong','Meila','Lappland','Phantom','Exusiai','Logos','Thorns')][string]$Operator,
    [string[]]$Outfit,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$null = Get-Command node -CommandType Application
$check = Join-Path $PSScriptRoot 'Amiya/verify-export.cjs'
$live = $PSScriptRoot
$tools = Join-Path (Split-Path $live -Parent) '.tools'
$compiler = Join-Path $tools 'PSD2Live-headless'

function Export-IllustratedSkin([string]$Skin) {
    $name = $Operator + $Skin.ToUpperInvariant()
    $folder = Join-Path $live $name
    if ($VerifyOnly) {
        & node $check $folder
        if ($LASTEXITCODE) { throw "$name verification failed." }
        return
    }
    $null = Get-Command python -CommandType Application
    $src = Join-Path $folder ($name + '.psd')
    $out = Join-Path $folder 'export'
    if (-not (Test-Path -LiteralPath (Join-Path $compiler 'bin/p2l-cli.exe'))) {
        throw 'Missing .tools/PSD2Live-headless (PSD2Live 4.1.3).'
    }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $src).Hash
    $temp = Join-Path $tools ($Operator.ToLowerInvariant() + '-bind-' + [guid]::NewGuid().ToString('N'))
    $stage = Join-Path $temp 'export'
    $null = New-Item -ItemType Directory -Path $stage -Force
    try {
        $binder = if ($Operator -in 'Yao','Meila','Lappland','Phantom','Exusiai','Logos','Thorns') { 'bind-portrait.py' } else { "$Operator/bind.py" }
        & python -B -X utf8 (Join-Path $PSScriptRoot $binder) $compiler $temp $src
        if ($LASTEXITCODE) { throw 'PSD2Live binding failed.' }
        & node $check $folder $stage $hash
        if ($LASTEXITCODE) { throw 'Staged model verification failed.' }
        $null = New-Item -ItemType Directory -Path $out -Force
        Get-ChildItem -LiteralPath $stage | Copy-Item -Destination $out -Recurse -Force
    } finally {
        # Remove just the scratch space of this run, never user model directories.
        $resolved = (Resolve-Path -LiteralPath $temp).Path
        if ((Split-Path $resolved -Parent) -eq (Resolve-Path -LiteralPath $tools).Path -and
            (Split-Path $resolved -Leaf) -match '^(humus|marcille|yao|dagda|lutuo|zhisong|meila|lappland|phantom|exusiai|logos|thorns)-bind-[a-f0-9]{32}$') {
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
}

foreach ($skin in $Outfit) { Export-IllustratedSkin $skin }
