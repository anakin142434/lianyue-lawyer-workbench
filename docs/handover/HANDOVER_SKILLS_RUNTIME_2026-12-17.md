# HANDOVER — WorkBuddy 技能迁移与目标软件内置运行时（2026-12-17，非发布版）

> **性质**：工作交接（非版本发布）。未改版本号、未打 tag。
> **新会话先读**：本文 + [`REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md`](REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md)；前序上下文见 [`HANDOVER_WIN_TEST_COMPAT_2026-12-17.md`](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)、[`B_INDEPENDENT_WORKLIST_v0.131.md`](B_INDEPENDENT_WORKLIST_v0.131.md)、[`b-side-v0.131/NOW-7_INTERFACE_LEDGER.md`](b-side-v0.131/NOW-7_INTERFACE_LEDGER.md)。

## 一、结论摘要

1. WorkBuddy 用户技能已完成筛选：**只迁移与 B 方向模块 4/6 对口的两个技能**到 DSH 用户技能库：
   - 模块 4 合同审查：`contract-review` 3.4.1 → `C:\Users\52913\.dsh\skills\contract-review-3.4.1`
   - 模块 6 案卷梳理/证据卷：`build-evidence-bundle` 19.0.1 → `C:\Users\52913\.dsh\skills\build-evidence-bundle`
   - 其他 WorkBuddy 技能（二审/再审/检察监督/诉讼攻防/投标/知识管理/OCR 等）**未迁移**；理由见第三节。
