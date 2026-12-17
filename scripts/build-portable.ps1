# 连越律师工作台 —— Windows 免安装绿色包构建脚本
#
# 用法（在仓库根目录或任意目录执行均可）：
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1 -Version 0.129 -RefreshDeps
#
# 产物：<OutDir>\<Version>\连越工作台\（默认 OutDir = 仓库根 dist-portable，已加入 .gitignore）
#   内含：apps\server\dist、apps\server\vendor、apps\web\dist、packages\shared\dist、
#         packages\legal-mcp\dist、skills\、scripts\wechat-case-evidence.mjs、
#         启动工作台.exe、启动说明.txt、.env.example、node_modules\（生产依赖，已展平为真实文件）、
#         runtime\node\（内置 Node，目标机无需安装 Node）、runtime\python\（内置 Python 3 + python-docx）、
#         runtime\poppler\（内置 pdftoppm）、runtime\libreoffice\（内置完整 LibreOffice，不裁剪）
#
# 关键点：
#   · 不打包真实 .env / 案卷 / 数据库 / 日志；.env 由用户首次使用时从 .env.example 复制。
#   · node_modules 用 pnpm deploy --prod 生成（hoisted 布局、copy 导入方式），因此不含任何
#     junction/软链接，整包可随意拷贝到 U 盘或其他机器。
#   · pnpm deploy 结果默认缓存在 %LOCALAPPDATA%\lianyue-portable-cache，重复打包直接复用；
#     依赖有更新时加 -RefreshDeps 重新生成。
#     缓存里的 workspace 包（@litigation/shared、legal-mcp）会与仓库 dist 比对，不一致自动重建
#     ——v0.143 踩过：缓存里是旧 shared（缺 formatSseComment），打出的包一启动就 SyntaxError。
#   · 组装完成后强制冒烟：用包内 node 真启一次并要求 /api/health 200，失败即构建失败。
#     冒烟用的临时案卷目录放在「包的上一级目录」，避免跨盘写入受限（E:→C: 在部分机器上 EPERM）。
#   · 启动器由系统自带 .NET Framework 编译器（csc.exe）现场编译，源码在 scripts\launcher\Program.cs。
#   · 重复运行会先删除旧产物再重建。

