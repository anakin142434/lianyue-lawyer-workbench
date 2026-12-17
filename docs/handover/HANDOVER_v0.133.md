# HANDOVER v0.133（2026-12-17）— 绿色包移植与内置 Poppler/LibreOffice 运行时

> **性质**：工作交接（非发布）；分支 `fix/win-test-compat`，PR #1 仍未合并。本轮已本地提交，未改 `main`、未打 tag、未推送。
> **本轮范围**：按用户确认以 `lianyue-lawyer-workbench-git` 为发布线，把 `main` 的绿色包构建脚本/启动器移植过来，内置 Poppler 与完整 LibreOffice，打通目标软件、技能与本机工作区之外的绿色包。

## 一、本轮改动目标与设计思路

1. 用户确认发布线：**git 线**（`fix/win-test-compat`），不再同时改旧 `main` 副本。
2. 按上一轮 `REMAINING_WORK_v0.132` 的 P1–P4 实施：Poppler portable 内置、完整 LibreOffice（不裁剪）内置、打包脚本/启动器/服务端探测接线、`build-evidence-bundle` 联调。
3. 不写死盘符：启动器按自身目录计算 `<app>` 并注入环境变量；服务端按 `WORKSPACE_ROOT` 与 `LIBREOFFICE_BIN` 探测；技能已支持 `--app-root`/`LIANYUE_WORKBENCH_ROOT`。
4. 技能改为**随绿色包分发**：把 `contract-review-3.4.1` 与 `build-evidence-bundle` 复制进仓库 `skills\`，由既有构建步骤整体进包；不修改 `_craft_meta.json`。
5. 同时补两个实测发现的必要修复：git 线 Windows DSH 启动方式（`.bin/dsh` 不能直接 spawn）；绿色包漏复制 `apps\server\assets` 导致模板注册表读取失败。

## 二、变更模块与文件清单

### 2.1 新增/移植（本仓库）
- `scripts\build-portable.ps1`（从 main 移植并改造）：新增 `-PopplerRuntimeDir`、`-LibreOfficeRuntimeDir`（不传时自动探测构建缓存/本机安装）；复制 `runtime\poppler`、`runtime\libreoffice`、`apps\server\assets`；打包冒烟新增 pdftoppm/soffice 版本检查与 DOCX/XLSX/PPTX → PDF → PNG 合成转换；`mustExist` 与体积报告同步扩充。
- `scripts\launcher\Program.cs`（从 main 移植并改造）：按自身目录设置 `LIANYUE_WORKBENCH_ROOT`、`LIBREOFFICE_BIN`、`PDFTOPPM_BIN`、`CONTRACT_REVIEW_PYTHON`（均在 `.env` 未显式指定时注入），并把 `runtime\python` 前置到子进程进程级 PATH；不写系统 PATH。
- `scripts\portable\启动说明.txt`（从 main 移植并更新）：说明内置 Python/Poppler/LibreOffice、随包技能与可选环境变量。
- `apps\server\src\libreOfficeRuntime.ts` 及 `apps\server\src\tests\libreOfficeRuntime.test.ts`（从 main 移植）：Windows 孤儿 soffice 进程识别、清理、profile 命令行解析。
- `apps\server\src\tests\libreOfficeDetection.test.ts`：新增 LibreOffice 探测优先级与 DSH 启动解析测试（6 项）。
- `skills\contract-review-3.4.1\`（44 文件，3.4.1）与 `skills\build-evidence-bundle\`（33 文件，19.0.1）：原样复制自 `C:\Users\52913\.dsh\skills\`，保留路径适配后的 `office_capabilities.py`/`convert_office.py`/测试/文档。

### 2.2 修改（本仓库）
- `apps\server\src\config.ts`：`detectLibreOffice()` 改为导出纯函数（可注入 platform/env/appRoot），优先级 `LIBREOFFICE_BIN` > 包内 `runtime/libreoffice` > Windows 安装目录 > macOS/Linux 常见路径；Windows 包内/安装候选优先 `soffice.com`。
- `apps\server\src\docParser.ts`：`convertViaLibreOffice` 改用 `pathToFileURL(profileDir)` 生成 Windows 合法 profile URL；调用孤儿 soffice 清理；加 `windowsHide`。
- `apps\server\src\wechatChannel\diskSearch.ts`：旧版 Word 文本兜底转换也使用独立 profile URL，避免与其他实例冲突并清理临时 profile。
- `apps\server\src\dshBridge.ts`：`resolveDshBin` 改为 `resolveDshLaunch`，优先 `process.execPath + @deepseek-ai/dsh/lib/bin.js`，修复 Windows 绿色包无法 spawn `.bin/dsh` 的问题；空环境回退 `dsh.cmd`（Win）/`dsh`。
- `.gitignore`：新增 `dist-portable/`、`runtime/`。

## 三、接口 / 数据结构 / 配置变更

### 3.1 绿色包布局（`<app>` = `<OutDir>\<Version>\连越工作台`）
```
<app>\
├─ 启动工作台.exe
├─ runtime\node\bin\node.exe
├─ runtime\python\python.exe
├─ runtime\poppler\bin\pdftoppm.exe (+DLL/poppler-data; share\poppler 含 COPYING)
├─ runtime\libreoffice\program\soffice.com (+完整 LibreOffice 26.8.3.1，19465 文件)
├─ skills\contract-review-3.4.1\、skills\build-evidence-bundle\（另含原有内置技能）
├─ apps\server\dist / vendor / assets
└─ node_modules\ …
```
- 运行时源（不进 git）：`%LOCALAPPDATA%\lianyue-portable-cache\poppler\extracted\poppler-26.09.0`（Poppler 26.09.0-0 portable zip，SHA256 `7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0`）；本机完整 LibreOffice 26.8.3.1 位于 `%LOCALAPPDATA%\Programs\LibreOffice`。
- 构建参数：`-OutDir` 指定产物根目录；`-PopplerRuntimeDir` 可指定 Poppler 解压根/含 `bin\pdftoppm.exe` 的目录；`-LibreOfficeRuntimeDir` 可指定完整 LibreOffice 目录；`-SkipBuild`、`-RefreshDeps` 等沿用。

### 3.2 环境变量
- 启动器向 server 子进程注入：`LIANYUE_WORKBENCH_ROOT=<app>`、`LIBREOFFICE_BIN=<app>\runtime\libreoffice\program\soffice.com`、`PDFTOPPM_BIN=<app>\runtime\poppler\bin\pdftoppm.exe`、`CONTRACT_REVIEW_PYTHON=<app>\runtime\python\python.exe`；并在 `.env` 未设置时设置 `PYTHON_BIN`。
- `.env` 已显式配置同名键时保留 `.env` 值；`runtime\python` 会前置到 server 子进程 PATH（仅进程级），让技能的 `python scripts\...` 可用。
- DSH 子进程通过 `dshBridge` 的 `{ ...process.env }` 自动继承上述变量，无需额外传参。

### 3.3 服务端探测
- LibreOffice：见 2.2；`hasLibreOffice` 在设置接口中反映探测结果。
- PDF 渲染器（git 线已有）：`PDFTOPPM_BIN` > `<app>/runtime/poppler/bin`（也兼容 `tools/poppler/bin`）> PATH > PyMuPDF。
- 技能侧：`office_capabilities.py`/`convert_office.py` 已有显式参数 > 环境变量 > `--app-root`/`LIANYUE_WORKBENCH_ROOT` > PATH 的解析，未再重复修改。

## 四、验证记录（2026-12-17 实测）

### 4.1 依赖与编译
- 仓库移动后 `node_modules` 内软链指向旧路径，执行 `pnpm install --frozen-lockfile --config.storeDir=E:\.pnpm-store\v11`（CI=true）重建，exit 0；未完成该步骤时 `pnpm build` 会报 `tsc` 模块缺失。
- `pnpm --filter @litigation/server build` exit 0。
- 定向测试（libreOfficeDetection + libreOfficeRuntime + pdfRenderer）：**15 tests / 15 pass**。

### 4.2 全量测试
- 服务端（`pnpm test` 口径）：**546 tests / 500 pass / 44 fail / 2 skipped**。44 项失败分布在 22 个测试文件，均为既有 A/共享层 Windows 环境问题（`teamTodo` 17、`fullDiskScan` 3、`caseFilesAndStatus` 2、`localCaseScanner` 2、`caseFileTreeIntegrity` 2、`wechatChannel` 2 等）；B 侧（模块 4/5/6/7 与本轮改动文件）**0 失败**，本轮新增 11 项测试全部通过。
- Web：**108 tests / 108 pass**；MCP：**4 tests / 4 pass**。
- Python 生成器：**139 tests / 5 failures / 9 errors**（与 v0.131/v0.132 基线相同，集中在缺少 `@oai/artifact-tool`/`EXECUTION_NODE_BINARY` 的 `test_execution_application`）；Node 执行计算测试 **1/1 pass**。
- 说明：`pnpm test:all` 因服务端既有失败在第一步即退出，以上各套件为分别运行结果；`pnpm` 子命令需把 node 目录与 `~/.dsh/pnpm-shim` 加入 PATH。

### 4.3 绿色包构建与运行（工作区外路径）
- 命令：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1 -Version 0.133 -OutDir E:\lianyue-build`；最终产物 `E:\lianyue-build\0.133\连越工作台`，构建 exit 0，整包 **3207.7 MB**（node 89.7 / python 153.2 / poppler 102.1 / libreoffice 1530.5 / node_modules 1296.8 / 其他约 36）。
- 构建冒烟：包内 server `/api/health` 200；`pdftoppm version 26.09.0`；`LibreOffice 26.8.3.1`；合成 `合同 样例.docx`、`台账 样例.xlsx`、`汇报 样例.pptx` 均成功 → PDF → PNG。
- 将整包复制到 `C:\Users\52913\AppData\Local\Temp\连越工作台 验收`（另一盘符、路径含中文与空格）后用 `启动工作台.exe` 启动：启动器日志显示已注入内置 Python/LibreOffice/Poppler 的包内绝对路径；`/api/health` 200；`/api/settings` 的 `hasLibreOffice=true`。
- 最终包 `E:\lianyue-build\0.133\连越工作台` 再次经启动器启动：`/api/health` 200、`hasLibreOffice=true`；补齐 `apps\server\assets` 后模板注册表读取警告消失。
- 包内 server 探测（不设 `PDFTOPPM_BIN`/`LIBREOFFICE_BIN`/`LIANYUE_WORKBENCH_ROOT`）：`resolvePdftoppmBin()` 返回 `runtime\poppler\bin\pdftoppm.exe`（`kind=pdftoppm-bundled`）；`runtimeConfig.libreOfficeBin` 为包内 `runtime\libreoffice\program\soffice.com`。
- 临时验收用 `.env` 只包含测试 PORT 与测试案卷目录；未打包进仓库绿色包，仓库内无真实 `.env`。

