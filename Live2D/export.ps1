# Works with Windows PowerShell 5.1 and PowerShell 7. Run from any directory.
[CmdletBinding()]
param(
    [ValidateSet('A','B','C','D','E')][string[]]$Outfit = @('A','B','C','D'),
    [switch]$Prepare,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$tools = Join-Path (Split-Path $PSScriptRoot -Parent) '.tools'
$cli = Join-Path $tools 'PSD2Live-headless/bin/p2l-cli.exe'
$check = Join-Path $PSScriptRoot 'verify-export.cjs'
$null = Get-Command node -CommandType Application

if ($Prepare) {
    $file = 'PSD2Live-4.1.3-windows-x64-headless.zip'
    $zip = Join-Path $tools $file
    $null = New-Item -ItemType Directory -Force -Path $tools
    if (-not (Test-Path -LiteralPath $zip)) {
        $url = "https://github.com/tsunehimatoi/psd2live/releases/download/v4.1.3/$file"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$zip.part"
        $download = "$zip.part"
    } else { $download = $zip }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $download).Hash -ne '08910B8E0D94A190C3658624E6EAAA54C783EC5DCA64829D2022102FD27015FE') {
        throw "PSD2Live release checksum failed ($download)"
    }
    if ($download -ne $zip) { Move-Item -LiteralPath $download -Destination $zip }
    if (-not (Test-Path -LiteralPath $cli)) { Expand-Archive -LiteralPath $zip -DestinationPath $tools }
}
if (-not $VerifyOnly -and -not (Test-Path -LiteralPath $cli)) {
    throw 'Missing PSD2Live 4.1.3. Run export.ps1 -Prepare to fetch the official headless release.'
}

foreach ($id in ($Outfit | ForEach-Object { $_.ToUpperInvariant() } | Select-Object -Unique)) {
    $src = Join-Path $PSScriptRoot "$id/$id.psd"
    $out = Join-Path $PSScriptRoot "$id/export"
    if ($VerifyOnly) {
        & node $check $id
        if ($LASTEXITCODE) { throw "Runtime audit failed for $id" }
        continue
    }
    $hash = (Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash
    $temp = Join-Path $tools ('ray-export-' + [guid]::NewGuid().ToString('N'))
    $null = New-Item -ItemType Directory -Path $temp
    try {
        # Keep both targets on the same default binding preset.
        & $cli export $src --target p2lrt --output $temp --name $id
        if ($LASTEXITCODE) { throw "P2L runtime export failed for $id" }
        & $cli --lang en --input $src --output $temp | Out-Null
        if ($LASTEXITCODE) { throw "Cubism export failed for $id" }
        & node $check $id $temp $hash
        if ($LASTEXITCODE) { throw "Model audit failed for $id" }
        $null = New-Item -ItemType Directory -Force -Path $out
        Get-ChildItem -LiteralPath $temp | Copy-Item -Destination $out -Recurse -Force
    } finally {
        # Only delete this invocation's direct child directory under .tools.
        $actual = (Resolve-Path -LiteralPath $temp).Path
        if ((Split-Path $actual -Parent) -eq (Resolve-Path -LiteralPath $tools).Path -and
            (Split-Path $actual -Leaf) -match '^ray-export-[0-9a-f]{32}$') {
            Remove-Item -LiteralPath $actual -Recurse -Force
        }
    }
}