# 注意（Windows 沙箱工作区）：LibreOffice 转换冒烟会在输出目录原地运行包内运行时。
# 若输出目录位于带有 DSH 沙箱低完整性标签/拒绝删除子项 ACE 的工作区（本仓库默认 dist-portable 即如此），
# 包内 LibreOffice 转换会写失败或挂起。此时请用 -OutDir 指向工作区外（例如 E:\lianyue-build），
# 或将整包拷贝到普通路径后再运行；不要用挂起结果判断运行时不可用。
[CmdletBinding()]
param(
  # 产物版本目录名，默认当天日期 yyyyMMdd
  [string]$Version = (Get-Date -Format 'yyyyMMdd'),
  # 产物根目录，默认 <仓库根>\dist-portable
  [string]$OutDir,
  # 包内内置 Node 运行时目录（含 bin\node.exe），默认自动探测本机 node 安装
  [string]$NodeRuntimeDir,
  # 包内内置 Python 运行时目录（含 python.exe，需带 python-docx 等依赖），默认探测 DSH 运行时
  [string]$PythonRuntimeDir,
  # 包内内置 Poppler 解压根（含 Library\bin\pdftoppm.exe；或含 bin\pdftoppm.exe 的 runtime 目录），默认探测构建缓存
  [string]$PopplerRuntimeDir,
  # 包内内置 LibreOffice 完整安装目录（含 program\soffice.com），默认探测本机安装
  [string]$LibreOfficeRuntimeDir,
  # 执行构建用的 node.exe，默认自动探测
  [string]$NodeExe,
  # pnpm 的 mjs 入口（用 node 执行）；默认自动探测，也可回退 PATH 中的 pnpm
  [string]$PnpmScript,
  # pnpm deploy 结果缓存目录
  [string]$DepsCache,
  # 跳过 pnpm build（已有 dist 时快速出包，产物可能与源码不一致）
  [switch]$SkipBuild,
  # 强制重新生成 node_modules（依赖变更后使用）
  [switch]$RefreshDeps
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$repoRoot = Split-Path -Parent $PSScriptRoot
$packageName = '连越工作台'
$launcherSource = Join-Path $PSScriptRoot 'launcher\Program.cs'
$readmeSource = Join-Path $PSScriptRoot 'portable\启动说明.txt'

function Write-Step([string]$Text) {
  Write-Host ''
  Write-Host ("==> " + $Text) -ForegroundColor Cyan
}

function Write-Info([string]$Text) {
  Write-Host ("    " + $Text) -ForegroundColor DarkGray
}

function Assert-Path([string]$Path, [string]$What) {
  if (-not (Test-Path -LiteralPath $Path)) {
    throw ("缺少" + $What + "：" + $Path)
  }
}

function Remove-Directory([string]$Path) {
  if (Test-Path -LiteralPath $Path) {
    Write-Info ("删除旧目录 " + $Path)
    try {
      [System.IO.Directory]::Delete($Path, $true)
    } catch {
      throw ("无法删除旧目录（可能有进程占用）：" + $Path + " —— " + $_.Exception.Message)
    }
  }
}

function Copy-Tree([string]$Source, [string]$Destination) {
  Assert-Path $Source '源目录'
  $null = New-Item -ItemType Directory -Force -Path $Destination
  $robocopyArgs = @(
    $Source, $Destination,
    '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:1', '/W:1', '/MT:8'
  )
  robocopy @robocopyArgs | Out-Null
  $code = $LASTEXITCODE
  # robocopy：0-7 为成功（有差异/额外文件），>=8 才是失败
  if ($code -ge 8) {
    throw ("复制失败（robocopy 退出码 " + $code + "）：" + $Source + " -> " + $Destination)
  }
}

function Copy-File([string]$Source, [string]$Destination) {
  Assert-Path $Source '源文件'
  $parent = Split-Path -Parent $Destination
  $null = New-Item -ItemType Directory -Force -Path $parent
  Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

# 把 pnpm 产生的 junction/软链接替换成真实目录：绿色包必须能在没有仓库、没有管理员权限的机器上直接用。
# （pnpm deploy 默认把仓库内的 workspace 包以 junction 链过去，workspace 包只保留 package.json 与 dist。）
function Resolve-DependencyLinks([string]$Root, [string]$RepoRoot) {
  $packagesPrefix = (Join-Path $RepoRoot 'packages') + [System.IO.Path]::DirectorySeparatorChar
  $repoPrefix = $RepoRoot + [System.IO.Path]::DirectorySeparatorChar
  for ($pass = 1; $pass -le 3; $pass++) {
    $links = @(Get-ChildItem -LiteralPath $Root -Recurse -Force -ErrorAction SilentlyContinue |
      Where-Object { $_.LinkType -eq 'Junction' -or $_.LinkType -eq 'SymbolicLink' })
    if ($links.Count -eq 0) { return }
    Write-Info ('发现 ' + $links.Count + ' 个链接，替换为真实文件（第 ' + $pass + ' 轮）')
    foreach ($link in $links) {
      if (-not (Test-Path -LiteralPath $link.FullName)) { continue }
      $target = @($link.Target)[0]
      if ([string]::IsNullOrWhiteSpace($target)) { throw ('无法解析链接目标：' + $link.FullName) }
      if (-not [System.IO.Path]::IsPathRooted($target)) {
        $target = Join-Path (Split-Path -Parent $link.FullName) $target
      }
      $target = [System.IO.Path]::GetFullPath($target)
      if (-not (Test-Path -LiteralPath $target)) { throw ('链接目标不存在：' + $link.FullName + ' -> ' + $target) }
      $temp = $link.FullName + '.deref'
      if (Test-Path -LiteralPath $temp) { [System.IO.Directory]::Delete($temp, $true) }
      if ($link.PSIsContainer) {
        $null = New-Item -ItemType Directory -Force -Path $temp
        if ($target.StartsWith($repoPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
          # 仓库内的 workspace 包：只需要 package.json（ESM/exports 判定）与打包产物 dist，
          # 绝不把源码、node_modules 或 apps 目录整体拖进绿色包。
          Copy-File (Join-Path $target 'package.json') (Join-Path $temp 'package.json')
          if ($target.StartsWith($packagesPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and
              (Test-Path -LiteralPath (Join-Path $target 'dist'))) {
            Copy-Tree (Join-Path $target 'dist') (Join-Path $temp 'dist')
          }
        } else {
          Copy-Tree $target $temp
        }
        [System.IO.Directory]::Delete($link.FullName, $false)
        Move-Item -LiteralPath $temp -Destination $link.FullName
      } else {
        Copy-Item -LiteralPath $target -Destination $temp -Force
        Remove-Item -LiteralPath $link.FullName -Force
        Move-Item -LiteralPath $temp -Destination $link.FullName
      }
    }
  }
  $remaining = @(Get-ChildItem -LiteralPath $Root -Recurse -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.LinkType -eq 'Junction' -or $_.LinkType -eq 'SymbolicLink' })
  if ($remaining.Count -gt 0) { throw ('依赖目录仍存在软链接，无法整包拷贝：' + $remaining[0].FullName) }
}

function Get-SizeMB([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return 0 }
  $sum = (Get-ChildItem -LiteralPath $Path -Recurse -File -Force -ErrorAction SilentlyContinue |
    Measure-Object -Property Length -Sum).Sum
  if ($null -eq $sum) { return 0 }
  return [math]::Round($sum / 1MB, 1)
}

# ── 探测 Node / pnpm ──────────────────────────────────────────────────────────
function Find-HostedNodeExe {
  if ($NodeExe -and (Test-Path -LiteralPath $NodeExe)) { return (Resolve-Path -LiteralPath $NodeExe).Path }
  if ($NodeRuntimeDir -and (Test-Path -LiteralPath (Join-Path $NodeRuntimeDir 'bin\node.exe'))) {
    return (Join-Path $NodeRuntimeDir 'bin\node.exe')
  }
  $fromPath = Get-Command node -ErrorAction SilentlyContinue
  # 只接受真正的 node.exe；PATH 里若有 node.cmd 之类的包装脚本，交给后面的 .dsh 运行时探测
  if ($fromPath -and $fromPath.Source -and ((Split-Path -Leaf $fromPath.Source) -eq 'node.exe')) {
    return $fromPath.Source
  }
  $dshRoot = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes'
  if (Test-Path -LiteralPath $dshRoot) {
    $candidate = Get-ChildItem -LiteralPath $dshRoot -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'dependencies\node\bin\node.exe' } |
      Where-Object { Test-Path -LiteralPath $_ } |
      Select-Object -First 1
    if ($candidate) { return $candidate }
  }
  return $null
}

function Find-NodeRuntimeDir([string]$HostNodeExe) {
  if ($NodeRuntimeDir -and (Test-Path -LiteralPath (Join-Path $NodeRuntimeDir 'bin\node.exe'))) {
    return (Resolve-Path -LiteralPath $NodeRuntimeDir).Path
  }
  $dshRoot = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes'
  if (Test-Path -LiteralPath $dshRoot) {
    $candidate = Get-ChildItem -LiteralPath $dshRoot -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'dependencies\node' } |
      Where-Object { Test-Path -LiteralPath (Join-Path $_ 'bin\node.exe') } |
      Select-Object -First 1
    if ($candidate) { return $candidate }
  }
  # 本机 Node 安装目录形如 <root>\node.exe 或 <root>\bin\node.exe
  if ($HostNodeExe) {
    $dir = Split-Path -Parent $HostNodeExe
    if ((Split-Path -Leaf $dir) -eq 'bin') { $dir = Split-Path -Parent $dir }
    if (Test-Path -LiteralPath (Join-Path $dir 'bin\node.exe')) { return $dir }
  }
  return $null
}

function Find-PythonRuntimeDir {
  if ($PythonRuntimeDir) {
    if (-not (Test-Path -LiteralPath (Join-Path $PythonRuntimeDir 'python.exe'))) {
      throw ('指定的 Python 运行时缺少 python.exe：' + $PythonRuntimeDir)
    }
    return (Resolve-Path -LiteralPath $PythonRuntimeDir).Path
  }
  # 优先用部署环境（DSH）自带、已装 python-docx/Pillow 的 Python 3.12。
  $dshRoot = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes'
  if (Test-Path -LiteralPath $dshRoot) {
    $candidate = Get-ChildItem -LiteralPath $dshRoot -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'dependencies\python' } |
      Where-Object { Test-Path -LiteralPath (Join-Path $_ 'python.exe') } |
      Select-Object -First 1
    if ($candidate) { return $candidate }
  }
  # 本机安装的 Python：<root>\python.exe，需自行确认已装 python-docx。
  foreach ($parent in @((Join-Path $env:LOCALAPPDATA 'Programs\Python'), $env:ProgramFiles)) {
    if (-not $parent) { continue }
    $candidate = Get-ChildItem -LiteralPath $parent -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'python.exe' } |
      Where-Object { Test-Path -LiteralPath $_ } |
      Select-Object -First 1
    if ($candidate) { return $candidate }
  }
  return $null
}

