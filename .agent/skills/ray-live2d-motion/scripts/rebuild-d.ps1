[CmdletBinding()]
param([switch]$AssetsOnly, [switch]$ReuseBinding)

# Rebuild the pre-approved D illustration layers off-line. No project assets are
# written to, and each run starts empty so stale layers cannot mask a dependency.
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\..'))
$bucket = Join-Path $root '.tools\v10\rebuild-d'
$run = Join-Path $bucket ([DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fff') + '-' + [guid]::NewGuid().ToString('N').Substring(0,6))
$skill = '.agent\skills\ray-live2d-motion'
$source = '莱伊设定\D-晴湾逐浪-正面立绘.png'
$bin = Join-Path $root 'runtime\node_modules\electron\dist\electron.exe'
New-Item -Path $run -ItemType Directory | Out-Null
Write-Output "本次隔离目录 $run"

function Copy-RayInput([string]$Relative) {
    $dest = Join-Path $run $Relative
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $Relative) -Destination $dest
}
function Invoke-RayNode([string]$Entry, [string[]]$Options = @()) {
    & node --no-warnings $Entry @Options
    if ($LASTEXITCODE -ne 0) { throw "执行失败 $Entry" }
}
function Get-RayDigest([string]$Path) {
    (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

$prevPath = $env:NODE_PATH
$prevMode = $env:ELECTRON_RUN_AS_NODE
Push-Location -LiteralPath $run
try {
    $env:NODE_PATH = Join-Path $root 'Live2D\node_modules'
    $env:ELECTRON_RUN_AS_NODE = $null
    Copy-RayInput $source
    $steps = 'build-parts.js','head-v4.cjs','back-v4.cjs','panels-v4.cjs','gaze-v5.cjs','flow-v6.cjs'
    foreach ($name in ($steps + @('masks.js','refine-panels.js','extend-fabric.js'))) {
        Copy-RayInput "Live2D\$name"
    }
    foreach ($name in $steps) {
        if ($name -in 'build-parts.js','head-v4.cjs','back-v4.cjs') { Invoke-RayNode "Live2D\$name" @('D') }
        else { Invoke-RayNode "Live2D\$name" }
    }

    $built = @(Get-ChildItem -LiteralPath 'Live2D\D' -Recurse -File)
    $matched = 0
    foreach ($file in $built) {
        $relative = $file.FullName.Substring($run.Length+1)
        $original = Join-Path $root $relative
        if (Test-Path -LiteralPath $original -PathType Leaf) {
            if ((Get-RayDigest $file.FullName) -ne (Get-RayDigest $original)) {
                throw "重建结果与项目文件不符 $relative"
            }
            $matched++
        }
    }
    Write-Output "重建 $($built.Count) 个文件，其中 $matched 个与现有文件逐字节一致"

    # Rebind inside this isolated build. The original runtime stays read-only.
    $audit = Get-Content -LiteralPath (Join-Path $root 'Live2D\D\export\D.audit.json') -Encoding UTF8 -Raw | ConvertFrom-Json
    if ($ReuseBinding) {
        Copy-RayInput 'Live2D\D\export\D.p2lrt'
        $binding = '复用'
    } else {
        $compiler = Join-Path $root '.tools\PSD2Live-headless\bin\p2l-cli.exe'
        if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
            throw '缺少本机 PSD2Live 4.1.3。若仅验证分层和驱动，可指定 -ReuseBinding 复用已核对的绑定。'
        }
        $out = Join-Path $run 'Live2D\D\export'
        [IO.Directory]::CreateDirectory($out) | Out-Null
        & $compiler export (Join-Path $run 'Live2D\D\D.psd') --target p2lrt --output $out --name D
        if ($LASTEXITCODE -ne 0) { throw "重建 D.p2lrt 失败 $LASTEXITCODE" }
        $binding = '重新生成'
    }
    if ((Get-RayDigest 'Live2D\D\D.psd') -ne $audit.psd -or (Get-RayDigest 'Live2D\D\export\D.p2lrt') -ne $audit.files.'D.p2lrt') {
        throw '重建 PSD 或本地运行包与原版导出记录不匹配，停止本次验证'
    }
    Write-Output "$binding PSD2Live $($audit.compiler) 导出的 D.p2lrt，PSD 与运行包均已核对"
    Copy-RayInput "$skill\scripts\check-d.mjs"
    Copy-RayInput "$skill\references\d9.json"
    Copy-RayInput 'shared\ray.json'
    Copy-RayInput 'runtime\lib\p2l.js'
    Copy-RayInput 'runtime\lib\p2l_runtime.wasm'
    foreach ($file in Get-ChildItem -LiteralPath (Join-Path $root 'runtime') -File -Filter '*.mjs') {
        Copy-RayInput "runtime\$($file.Name)"
    }
    Invoke-RayNode "$skill\scripts\check-d.mjs"
    [IO.Directory]::CreateDirectory((Join-Path $run '分析')) | Out-Null
    Invoke-RayNode 'runtime\test9.mjs' @('--save') | Select-Object -Last 4
    if (-not $AssetsOnly) {
        # The standard v9 renderer also captures A–C for a likeness reference.
        foreach ($id in 'A','B','C') {
            foreach ($name in 'rig.json','parts','head4','back4',"export\$id.p2lrt") {
                $relative = "Live2D\$id\$name"
                $item = Get-Item -LiteralPath (Join-Path $root $relative)
                if ($item.PSIsContainer) {
                    foreach ($file in Get-ChildItem -LiteralPath $item.FullName -File) {
                        Copy-RayInput "$relative\$($file.Name)"
                    }
                } else { Copy-RayInput $relative }
            }
        }
        Copy-RayInput '分析\第九版验收.cjs'
        # The original 946x1720 window was clipped by the work area to
        # 946x1392. Reproduce its 1892x2784 drawing buffer regardless of
        # monitor size. Only the isolated copy of the renderer is adjusted.
        $driver = Join-Path $run '分析\第九版验收.cjs'
        $js = [IO.File]::ReadAllText($driver)
        $js = $js.Replace('width:946,height:1720','width:946,height:1392,enableLargerThanScreen:true')
        [IO.File]::WriteAllText($driver,$js,[Text.UTF8Encoding]::new($false))
        $p = Start-Process -FilePath $bin -ArgumentList '分析\第九版验收.cjs' -WorkingDirectory $run -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput (Join-Path $run 'render.log') -RedirectStandardError (Join-Path $run 'render.err')
        if ($p.ExitCode -ne 0) {
            Get-Content -LiteralPath 'render.err' -Encoding UTF8 -Tail 12
            throw "第九版运行检查失败 $($p.ExitCode)"
        }
        Get-Content -LiteralPath 'render.log' -Encoding UTF8 -Tail 3
        foreach ($name in '1','2','skin2') {
            Copy-RayInput "参考素材\角色\莱伊\立绘_莱伊_$name.png"
        }
        Copy-RayInput '分析\第九版图表.py'
        [IO.Directory]::CreateDirectory((Join-Path $run '预览')) | Out-Null
        & python -X utf8 '分析\第九版图表.py'
        if ($LASTEXITCODE -ne 0) { throw '图表生成失败' }
        $chart = '预览\莱伊-第九版九向检查.png'
        Write-Output "九向定格 $(Join-Path $run $chart)"
        foreach ($record in '分析\第九版比例.json','分析\第九版渲染检查.json') {
            $original = Join-Path $root $record
            if (Test-Path -LiteralPath $original) {
                if ((Get-RayDigest $record) -eq (Get-RayDigest $original)) { Write-Output "$record 与第九版存档逐字节一致" }
                else { Write-Warning "$record 与第九版存档有差异，请检查测点和当前渲染环境" }
            }
        }
        if (Test-Path -LiteralPath (Join-Path $root $chart)) {
            # Compare decoded RGB channels, independent of PNG metadata.
            @'
const {PNG}=require('pngjs'), fs=require('node:fs')
const [a,b]=process.argv.slice(2).map(p=>PNG.sync.read(fs.readFileSync(p)))
if (a.width!==b.width || a.height!==b.height) throw Error('D9 chart size mismatch')
let sum=0, peak=0
for(let i=0;i<a.data.length;i++) if(i%4!==3){
  const d=Math.abs(a.data[i]-b.data[i])
  sum+=d
  peak=Math.max(peak,d)
}
console.log('D9 chart RGB /255, mean absolute error:', (sum/(3*a.width*a.height)).toFixed(4), 'max:', peak)
'@ | & node - $chart (Join-Path $root $chart)
            if ($LASTEXITCODE -ne 0) { throw '九向图比对失败' }
        }
    }
} finally {
    Pop-Location
    $env:NODE_PATH = $prevPath
    $env:ELECTRON_RUN_AS_NODE = $prevMode
}
