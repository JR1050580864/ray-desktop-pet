param([switch]$Still,[switch]$Draft)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$work = Join-Path $root '.tools/e2-local-qa'
$snapshot = Join-Path $root '.tools/e2-hd-before-aa'
$preview = Join-Path $root '预览'
$old = $env:ELECTRON_RUN_AS_NODE
Push-Location -LiteralPath $root
try {
    foreach ($file in 'runtime/puppet10.mjs','runtime/outfit-e.mjs','Live2D/E2/export/E2.p2lrt') {
        if (!(Test-Path -LiteralPath "$snapshot/$file")) { throw "Missing original E2 HD snapshot $snapshot/$file" }
    }
    New-Item -ItemType Directory -Path $work -Force | Out-Null
    $env:ELECTRON_RUN_AS_NODE = $null
    $bin64 = & node runtime/engine.cjs --path64
    if ($LASTEXITCODE) { throw 'Electron not found' }
    $bin = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($bin64))
    $flags = @('分析/E2局部复验.cjs')
    if ($Still) { $flags += '--still' }
    $out = Join-Path $work 'render.log'
    $err = Join-Path $work 'render.err'
    $p = Start-Process -FilePath $bin -ArgumentList $flags -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $out -RedirectStandardError $err
    Get-Content -LiteralPath $out,$err -Tail 16 -Encoding UTF8
    if ($p.ExitCode) { throw "Render failed ($($p.ExitCode))" }
    if (!$Still) {
        $ffmpeg = Join-Path $root 'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe'
        & $ffmpeg -loglevel error -y -framerate 60 -i "$work/pair-%d.jpg" -frames:v 360 -an -c:v libx264 -threads 6 -crf 14 -preset veryfast -pix_fmt yuv420p -movflags +faststart "$work/motion.mp4"
        if ($LASTEXITCODE) { throw 'Video encode failed' }
        & $ffmpeg -loglevel error -xerror -i "$work/motion.mp4" -f null -
        if ($LASTEXITCODE) { throw 'Video decode failed' }
    }
    if (!$Draft) {
        New-Item -ItemType Directory -Path $preview -Force | Out-Null
        Copy-Item -LiteralPath "$work/legs.png" -Destination "$preview/莱伊-E2局部腿部轮廓对照.png" -Force
        Copy-Item -LiteralPath "$work/scales.png" -Destination "$preview/莱伊-E2局部桌宠缩放对照.png" -Force
        if (!$Still) { Copy-Item -LiteralPath "$work/motion.mp4" -Destination "$preview/莱伊-E2局部横向回摆对照.mp4" -Force }
    }
} finally {
    Pop-Location
    $env:ELECTRON_RUN_AS_NODE = $old
}