function Resolve-PopplerSource([string]$Path) {
  if (-not $Path -or -not (Test-Path -LiteralPath $Path)) { return $null }
  $full = (Resolve-Path -LiteralPath $Path).Path
  if (Test-Path -LiteralPath (Join-Path $full 'Library\bin\pdftoppm.exe')) { return $full }
  if (Test-Path -LiteralPath (Join-Path $full 'bin\pdftoppm.exe')) { return $full }
  return $null
}

function Find-PopplerRuntimeDir {
  if ($PopplerRuntimeDir) {
    $resolved = Resolve-PopplerSource $PopplerRuntimeDir
    if (-not $resolved) { throw ('指定的 Poppler 目录缺少 Library\bin\pdftoppm.exe 或 bin\pdftoppm.exe：' + $PopplerRuntimeDir) }
    return $resolved
  }
  $cacheRoot = Join-Path $env:LOCALAPPDATA 'lianyue-portable-cache\poppler'
  if (Test-Path -LiteralPath $cacheRoot) {
    $direct = Resolve-PopplerSource $cacheRoot
    if ($direct) { return $direct }
    $runtime = Join-Path $cacheRoot 'runtime'
    $resolved = Resolve-PopplerSource $runtime
    if ($resolved) { return $resolved }
    $extracted = Join-Path $cacheRoot 'extracted'
    if (Test-Path -LiteralPath $extracted) {
      foreach ($dir in @(Get-ChildItem -LiteralPath $extracted -Directory -ErrorAction SilentlyContinue)) {
        $resolved = Resolve-PopplerSource $dir.FullName
        if ($resolved) { return $resolved }
      }
    }
  }
  return $null
}