2. 两个技能的自检已通过；`build-evidence-bundle` 已改造为支持**目标软件内置工具的动态路径解析**（`--app-root` / `LIANYUE_WORKBENCH_ROOT` / `LIBREOFFICE_BIN` / `PDFTOPPM_BIN`）；8 个自带测试仍全部 PASS。
3. 用户已拍板：Poppler 和 **完整版 LibreOffice（不裁剪）** 都要**内置到目标软件自己的 `runtime\` 目录**，不安装到 Windows 系统、不写系统 PATH；部署到不同电脑由软件启动器按实际安装位置解析路径，不硬编码盘符。
4. **发布线尚未最终确认**：当前有 `lianyue-lawyer-workbench-main`（有 `scripts/build-portable.ps1` 与绿色包，但为旧本地线）和 `lianyue-lawyer-workbench-git`（当前 git 协作线，有 Windows/poppler 新代码但无打包脚本）两条代码线。建议以 git 线作为新软件发布线并把 `build-portable.ps1` 移植过去；在用户确认前**不要同时改两条线**。
5. 本轮**没有**在 Windows 安装 Poppler、没有修改目标软件仓库、没有构建/重启服务；`build-evidence-bundle` 的技能修改只落在 DSH 本机用户技能目录，WorkBuddy 原副本未改。

## 二、当前分支 / PR / Git 状态

- 仓库：`E:\ds workstation\station 1\lianyue-lawyer-workbench-git`，分支 `fix/win-test-compat`（基于 PR #1 分支 `feat/b0-docchain-module5`）。
- `main` 仍为远端 `3479e61`（v0.130）；PR #1 处于 open、尚无 review；本轮不改版本、不打 tag。
- 本地已有前序提交：`22fe022`（NOW-1～NOW-7 文档/契约/夹具）、`616de86`（工作清单与交接索引）；另有此前 Windows 兼容提交 `f938688`、`e948789`、`b35be4b`。
- `origin/fix/win-test-compat` 仍停在此前已推送的 `b35be4b`；本轮内多次 `git push` 因 GitHub 连接重置/本机凭据不可用未成功（未完成推送，勿宣称已同步）。新会话需要时可在 GitHub Desktop 执行 Push，或网络恢复后重试；**不要 force push**。
- 本轮新增交接文档与待办 MD 后应再做一次本地提交（见文末）。

## 三、WorkBuddy 技能评估与迁移结论

### 3.1 已迁移（DSH 用户技能库）

| 模块 | 技能 | 版本 | DSH 路径 | 源（WorkBuddy） | 文件数/大小 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 模块 4 合同审查 | `contract-review` | 3.4.1 | `C:\Users\52913\.dsh\skills\contract-review-3.4.1` | `C:\Users\52913\.workbuddy\skills\contract-review-3.4.1` | 44 / 约 5.72 MB |
| 模块 6 案卷梳理/证据卷 | `build-evidence-bundle` | 19.0.1 | `C:\Users\52913\.dsh\skills\build-evidence-bundle` | `C:\Users\52913\.workbuddy\skills\build-evidence-bundle` | 33 / 约 0.51 MB |

- 原样复制，`SKILL.md` SHA256 与源一致；未复制 `.git`、`__pycache__`、`*.pyc`；DSH 技能目录热更新后两技能均已可通过 `skill` 工具加载。
- `contract-review` 带 `_craft_meta.json`、`craft-toolchain: rust+go`、作者周海沺律师：**只能原样使用，不得手改 SKILL.md/脚本**；若需修改必须走 `skill-crafting` 的 Rust+Go 流程。`metadata os: ["win32"]`。
- `build-evidence-bundle` 无 craft 锁，本轮已修改 DSH 副本（见第四节）；WorkBuddy 原副本保持原样。

### 3.2 已核对结论

- **模块 4**：`contract-review` 直接对口，包含 21 类规则、14 类合同档案、风险报告、修订计划、`docx_redliner.py` 修订痕迹/批注写回、WPS 兼容、版本比较、标准条款库；可作为模块 4 规则/契约/测试参考，但不把 Python skill 运行时直接嵌进 Node 后端。
  - **D-D3 注意**：其“审查修订版”= 批注+真实修订痕迹；“审查清洁版”= 去批注但仍保留修订痕迹；**未发现“接受全部修订后的无痕迹终稿”输出**。D-D3（MVP 是否要真修订痕迹）仍需律师/你决定。
  - 技能 `runtime_check` 的 `ocr=false`：OCR 不另配 tesseract；按用户要求使用**工作台内置 OCR 设置**先 OCR 扫描件/无文本层 PDF，再交给合同审查；合同审查技能自身保持本地、不调用 OCR。
- **模块 6**：`build-evidence-bundle` 对口证据目录/证据卷（`proof_targets`/`proof_claims`、清单+附件 Word、覆盖矩阵、图片/视频帧、Office sidecar、QA 门禁）；其 `proof_targets`/`proof_claims` 可与 NOW-2 的 `case_facts` 契约互相印证。它属于独立技能层，产品内是否采用需后续取舍。
- **模块 5 / 7**：检查 33 个用户技能 + 328 个已安装插件 `SKILL.md`，**没有**直接对应模块 5 委托手续模板或模块 7 四类文书（律师函/财产保全/延期/异议情况说明）的技能；`legal-writing` 已在 DSH（3.4.4，比 WorkBuddy 3.4.3 新），只提供通用版式基线。模块 5/7 不迁 WorkBuddy 技能。
- **其他 WorkBuddy 技能**：`ershengaipan`（二审）、`zaishengaipan`（再审）、`jianchajiandu`（检察监督）、`susonggongfang`（庭前攻防六步）、`law-firm-bid`、`lexos-project`、`sigma-legal-bid-workflow`、`delivery-no-pseudoblock`、`director`、`agency-agents`、`darwin-skill`、`claude-runner`、`legal-book-ocr-team`、`invoice-ledger-db` 等均未迁移；不属于 B 模块当前范围或平台绑定。`invoice-ledger-db` 若个人要用，只可同步代码，绝不能拷 `imap-credential.json`、`license.json`、`_原票` 等运行数据。
- 同名已存在技能（case-analysis、civil-judgment-writing、paddle-ocr、legal-case-fact-suite、full-cycle-labor-dispute、legal-writing、gzh-studio、housing-leasing-case-suite-competition、mqc-litigation-visual-redraw、skill-crafting、enterprise-legal-risk-advisor）DSH 已同版/更新，无需再从 WorkBuddy 覆盖。

### 3.3 自检结果（DSH 副本）

**contract-review 3.4.1**（用 bundled Python `C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`）：
- `runtime_check.py --require docx` exit 0：python-docx 1.2.0、lxml 6.1.3、pypdf 6.21.4、Pillow 12.3.0；PDF 文本 true；OCR false（按上文使用工作台 OCR）。
- `scripts/test_lint.py` exit 0；`scripts/skill_selftest.py` success=true / errors=0。
- `python -m unittest discover -s tests -p 'test_*.py'`：**68 tests OK**。
- `bin/skill-craft-verify.exe verify . --file SKILL.md`：版本同步/引用完整/Rust+Go 烙印/黑名单/资产绑定/测试覆盖 6 项全部 OK。

**build-evidence-bundle 19.0.1（修改前基线）**：
- `office_capabilities.py --json` exit 0；python-docx 1.2.0、Pillow 12.3.0 可用；当时 office_to_pdf/pdf_to_png/video 不可用。
- 8 个 `scripts/test_*.py` 全部 PASS（office_capabilities、office_preflight、v18_legal_gates、v18_portability、v18_provenance、v19_intake_interaction、v19_portability、v19_proof_model）。

## 四、build-evidence-bundle 动态路径适配（本轮已完成）

修改文件（均在 `C:\Users\52913\.dsh\skills\build-evidence-bundle\`，WorkBuddy 原副本未改）：
- `scripts/office_capabilities.py`：新增 `import os`、`APP_ROOT_ENV = "LIANYUE_WORKBENCH_ROOT"`、`app_root_from()`、`bundled_tool_candidates()`、`resolve_tool()`；`tool_status`/`probe` 改用新解析；CLI 新增 `--app-root`。
- `scripts/convert_office.py`：引入 `app_root_from`/`bundled_tool_candidates`/`resolve_tool`；CLI 新增 `--app-root`；Office 转换与 PDF 栅格化解析改走统一函数。
- `scripts/test_office_capabilities.py`：新增 `--app-root`/环境变量/显式参数的解析测试。
- `SKILL.md`、`references/portable-runtime.md`：新增“目标软件内置工具解析”说明。

解析优先级（两脚本一致）：
1. 显式参数 `--office-converter` / `--pdf-rasterizer`；
2. 环境变量 `LIBREOFFICE_BIN` / `PDFTOPPM_BIN`；
3. 目标软件根目录（`--app-root` 或 `LIANYUE_WORKBENCH_ROOT`）内置路径：
   - Windows：`<root>\runtime\libreoffice\program\soffice.com`；`<root>\runtime\poppler\bin\pdftoppm.exe`（兼容 `<root>\tools\poppler\bin\pdftoppm.exe`）；
   - 非 Windows：`<root>/runtime/libreoffice/program/soffice`；`<root>/runtime/poppler/bin/pdftoppm`；
4. `PATH` 中的 `soffice`/`libreoffice`、`pdftoppm`/`mutool`。

验证：
- 修改后重跑全部 8 个自带测试，全部 PASS；
- 用临时软件根目录（`runtime\libreoffice` junction 到本机已装 LibreOffice）测：`office_capabilities.py --json --app-root <root>` → `office_to_pdf: available, discovery=bundled`、`pdf_to_png: unavailable`（尚无 Poppler）；使用 `LIANYUE_WORKBENCH_ROOT` 同样得到 bundled；`executable_paths_exposed=false`；测试临时目录/ junction 已清理；
- 说明：目标软件真正使用时，**启动器/调用方必须按自身安装位置传入 `--app-root` 或设置 `LIANYUE_WORKBENCH_ROOT`**（或直接设 `LIBREOFFICE_BIN`/`PDFTOPPM_BIN`）。这一步属于目标软件集成待办；仅靠技能无法知道部署盘符。
- 若以后从 WorkBuddy 重新拷贝此技能，会覆盖本轮修改；需保留/合并这 4 处改动。

## 五、目标软件内置运行时（已定方向，未实施）

### 5.1 用户决策

- Poppler、LibreOffice 均**内置到目标软件自己的 `runtime\`**，不装入 Windows 系统、不写系统 PATH；
- **LibreOffice 不裁剪**，使用完整版；
- 部署到不同电脑时路径不同，调用方必须按运行时软件根目录解析，**禁止硬编码盘符**；
- Poppler 目标位置：`<目标软件>\runtime\poppler\bin\pdftoppm.exe`（+ DLL/poppler-data/许可文件）；
- LibreOffice 目标位置：`<目标软件>\runtime\libreoffice\`，调用入口 `<root>\runtime\libreoffice\program\soffice.com`。

### 5.2 环境与实测事实

- 本机已存在 LibreOffice **26.8.3.1**：`C:\Users\52913\AppData\Local\Programs\LibreOffice`（用户级安装，非本轮安装）；完整目录约 **1,530.5 MB / 19,465 文件**（program 721.3MB、share 720MB、Fonts 51MB、help 10.7MB 等）。
- `soffice.com --version` 正常输出；**`soffice.exe --version` 无 stdout 输出，能力探测会判失败**——版本探测/技能调用必须用 `soffice.com`。
- 完整版 headless 转换经临时合成文件验证：DOCX/XLSX/PPTX → PDF 成功，输入/输出路径含空格也可用（测试用 `soffice.com -env:UserInstallation=<file URI> --headless --convert-to pdf --outdir ...` 独立 profile）。
- 曾试验“激进精简”（去掉词典/扩展/多语言资源/Python/帮助/图库/字体等，压到约 656 MB / 3,538 文件）：转换报错/卡死，**不可作为可发布精简版**；用户已决定不裁剪，故后续直接用完整版。所有试验临时目录已清理，无残留 soffice 进程。
- Poppler 尚未安装（系统 PATH 无 `pdftoppm`/`mutool`）；winget 可查包 `oschwartz10612.Poppler` 版本 `26.09.0-0`，portable zip，SHA256 `7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0`，依赖 `Microsoft.VCRedist.2015+.x64`。**未执行安装**。
- Poppler 许可注意：Poppler 主体为 GPL-2.0-or-later（winget 显示 MIT 只是 Windows 包装仓库许可）；若随目标软件对外分发，需核许可证/源码提供等义务；LibreOffice 为 MPL 等，需随包附 license/NOTICE。

### 5.3 目标软件打包现状（关键）

- `lianyue-lawyer-workbench-main`（本地旧主工作副本，无 git）有 `scripts/build-portable.ps1`（513 行）和 `scripts/launcher/Program.cs`，产出绿色包 `dist-portable\<版本>\连越工作台\`；现有包结构：`apps\server\dist`、`apps\web\dist`、`packages\...`、`skills`、`scripts`、`node_modules`、`runtime\node`、`runtime\python`、`启动工作台.exe`、`启动说明.txt`、`.env.example`。
  - 打包脚本 4.4/4.4b：`Copy-Tree $nodeRuntime runtime\node`、`Copy-Tree $pythonRuntime runtime\python`；待新增 Poppler/LibreOffice 的 `Copy-Tree`；
  - 4.6：用 csc 编译 `启动工作台.exe`（源码 `scripts/launcher/Program.cs`）；启动器改环境变量需改此文件；
  - 4.7：发包冒烟启动服务并校验 `/api/health` 200；
  - 5：`mustExist` 资产校验（`runtime\node\bin\node.exe`、`runtime\python\python.exe` 等）与体积报告；需增加 `runtime\poppler\bin\pdftoppm.exe`、`runtime\libreoffice\program\soffice.com`。
  - 当前 main 副本 `apps\server\src\config.ts` 的 `detectLibreOffice()` 支持 `LIBREOFFICE_BIN` 和 Windows 安装路径，但**不检查包内 `runtime\libreoffice`**；`docParser.ts` 的 `detectPdftoppmBin()` 仍只查 POSIX 路径（无 `PDFTOPPM_BIN`/包内 poppler）。
- `lianyue-lawyer-workbench-git`（当前 B 协作线）：**没有 `scripts/build-portable.ps1`**；`docParser.ts` 已有跨平台 `resolvePdftoppmBin()`（`PDFTOPPM_BIN` > `<root>/runtime/poppler/bin` 或 `tools/poppler/bin` > PATH）与 `bundledPdftoppmCandidates()`，并检测 PyMuPDF；但 `config.ts` 的 `detectLibreOffice()` 只查 POSIX 路径（无 Windows/`LIBREOFFICE_BIN`/包内路径）。
- 因此“发布线”会决定改哪套代码：`main` 有打包脚本但需同步新 poppler/LibreOffice 探测；`git` 有模块/Windows 代码但需移植 `build-portable.ps1` 与启动器。**待用户确认**。建议 git 线为基线，移植打包脚本；若用 main 线，需随后把改动同步回 git。

### 5.4 拟实施的集成方案（未执行）

1. **构建期**：在目标软件构建缓存/构建机准备 Poppler portable 与完整 LibreOffice，构建脚本通过新参数（如 `-PopplerRuntimeDir`、`-LibreOfficeRuntimeDir`）`Copy-Tree` 到 `<app>\runtime\poppler`、`<app>\runtime\libreoffice`；不把二进制提交到源码目录/快照（放构建缓存或发布产物）。
2. **启动器/运行期**：`启动工作台.exe`（或启动脚本）按自身位置设置环境变量（供服务端和其 DSH 子进程继承）：
   - `LIANYUE_WORKBENCH_ROOT=<app root>`（供 `build-evidence-bundle` 等技能解析）
   - `LIBREOFFICE_BIN=<app root>\runtime\libreoffice\program\soffice.com`
   - `PDFTOPPM_BIN=<app root>\runtime\poppler\bin\pdftoppm.exe`
   这样部署到任意盘符/目录均无需改动；如启动器不改环境变量，则需在服务端/技能调用处传 `--app-root <app root>` 或等价显式路径。
3. **服务端探测**：在目标发布线的 `config.ts` 中将包内 LibreOffice 作为高优先级候选（相对应用根，Windows 用 `soffice.com`，兼容 `LIBREOFFICE_BIN`）；Poppler 在 git 线已支持包内与 `PDFTOPPM_BIN`，如发布线为 main 需补齐该能力；修正 Windows 临时 profile 的 `file://` URI（用 `pathToFileURL`，并测带空格/中文路径）。
4. **技能调用**：`build-evidence-bundle` 已支持 `--app-root`/环境变量；构建后跑 `office_capabilities.py --json --app-root <app root>` 验证两项 available；`convert_office.py` / `convert_office` 实际转换验证。
5. **冒烟与门禁**：打包后静默验证 `pdftoppm -v`、`soffice.com --version`，并合成 DOCX/XLSX/PPTX→PDF→PNG 一次；`mustExist` 增加两个工具；体积报告记录 `runtime\poppler`、`runtime\libreoffice` 大小；含许可证/notice。
6. **许可与合规**：随包区分 LibreOffice（MPL 等）与 Poppler（GPL-2.0-or-later）许可证与源码获取说明；对外分发前由 owner/律师确认。

