param([switch]$Video)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$work=Join-Path $root '.tools\v10'
$bin=Join-Path $root 'runtime\node_modules\electron\dist\electron.exe'
New-Item -ItemType Directory -Force -Path $work | Out-Null
function Invoke-Ray10Renderer([string]$entry,[string]$name) {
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
    node --no-warnings .agent/skills/ray-live2d-motion/scripts/check-d.mjs
    if($LASTEXITCODE){throw 'D9 changed'}
    node --no-warnings runtime/test10.mjs --save
    if($LASTEXITCODE){throw 'Face checks failed'}
    node --no-warnings runtime/test10flow.mjs --save
    if($LASTEXITCODE){throw 'Attachment checks failed'}
    node --no-warnings runtime/test7.mjs
    if($LASTEXITCODE){throw 'Torso checks failed'}
    node runtime/test.mjs
    if($LASTEXITCODE){throw 'Gesture checks failed'}
    Invoke-Ray10Renderer '分析/第十版验收.cjs' 'check'
    python -X utf8 分析/第十版图表.py
    if($LASTEXITCODE){throw 'Chart export failed'}
    & .\runtime\qa.ps1 all
    & .\runtime\qa.ps1 smoke
    $r = Get-Content -Raw -Encoding utf8 runtime/.qa/report.json | ConvertFrom-Json
    foreach($id in 'A','B','C','D'){
        $expected=if ($id -eq 'D') {9} else {10}
        if ($r."2D-$id".version -ne $expected) {throw "Wrong active 2D driver for $id"}
    }
    if($Video) {
        Invoke-Ray10Renderer '分析/第十版动态.cjs' 'film'
        python -X utf8 分析/第十版动态.py
        if($LASTEXITCODE){throw 'Video export failed'}
    }
} finally {
    Pop-Location
    $env:ELECTRON_RUN_AS_NODE=$orig
}