function Find-LibreOfficeRuntimeDir {
  if ($LibreOfficeRuntimeDir) {
    if (-not (Test-Path -LiteralPath (Join-Path $LibreOfficeRuntimeDir 'program\soffice.com'))) {
      throw ('指定的 LibreOffice 目录缺少 program\soffice.com：' + $LibreOfficeRuntimeDir)
    }
    return (Resolve-Path -LiteralPath $LibreOfficeRuntimeDir).Path
  }
  $candidates = @()
  if ($env:LOCALAPPDATA) {
    $candidates += Join-Path $env:LOCALAPPDATA 'lianyue-portable-cache\libreoffice'
    $candidates += Join-Path $env:LOCALAPPDATA 'Programs\LibreOffice'
  }
  if ($env:ProgramFiles) { $candidates += Join-Path $env:ProgramFiles 'LibreOffice' }
  if (${env:ProgramFiles(x86)}) { $candidates += Join-Path ${env:ProgramFiles(x86)} 'LibreOffice' }
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'program\soffice.com'))) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }
  }
  return $null
}

function Find-PnpmScript {
  if ($PnpmScript) {
    if (-not (Test-Path -LiteralPath $PnpmScript)) { throw ("指定的 pnpm 入口不存在：" + $PnpmScript) }
    return (Resolve-Path -LiteralPath $PnpmScript).Path
  }
  $dshRoot = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes'
  if (Test-Path -LiteralPath $dshRoot) {
    $candidate = Get-ChildItem -LiteralPath $dshRoot -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName 'dependencies\pnpm\bin\pnpm.mjs' } |
      Where-Object { Test-Path -LiteralPath $_ } |
      Select-Object -First 1
    if ($candidate) { return $candidate }
  }
  return $null
}

function Invoke-Pnpm {
  param([string[]]$PnpmArguments)
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    if ($script:pnpmMjs) {
      & $script:hostNode @($script:pnpmMjs) @PnpmArguments
    } else {
      $pnpmCmd = Get-Command pnpm -ErrorAction SilentlyContinue
      if (-not $pnpmCmd) { throw '未找到 pnpm（可通过 -PnpmScript 指定 pnpm.mjs，或把 pnpm 加入 PATH）' }
      & $pnpmCmd.Source @PnpmArguments
    }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($code -ne 0) { throw ("pnpm 执行失败（退出码 " + $code + "）：pnpm " + ($PnpmArguments -join ' ')) }
}

# ── 1. 环境与源码检查 ─────────────────────────────────────────────────────────
Write-Host '============================================' -ForegroundColor Green
Write-Host '  连越律师工作台 · Windows 绿色包构建' -ForegroundColor Green
Write-Host '============================================' -ForegroundColor Green

Assert-Path (Join-Path $repoRoot 'package.json') '仓库根 package.json'
Assert-Path $launcherSource '启动器源码'

$hostNode = Find-HostedNodeExe
if (-not $hostNode) { throw '未找到 node.exe：请用 -NodeExe 指定，或安装 Node.js 20 以上版本' }
$script:hostNode = $hostNode
$script:pnpmMjs = Find-PnpmScript
$nodeRuntime = Find-NodeRuntimeDir $hostNode
if (-not $nodeRuntime) { throw '未找到可打入包内的 Node 运行时目录（应包含 bin\node.exe）：请用 -NodeRuntimeDir 指定' }
$pythonRuntime = Find-PythonRuntimeDir
if (-not $pythonRuntime) {
  throw '未找到可打入包内的 Python 运行时（需含 python.exe 与 python-docx）：请用 -PythonRuntimeDir 指定，或先安装 Python 3.12 并 pip install python-docx'
}
$popplerRuntime = Find-PopplerRuntimeDir
if (-not $popplerRuntime) {
  throw '未找到可打入包内的 Poppler（需含 Library\bin\pdftoppm.exe）。请下载 oschwartz10612.Poppler 26.09.0-0 解压到 %LOCALAPPDATA%\lianyue-portable-cache\poppler\extracted，或用 -PopplerRuntimeDir 指定'
}
$libreOfficeRuntime = Find-LibreOfficeRuntimeDir
if (-not $libreOfficeRuntime) {
  throw '未找到可打入包内的完整 LibreOffice（需含 program\soffice.com）。请用 -LibreOfficeRuntimeDir 指定安装目录'
}

