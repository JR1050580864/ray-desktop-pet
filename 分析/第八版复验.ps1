param([switch]$Video)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$work=Join-Path $root '.tools\v8'
$bin=Join-Path $root 'runtime\node_modules\electron\dist\electron.exe'
New-Item -ItemType Directory -Force -Path $work | Out-Null
function Invoke-Ray8Renderer([string]$entry,[string]$name) {
    $stdout=Join-Path $work ($name+'.log')
    $stderr=Join-Path $work ($name+'.err')
    $p=Start-Process -FilePath $bin -WorkingDirectory $root -ArgumentList @($entry) -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    if($p.ExitCode -ne 0) {
        Get-Content -LiteralPath $stderr -Tail 15 -Encoding UTF8
        throw "Render failed ($entry)"
    }
    Get-Content -LiteralPath $stdout -Tail 4 -Encoding UTF8
}
$orig=$env:ELECTRON_RUN_AS_NODE
Push-Location -LiteralPath $root
try {
    $env:ELECTRON_RUN_AS_NODE=$null
    node --no-warnings runtime/test8eye.mjs --json | Set-Content -LiteralPath '分析/第八版眼位.json' -Encoding utf8
    if($LASTEXITCODE){throw 'Eye checks failed'}
    node --no-warnings runtime/test7.mjs
    if($LASTEXITCODE){throw 'Torso checks failed'}
    node runtime/test.mjs
    if($LASTEXITCODE){throw 'Gesture checks failed'}
    Invoke-Ray8Renderer '分析/第八版验收.cjs' 'check'
    python -X utf8 分析/第八版图表.py
    if($LASTEXITCODE){throw 'Chart export failed'}
    if($Video) {
        Invoke-Ray8Renderer '分析/第八版动态.cjs' 'film'
        python -X utf8 分析/第八版动态.py
        if($LASTEXITCODE){throw 'Video export failed'}
    }
} finally {
    Pop-Location
    $env:ELECTRON_RUN_AS_NODE=$orig
}