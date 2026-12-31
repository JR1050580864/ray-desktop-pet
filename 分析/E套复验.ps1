param([switch]$Video)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$work = Join-Path $root '.tools/e2-v5-hd-check'
$preview = Join-Path $root '预览'
$before = $env:ELECTRON_RUN_AS_NODE

function Invoke-RayNodeCheck {
    & node --no-warnings @args
    if ($LASTEXITCODE) { throw "Node check failed ($args)" }
}

Push-Location -LiteralPath $root
try {
    $env:ELECTRON_RUN_AS_NODE = $null
    New-Item -ItemType Directory -Force -Path $work,$preview | Out-Null
    Invoke-RayNodeCheck .agent/skills/ray-live2d-motion/scripts/check-d.mjs
    Invoke-RayNodeCheck Live2D/build-parts.js E --check
    Invoke-RayNodeCheck Live2D/head-back-e.cjs --check --audit
    Invoke-RayNodeCheck Live2D/verify-legs-e.cjs --save
    Invoke-RayNodeCheck Live2D/verify-parts.js
    Invoke-RayNodeCheck Live2D/verify-seams.js
    & ./Live2D/export.ps1 -Outfit E -VerifyOnly
    Invoke-RayNodeCheck runtime/test10.mjs --e --save
    Invoke-RayNodeCheck runtime/test-e.mjs --save
    Invoke-RayNodeCheck runtime/test-e-shoulder.mjs --save
    Invoke-RayNodeCheck runtime/test-e-volume.mjs --save
    Invoke-RayNodeCheck runtime/test-wardrobe.mjs --installed
    & ./runtime/qa.ps1 2D
    & ./runtime/qa.ps1 smoke
    $encodedPath = Invoke-RayNodeCheck runtime/engine.cjs --path64
    $bin = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encodedPath))
    $flags = @('分析/E套验收.cjs')
    if ($Video) { $flags += '--video' }
    $output = Join-Path $work 'render.log'
    $err = Join-Path $work 'render.err'
    $p = Start-Process -FilePath $bin -ArgumentList $flags -WorkingDirectory $root -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $output -RedirectStandardError $err
    Get-Content -LiteralPath $output,$err -Tail 22 -Encoding UTF8
    if ($p.ExitCode) { throw "WebGL check failed ($($p.ExitCode))" }

    $proof = Get-Content -LiteralPath (Join-Path $work 'qa.json') -Encoding UTF8 -Raw | ConvertFrom-Json
    foreach ($id in 'D','E') {
        $stat = $proof.$id.summary
        if ($proof.$id.samples.Count -ne 11 -or $stat.minVisible -lt 0.95 -or
            $stat.eyeChinDrift -gt 0.04 -or $stat.mouthChinDrift -gt 0.06) {
            throw "Inspect the rendered face in $id"
        }
    }
    Invoke-RayNodeCheck 分析/E2身形复验.cjs
    Copy-Item -LiteralPath "$work/shape.json" -Destination "$PSScriptRoot/E2-D9校准身形肤色.json" -Force
    Copy-Item -LiteralPath "$work/qa.json" -Destination "$PSScriptRoot/E2-D9校准九向实测.json" -Force
    Copy-Item -LiteralPath "$work/front.png" -Destination "$preview/莱伊-E2校准版与D9正面对照.png" -Force
    Copy-Item -LiteralPath "$work/angles.png" -Destination "$preview/莱伊-E2校准版与D9九向对照.png" -Force
    $snapshot = Join-Path $root '.tools/e2-hd-before-d9'
    if ((Test-Path -LiteralPath "$snapshot/runtime/puppet10.mjs") -and (Test-Path -LiteralPath "$snapshot/Live2D/E2/export/E2.p2lrt")) {
        Invoke-RayNodeCheck 分析/E2追视复验.cjs
        Copy-Item -LiteralPath "$root/.tools/e2-gaze-check/gaze.json" -Destination "$PSScriptRoot/E2-D9校准追视实测.json" -Force
        Copy-Item -LiteralPath "$root/.tools/e2-gaze-check/gaze.png" -Destination "$preview/莱伊-E2校准前后与D9眼神对照.png" -Force
        Copy-Item -LiteralPath "$root/.tools/e2-gaze-check/standing.png" -Destination "$preview/莱伊-E2校准前后与D9全身对照.png" -Force
    }
    if ($proof.E.detailComparison) {
        Copy-Item -LiteralPath "$work/detail.png" -Destination "$preview/莱伊-E2校准版清晰度对照.png" -Force
    }
    if ($Video) {
        $frames = Get-Content "$work/motion.json" -Encoding UTF8 -Raw | ConvertFrom-Json
        if ($frames.frames -ne 360 -or !$frames.states.pet -or !$frames.states.hover) { throw 'Incomplete gesture recording' }
        $ffmpeg = Join-Path $root 'runtime/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe'
        & $ffmpeg -loglevel error -y -framerate 30 -i "$work/motion-%d.jpg" -frames:v 360 -an -c:v libx264 -threads 6 -crf 15 -preset veryfast -pix_fmt yuv420p -movflags +faststart "$work/preview.mp4"
        if ($LASTEXITCODE) { throw 'Video encode failed' }
        & $ffmpeg -loglevel error -xerror -i "$work/preview.mp4" -f null -
        if ($LASTEXITCODE) { throw 'Video decode failed' }
        Copy-Item -LiteralPath "$work/preview.mp4" -Destination "$preview/莱伊-E2校准版与D9动态对照.mp4" -Force
        if (Test-Path -LiteralPath "$root/.tools/e2-before-volume/Live2D/E2/head4/body.png") {
            Invoke-RayNodeCheck 分析/E2侧转质感复验.cjs --video
            $turn = Join-Path $root '.tools/e2-volume-qa'
            $record = Get-Content -LiteralPath "$turn/motion.json" -Encoding UTF8 -Raw | ConvertFrom-Json
            if ($record.hz -ne 60 -or $record.samples.Count -ne 540) { throw 'Incomplete side-turn recording' }
            & $ffmpeg -loglevel error -y -framerate 60 -i "$turn/volume-%d.jpg" -frames:v 540 -an -c:v libx264 -threads 6 -crf 15 -preset veryfast -pix_fmt yuv420p -movflags +faststart "$turn/volume.mp4"
            if ($LASTEXITCODE) { throw 'Side-turn encode failed' }
            & $ffmpeg -loglevel error -xerror -i "$turn/volume.mp4" -f null -
            if ($LASTEXITCODE) { throw 'Side-turn decode failed' }
            Copy-Item -LiteralPath "$turn/volume.mp4" -Destination "$preview/莱伊-E2侧转质感调整前后对照.mp4" -Force
            Copy-Item -LiteralPath "$turn/still-274.png" -Destination "$preview/莱伊-E2侧转质感右转对照.png" -Force
            Copy-Item -LiteralPath "$turn/still-130.png" -Destination "$preview/莱伊-E2侧转质感左转对照.png" -Force
        }
    }
} finally {
    Pop-Location
    $env:ELECTRON_RUN_AS_NODE = $before
}