$nodeBinDir = Split-Path -Parent $hostNode
$pnpmShimDir = Join-Path $env:USERPROFILE '.dsh\pnpm-shim'
$env:PATH = $nodeBinDir + ';' + $pnpmShimDir + ';' + $env:PATH

Write-Info ('仓库根目录   ' + $repoRoot)
Write-Info ('node         ' + $hostNode + ' (' + (& $hostNode --version) + ')')
Write-Info ('pnpm         ' + ($(if ($script:pnpmMjs) { $script:pnpmMjs } else { 'PATH 中的 pnpm' })))
Write-Info ('内置运行时   ' + $nodeRuntime)
Write-Info ('内置 Python  ' + $pythonRuntime)
Write-Info ('内置 Poppler ' + $popplerRuntime)
Write-Info ('内置 LibreOffice ' + $libreOfficeRuntime)

$requiredOutputs = @(
  'apps\server\dist\index.js',
  'apps\web\dist\index.html',
  'packages\shared\dist\index.js',
  'packages\legal-mcp\dist\index.js'
)

# ── 2. 构建 ───────────────────────────────────────────────────────────────────
if ($SkipBuild) {
  Write-Step '跳过构建（-SkipBuild），直接使用现有 dist 产物'
} else {
  Write-Step '构建工作区（pnpm build：shared → legal-mcp → server → web）'
  Push-Location $repoRoot
  try {
    Invoke-Pnpm @('build')
  } finally {
    Pop-Location
  }
}
foreach ($relative in $requiredOutputs) {
  Assert-Path (Join-Path $repoRoot $relative) ('构建产物')
}

# ── 3. 生产依赖（hoisted、无软链，可整体拷贝）─────────────────────────────────
if (-not $DepsCache) { $DepsCache = Join-Path $env:LOCALAPPDATA 'lianyue-portable-cache' }
$depTree = Join-Path $DepsCache 'node_modules'
$marker = Join-Path $DepsCache '.deploy-ok'

function Get-FileHashOrEmpty([string]$Path) {
  if (Test-Path -LiteralPath $Path) { return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash }
  return ''
}