### 4.4 技能联调（用绿色包内 Python/运行时）
- `build-evidence-bundle`：`office_capabilities.py --json --app-root <app>` → `office_to_pdf=available`（`soffice.com`，`discovery=bundled`）、`pdf_to_png=available`（`pdftoppm.exe`，`bundled`）、`executable_paths_exposed=false`；8 个自带测试全部 exit 0。
- `convert_office.py` 对合成 DOCX 转换成功，产出 `O001.pdf` 与 `O001-page-001.png`；其 exit 1 是技能按约定返回 `HOLD: office-provenance.json` 待人工确认，不是运行时不可用。
- `contract-review`：`runtime_check.py --require docx` exit 0；`test_lint.py`、`skill_selftest.py`（success/errors 0）、unittest **68 tests OK**；OCR 仍为 false（按上一轮约定先走工作台 OCR，不替技能配 tesseract）。
- `video` 能力仍为 unavailable（ffmpeg/ffprobe 未内置，不在本轮范围）；如需视频抽帧需另行决定是否内置。

## 五、新发现的坑与约束

1. **DSH 工作区 ACL 会让包内 LibreOffice 原地转换挂起**：本仓库位于 DSH 工作区，目录继承低完整性标签与 `Everyone:(仅容器继承)拒绝删除子项` 等 ACE；实测同一套 LibreOffice 文件（哈希逐一比对 19465 个文件完全一致）在工作区内 `E:\...\dist-portable\...` 转换会报 `0xc10 ... Io Write Code:16` 或挂起，复制到工作区外普通路径后立即成功。**不要据此判断运行时损坏；也不需要手改工作区 ACL**（DSH 沙箱环境约束）。在本工作区打包请用 `-OutDir E:\lianyue-build`（或任何工作区外普通目录），或将整包复制出工作区后再运行。脚本头部已加提示。
2. `soffice.com` 是 Windows 上必需入口；`soffice.exe --version` 无 stdout，能力探测/技能会误判。服务端探测对包内与 Windows 安装目录已优先 `.com`。
3. `scripts\build-portable.ps1` 在 Windows PowerShell 5.1 下必须保存为 **UTF-8 with BOM**；若用会剥离 BOM 的编辑工具修改，中文会被按 ANSI 解释并导致语法错误。
4. 仓库移动后必须重建 `node_modules`（旧软链指向旧路径，pnpm 提示 store 变化）；`pnpm test:all` 的子命令需要 PATH 中有 `node` 与 `pnpm` 垫片，否则报 `pnpm is not recognized`。
5. 绿色包需要复制 `apps\server\assets`（模板注册表）；漏复制会导致 `[templateRegistry] 模板注册表读取失败` 警告并影响模板治理/刑事阅卷模板。
6. Windows 绿色包不能直接 spawn `node_modules\.bin\dsh`（无扩展名 shell 脚本）；已改用 node 执行 `@deepseek-ai/dsh/lib/bin.js`，后续改动勿回退。
7. `LOCAL_SKILL_DIRS` 仍按 `split(':')` 解析，Windows 绝对路径会出问题；本轮为随包分发直接把技能放进 `<app>\skills`（工作台内置技能扫描根），该配置项后续若需使用应改为 `path.delimiter` 兼容处理。
8. 新增技能已进入仓库 `skills\`，同时本机 `C:\Users\52913\.dsh\skills\` 仍有副本；以后修改技能务必同步仓库副本与 DSH/WorkBuddy 副本，避免重新拷贝覆盖路径适配。

## 六、遗留待办与下一轮优先级

1. `fix/win-test-compat` 本轮提交仍为本地，未推送；PR #1（`feat/b0-docchain-module5`，v0.131）仍待 review/合并。
2. 模块 4：D-D3（真修订痕迹 vs 意见表+清洁版）、D-D4 仍待用户/律师；模块 7：D-D6 样板；模块 5：P0-5 模板缺口。
3. 绿色包如需对外分发：确认 Poppler（GPL-2.0-or-later 等）/LibreOffice（MPL/LGPL 等）许可与源码/许可证随附责任；当前包内已保留 `runtime\poppler\share\poppler\COPYING*` 与 `runtime\libreoffice\LICENSE.html`/`license.txt`/`NOTICE`。
4. 视频抽帧所需 ffmpeg/ffprobe 未内置；如需要再评估体积与许可。
5. 工作区内 `dist-portable` 曾因 ACL 失败留下部分产物（git 已忽略）；本工作区请以工作区外构建产物为准，清理前需用户确认。
6. Windows 既有 44 项 A/共享层测试失败仍由 A 侧/平台环境排期处理；`LOCAL_SKILL_DIRS` 分隔符问题、v0.131 的其他 A 侧接口 seam 一并跟踪。
7. 可在下一轮把本仓库绿色包构建命令写入常用操作说明，并考虑把外部构建产物复制/压缩后作为正式交付物（是否入库/归档由用户确认）。

## 七、提交与文件入口

- 本轮本地提交：`b11bd0b`（运行时/打包/服务端与测试）、`a4ddb53`（随包技能）；本交接文档及索引/版本表提交紧随其后。
- 未打 tag、未推送、未改 `main`、未重启 3090（本轮为绿色包构建与文档，未启动工作台 3090 服务）。
- 验收绿色包：`E:\lianyue-build\0.133\连越工作台`（工作区外）；仓库内 `dist-portable` 仅作为默认输出目录占位，当前部分产物受工作区 ACL 影响，不要作为可用交付物。
- 关键入口：`REMAINING_WORK_v0.133.md`；上一轮 `HANDOVER_v0.132.md`；`docs/handover/README.md`。
