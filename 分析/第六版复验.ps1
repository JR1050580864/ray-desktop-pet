param([switch]$Video)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root 'runtime\node_modules\electron\dist\electron.exe'
$work = Join-Path $root '.tools\v6'
New-Item -ItemType Directory -Path $work -Force | Out-Null
function Invoke-RayRender([string]$entry) {
    $log = Join-Path $work 'check.log'
    $err = Join-Path $work 'check.err'
    $process = Start-Process -FilePath $bin -ArgumentList @($entry) -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $err -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        Get-Content -Encoding utf8 -LiteralPath $err -Tail 15
        throw "Render failed ($entry)"
    }
    Get-Content -Encoding utf8 -LiteralPath $log -Tail 5
}
$original = @($env:ELECTRON_RUN_AS_NODE,$env:RAY_OUTFITS,$env:RAY_MOVIE)
Push-Location -LiteralPath $root
try {
    $env:ELECTRON_RUN_AS_NODE=$null
    $env:RAY_OUTFITS='D'
    $env:RAY_MOVIE=$null
    node Live2D/gaze-v5.cjs --check
    if($LASTEXITCODE){throw 'D assets failed'}
    node Live2D/flow-v6.cjs --check
    if($LASTEXITCODE){throw 'D material partitions failed'}
    node runtime/test6.mjs
    if($LASTEXITCODE){throw 'Dynamic test failed'}
    node runtime/test.mjs
    if($LASTEXITCODE){throw 'Motion failed'}
    Invoke-RayRender '分析/第六版验收.cjs'
    python -X utf8 分析/第六版对比.py
    if($LASTEXITCODE){throw 'Pose export failed'}
    if($Video) {
        # The registered pose trace belongs to the v4 model in the source clip.
        if(!(Test-Path -LiteralPath '分析/第五版姿态轨迹.json')){throw 'Missing reference trace'}
        $env:RAY_MOVIE='yes'
        Invoke-RayRender '分析/第六版验收.cjs'
        python -X utf8 分析/第六版对比.py --video
        if($LASTEXITCODE){throw 'Video export failed'}
    }
} finally {
    Pop-Location
    $env:ELECTRON_RUN_AS_NODE=$original[0]
    $env:RAY_OUTFITS=$original[1]
    $env:RAY_MOVIE=$original[2]
}