# 缓存里的 workspace 包（@litigation/shared、legal-mcp）是 deploy 那一刻的样子。仓库里这些包重建后
# 若继续复用缓存，会打出一个「能打包、一启动就 SyntaxError」的坏包——v0.143 实际踩到过：
# shared 缺 formatSseComment，包内服务启动即崩。这里按 dist 内容比对，不一致就自动重建依赖。
$workspaceDrift = $false
foreach ($workspacePkg in @('shared', 'legal-mcp')) {
  $repoDist = Join-Path $repoRoot ('packages\' + $workspacePkg + '\dist\index.js')
  $cacheDist = Join-Path $depTree ('@litigation\' + $workspacePkg + '\dist\index.js')
  if ((Get-FileHashOrEmpty $repoDist) -ne (Get-FileHashOrEmpty $cacheDist)) {
    $workspaceDrift = $true
    Write-Info ('缓存中的 @litigation/' + $workspacePkg + ' 与仓库产物不一致，将自动重新生成生产依赖')
  }
}

$reuseDeps = (Test-Path -LiteralPath $marker) -and (Test-Path -LiteralPath (Join-Path $depTree '@deepseek-ai\dsh\lib\bin.js')) -and (-not $RefreshDeps) -and (-not $workspaceDrift)
if ($reuseDeps) {
  Write-Step ('复用已缓存的生产依赖：' + $depTree)
  Write-Info '如需按当前 lockfile 重新生成，请加 -RefreshDeps'
} else {
  Write-Step '生成生产依赖（pnpm deploy --prod --legacy，hoisted 布局、真实文件）'
  $deployTarget = Join-Path $DepsCache 'deploy'
  Remove-Directory $deployTarget
  $null = New-Item -ItemType Directory -Force -Path $DepsCache
  Push-Location $repoRoot
  try {
    Invoke-Pnpm @(
      '--filter', '@litigation/server', 'deploy', '--prod', '--legacy',
      '--config.node-linker=hoisted', '--config.package-import-method=copy',
      $deployTarget
    )
  } finally {
    Pop-Location
  }
  $deployedModules = Join-Path $deployTarget 'node_modules'
  Assert-Path $deployedModules 'pnpm deploy 产出的 node_modules'
  Remove-Directory $depTree
  Move-Item -LiteralPath $deployedModules -Destination $depTree
  Remove-Directory $deployTarget
  Set-Content -LiteralPath $marker -Value (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') -Encoding ASCII
}

# pnpm deploy 会把仓库内 workspace 包以 junction 形式链进 node_modules，这里统一落成真实文件
Resolve-DependencyLinks $depTree $repoRoot

foreach ($relative in @('@deepseek-ai\dsh\lib\bin.js', '@litigation\shared\dist\index.js', 'fastify\package.json', '@fastify\static\package.json')) {
  Assert-Path (Join-Path $depTree $relative) '生产依赖'
}

# ── 4. 组装绿色包 ────────────────────────────────────────────────────────────
if (-not $OutDir) { $OutDir = Join-Path $repoRoot 'dist-portable' }
$versionRoot = Join-Path $OutDir $Version
$appDir = Join-Path $versionRoot $packageName

Write-Step ('组装绿色包：' + $appDir)
Remove-Directory $versionRoot
$null = New-Item -ItemType Directory -Force -Path $appDir

# 4.1 构建产物与运行时资源
Copy-Tree (Join-Path $repoRoot 'apps\server\dist') (Join-Path $appDir 'apps\server\dist')
Copy-Tree (Join-Path $repoRoot 'apps\server\vendor') (Join-Path $appDir 'apps\server\vendor')
Copy-Tree (Join-Path $repoRoot 'apps\server\assets') (Join-Path $appDir 'apps\server\assets')
Copy-Tree (Join-Path $repoRoot 'apps\web\dist') (Join-Path $appDir 'apps\web\dist')
Copy-Tree (Join-Path $repoRoot 'packages\shared\dist') (Join-Path $appDir 'packages\shared\dist')
Copy-Tree (Join-Path $repoRoot 'packages\legal-mcp\dist') (Join-Path $appDir 'packages\legal-mcp\dist')
Copy-Tree (Join-Path $repoRoot 'skills') (Join-Path $appDir 'skills')

# 4.2 各包 package.json：ESM 判定与 @litigation/shared 的 exports 依赖它们
foreach ($pkg in @('apps\server', 'apps\web', 'packages\shared', 'packages\legal-mcp')) {
  Copy-File (Join-Path $repoRoot ($pkg + '\package.json')) (Join-Path $appDir ($pkg + '\package.json'))
}

# 4.3 运行期脚本（微信证据收集等）
Copy-File (Join-Path $repoRoot 'scripts\wechat-case-evidence.mjs') (Join-Path $appDir 'scripts\wechat-case-evidence.mjs')

# 4.4 生产依赖与内置 Node
Copy-Tree $depTree (Join-Path $appDir 'node_modules')
Copy-Tree $nodeRuntime (Join-Path $appDir 'runtime\node')
# 4.4b 内置 Python：委托手续生成器、MQC 时间轴与立案台账都依赖 python-docx
Copy-Tree $pythonRuntime (Join-Path $appDir 'runtime\python')
# 4.4c 内置 Poppler：pdftoppm + 依赖 DLL + poppler-data（含许可文件）
if (Test-Path -LiteralPath (Join-Path $popplerRuntime 'Library\bin\pdftoppm.exe')) {
  Copy-Tree (Join-Path $popplerRuntime 'Library\bin') (Join-Path $appDir 'runtime\poppler\bin')
  Copy-Tree (Join-Path $popplerRuntime 'share\poppler') (Join-Path $appDir 'runtime\poppler\share\poppler')
} else {
  Copy-Tree (Join-Path $popplerRuntime 'bin') (Join-Path $appDir 'runtime\poppler\bin')
  if (Test-Path -LiteralPath (Join-Path $popplerRuntime 'share\poppler')) {
    Copy-Tree (Join-Path $popplerRuntime 'share\poppler') (Join-Path $appDir 'runtime\poppler\share\poppler')
  }
}
# 4.4d 内置完整 LibreOffice（不裁剪）
Copy-Tree $libreOfficeRuntime (Join-Path $appDir 'runtime\libreoffice')

# 4.5 用户可见文件（真正的 .env 一律不打包）
Copy-File (Join-Path $repoRoot '.env.example') (Join-Path $appDir '.env.example')
Copy-File $readmeSource (Join-Path $appDir '启动说明.txt')

# 4.6 编译启动器
Write-Step '编译「启动工作台.exe」（.NET Framework csc.exe）'
$cscCandidates = @(
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
  (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
)
$csc = $cscCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $csc) { throw '未找到 .NET Framework 编译器 csc.exe（系统缺少 .NET Framework 4.x）' }
$launcherPath = Join-Path $appDir '启动工作台.exe'
$previousEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
  & $csc /nologo /target:exe /platform:anycpu /optimize+ /codepage:65001 ('/out:' + $launcherPath) $launcherSource
  $cscCode = $LASTEXITCODE
} finally {
  $ErrorActionPreference = $previousEap
}
if ($cscCode -ne 0) { throw ('启动器编译失败（csc 退出码 ' + $cscCode + '）') }
Assert-Path $launcherPath '启动工作台.exe'

# 4.7 打包冒烟（必须）：用包内 node 真启一次，要求 /api/health 200。
#     专治「依赖缓存里的 workspace 包是旧的」这类打完包才发现的问题——包能打出来，
#     但一启动就 SyntaxError。冒烟失败直接让构建失败，不产出坏包。
Write-Step '打包冒烟：用包内运行时启动一次并校验 /api/health'
$smokePort = 3310 + (Get-Random -Minimum 0 -Maximum 190)
$smokeRoot = Join-Path (Split-Path -Parent $appDir) ('.smoke-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$null = New-Item -ItemType Directory -Force -Path $smokeRoot
$smokeOut = Join-Path $smokeRoot 'server.log'
$smokeErr = Join-Path $smokeRoot 'server.err'
$prevPort = $env:PORT
$prevStorage = $env:CASE_STORAGE_ROOT
$smokeProc = $null
try {
  $env:PORT = [string]$smokePort
  $env:CASE_STORAGE_ROOT = Join-Path $smokeRoot 'storage'
  $smokeProc = Start-Process -FilePath (Join-Path $appDir 'runtime\node\bin\node.exe') `
    -ArgumentList ('"' + (Join-Path $appDir 'apps\server\dist\index.js') + '"') `
    -WorkingDirectory $appDir -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $smokeOut -RedirectStandardError $smokeErr
  $smokeOk = $false
  for ($smokeAttempt = 0; $smokeAttempt -lt 120; $smokeAttempt++) {
    Start-Sleep -Milliseconds 250
    try {
      $smokeProbe = Invoke-WebRequest -Uri ('http://127.0.0.1:' + $smokePort + '/api/health') -UseBasicParsing -TimeoutSec 2
      if ($smokeProbe.StatusCode -eq 200) { $smokeOk = $true; break }
    } catch { }
    if ($smokeProc.HasExited) { break }
  }
  if (-not $smokeOk) {
    $detail = ''
    if (Test-Path -LiteralPath $smokeErr) { $detail = Get-Content -LiteralPath $smokeErr -Raw -ErrorAction SilentlyContinue }
    if (-not $detail -and (Test-Path -LiteralPath $smokeOut)) { $detail = Get-Content -LiteralPath $smokeOut -Raw -ErrorAction SilentlyContinue }
    throw ('打包冒烟失败：包内服务未能就绪（端口 ' + $smokePort + '）。' + [Environment]::NewLine + $detail)
  }
  Write-Info ('包内服务就绪（端口 ' + $smokePort + '，/api/health 200）')
} finally {
  if ($smokeProc -and -not $smokeProc.HasExited) { try { $smokeProc.Kill() } catch { } }
  $env:PORT = $prevPort
  $env:CASE_STORAGE_ROOT = $prevStorage
  Remove-Item -LiteralPath $smokeRoot -Recurse -Force -ErrorAction SilentlyContinue
}

# 4.7b 内置运行时冒烟：版本 + 合成 Office→PDF→PNG（含中文、空格路径）。
Write-Step '内置运行时冒烟：Poppler / LibreOffice 版本与 Office→PDF→PNG 转换'
$pdftoppmExe = Join-Path $appDir 'runtime\poppler\bin\pdftoppm.exe'
$sofficeExe = Join-Path $appDir 'runtime\libreoffice\program\soffice.com'
$pythonExe = Join-Path $appDir 'runtime\python\python.exe'
$convertRoot = Join-Path (Split-Path -Parent $appDir) ('.convert-smoke-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$sampleDir = Join-Path $convertRoot '中文 样例'
$null = New-Item -ItemType Directory -Force -Path $sampleDir
$prevNativeEap = $ErrorActionPreference
try {
  $ErrorActionPreference = 'Continue'
  $popplerVersion = (& $pdftoppmExe -v 2>&1 | Out-String)
  $popplerExit = $LASTEXITCODE
  if ($popplerExit -ne 0) { throw ('内置 pdftoppm -v 失败（退出码 ' + $popplerExit + '）：' + $popplerVersion) }
  Write-Info (($popplerVersion -split "`r?`n" | Where-Object { $_ -match 'pdftoppm version' } | Select-Object -First 1))

  $sofficeVersion = (& $sofficeExe --version 2>&1 | Out-String)
  $sofficeExit = $LASTEXITCODE
  if ($sofficeExit -ne 0 -or $sofficeVersion -notmatch 'LibreOffice') {
    throw ('内置 soffice.com --version 失败（退出码 ' + $sofficeExit + '）：' + $sofficeVersion)
  }
  Write-Info (($sofficeVersion -split "`r?`n" | Where-Object { $_ -match 'LibreOffice' } | Select-Object -First 1))

  $genScript = Join-Path $convertRoot 'make_samples.py'
  $genContent = @'
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
import os
import sys
out = sys.argv[1]
doc = Document()
doc.add_paragraph("连越律师工作台内置 LibreOffice/Poppler 转换测试")
doc.save(os.path.join(out, "合同 样例.docx"))
wb = Workbook()
wb.active["A1"] = "转换测试"
wb.save(os.path.join(out, "台账 样例.xlsx"))
prs = Presentation()
slide = prs.slides.add_slide(prs.slide_layouts[5])
slide.shapes.title.text = "转换测试"
prs.save(os.path.join(out, "汇报 样例.pptx"))
'@
  Set-Content -LiteralPath $genScript -Value $genContent -Encoding UTF8
  & $pythonExe $genScript $sampleDir
  if ($LASTEXITCODE -ne 0) { throw ('合成 Office 样例失败（退出码 ' + $LASTEXITCODE + '）') }

  $profileDir = Join-Path $sampleDir 'lo profile'
  $null = New-Item -ItemType Directory -Force -Path $profileDir
  $profileUrl = ([System.Uri]$profileDir).AbsoluteUri
  foreach ($sample in @(Get-ChildItem -LiteralPath $sampleDir -File)) {
    & $sofficeExe ("-env:UserInstallation=" + $profileUrl) '--headless' '--convert-to' 'pdf' '--outdir' $sampleDir $sample.FullName | Out-Null
    $convExit = $LASTEXITCODE
    $pdfPath = Join-Path $sampleDir ($sample.BaseName + '.pdf')
    if ($convExit -ne 0 -or -not (Test-Path -LiteralPath $pdfPath)) {
      throw ('LibreOffice 转换失败：' + $sample.Name + '（退出码 ' + $convExit + '）')
    }
    $pngPrefix = Join-Path $sampleDir ($sample.BaseName + '-page')
    & $pdftoppmExe '-png' '-r' '72' '-f' '1' '-l' '1' $pdfPath $pngPrefix | Out-Null
    $pngExit = $LASTEXITCODE
    $png = Get-ChildItem -LiteralPath $sampleDir -Filter ($sample.BaseName + '-page*.png') -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pngExit -ne 0 -or -not $png) { throw ('Poppler 渲染失败：' + $sample.Name + '（退出码 ' + $pngExit + '）') }
    Write-Info ('✓ ' + $sample.Name + ' → PDF → PNG')
  }
} finally {
  $ErrorActionPreference = $prevNativeEap
  Remove-Item -LiteralPath $convertRoot -Recurse -Force -ErrorAction SilentlyContinue
}

# ── 5. 校验与体积报告 ────────────────────────────────────────────────────────
Write-Step '校验产物完整性'
$mustExist = @(
  '启动工作台.exe',
  '启动说明.txt',
  '.env.example',
  'runtime\node\bin\node.exe',
  'runtime\python\python.exe',
  'runtime\poppler\bin\pdftoppm.exe',
  'runtime\poppler\share\poppler\COPYING',
  'runtime\libreoffice\program\soffice.com',
  'skills\contract-review-3.4.1\SKILL.md',
  'skills\build-evidence-bundle\SKILL.md',
  'node_modules\fastify\package.json',
  'node_modules\@deepseek-ai\dsh\lib\bin.js',
  'apps\server\dist\index.js',
  'apps\server\assets\templates\registry.json',
  'apps\web\dist\index.html',
  'packages\shared\dist\index.js',
  'packages\legal-mcp\dist\index.js',
  'skills',
  'scripts\wechat-case-evidence.mjs'
)
foreach ($relative in $mustExist) {
  Assert-Path (Join-Path $appDir $relative) '绿色包内容'
  Write-Info ('✓ ' + $relative)
}
if (Test-Path -LiteralPath (Join-Path $appDir '.env')) {
  throw '包内出现了真实 .env，禁止打包用户密钥，请检查脚本'
}

$reportRows = @()
foreach ($entry in @(
  'apps\server\dist', 'apps\server\vendor', 'apps\server\assets', 'apps\web\dist', 'packages\shared\dist',
  'packages\legal-mcp\dist', 'skills', 'runtime\node', 'runtime\python', 'runtime\poppler',
  'runtime\libreoffice', 'node_modules'
)) {
  $reportRows += [pscustomobject]@{ 目录 = $entry; 体积MB = (Get-SizeMB (Join-Path $appDir $entry)) }
}
$totalMB = Get-SizeMB $appDir
$reportRows += [pscustomobject]@{ 目录 = '（整包合计）'; 体积MB = $totalMB }

Write-Step '绿色包构建完成'
Write-Host ''
Write-Host ('  产物目录: ' + $appDir) -ForegroundColor Green
Write-Host ('  整包体积: ' + $totalMB + ' MB') -ForegroundColor Green
Write-Host ''
$reportRows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Write-Host '  下一步：双击「启动工作台.exe」；首次使用先从 .env.example 复制出 .env 填写模型 Key。' -ForegroundColor Yellow