## 六、当前未做 / 待确认

- [ ] **发布线**：git 分支（建议）还是 `main` 副本；确认后才动目标软件代码/打包脚本。
- [ ] 尚未下载/内置 Poppler，尚未复制 LibreOffice 到目标软件 runtime；尚未修改任何目标软件源码/打包脚本/启动器。
- [ ] 尚未把 `LIANYUE_WORKBENCH_ROOT`/`LIBREOFFICE_BIN`/`PDFTOPPM_BIN` 注入 DSH 子进程（需启动器/服务端改动）。
- [ ] 尚未做 skills 与目标软件内置工具的真实联调（当前仅临时 junction 验证 office_to_pdf bundled；pdf_to_png 仍 unavailable）。
- [ ] LibreOffice/Poppler 随包许可文本、版本固定与 SHA 校验待落地。
- [ ] 前序事项仍待：PR #1 review/合并；A 侧 Windows 修复；模块 4 D-D3/D-D4、模块 7 D-D6、P0-5；B1 迁移基座；OCR 发布线口径（git 线 PRO 4000 / main 旧线连越 OCR）确认。

## 七、常用环境与命令

- Bundled Python：`C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`（3.12.14；python-docx 1.2.0、lxml 6.1.3、Pillow 12.3.0、openpyxl、pypdf 6.21.4；缺 jsonschema / PyMuPDF）。
- 现有 LibreOffice：`C:\Users\52913\AppData\Local\Programs\LibreOffice\program\soffice.com`（版本 26.8.3.1）。
- DSH 技能目录：`C:\Users\52913\.dsh\skills\`；本轮技能修改仅在其 `contract-review-3.4.1`（未改）与 `build-evidence-bundle`（已改 4 处）。
- 运行技能测试（PowerShell）：
  ```powershell
  $env:PYTHONDONTWRITEBYTECODE='1'; $env:PYTHONIOENCODING='utf-8'; $env:PYTHONUTF8='1'; $env:PYTHONPATH='C:\Users\52913\.dsh\skills\build-evidence-bundle\scripts'
  $py='C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
  Get-ChildItem 'C:\Users\52913\.dsh\skills\build-evidence-bundle\scripts' -Filter 'test_*.py' | % { & $py $_.FullName }
  ```
- 能力探测（目标软件 runtime 就绪后）：`& $py 'C:\Users\52913\.dsh\skills\build-evidence-bundle\scripts\office_capabilities.py' --json --app-root '<目标软件根>'`；或设置 `$env:LIANYUE_WORKBENCH_ROOT='<目标软件根>'`。

## 八、相关文件

- [`REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md`](REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md)：后续待办（新会话入口）
- [`HANDOVER_WIN_TEST_COMPAT_2026-12-17.md`](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)：Windows 测试门禁交接
- [`B_INDEPENDENT_WORKLIST_v0.131.md`](B_INDEPENDENT_WORKLIST_v0.131.md)：B 侧可先行工作清单
- [`b-side-v0.131/NOW-7_INTERFACE_LEDGER.md`](b-side-v0.131/NOW-7_INTERFACE_LEDGER.md)：B 侧接口台账（含模块 4/6/7 计划）
- 目标软件打包参考：`E:\ds workstation\station 1\lianyue-lawyer-workbench-main\scripts\build-portable.ps1`、`scripts\launcher\Program.cs`、`dist-portable\v0.143\连越工作台\`

---

**本轮本地提交**：见本仓库 `git log` 最新提交（`docs: 新增 WorkBuddy 技能迁移与目标软件内置运行时交接`）；推送远程仍受网络/凭据影响，未完成同步。
