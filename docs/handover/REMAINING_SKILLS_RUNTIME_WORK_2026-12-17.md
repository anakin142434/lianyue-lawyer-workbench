# 后续待办 — 技能迁移与目标软件内置运行时（2026-12-17，新会话入口）

- **性质**：工作待办（非发布）。配套分项交接见本目录 [`README.md`](README.md) 顶部 2026-12-17 分项列表。
- **前置阅读**：重点看 [`HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md`](HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md)、[`HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md`](HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md)、[`HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md`](HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md)；另见 `HANDOVER_WIN_TEST_COMPAT_2026-12-17.md`、`B_INDEPENDENT_WORKLIST_v0.131.md`。
- **目标软件**：连越律师工作台（`lianyue-lawyer-workbench-main` 有现有 `scripts/build-portable.ps1` 与 `dist-portable...连越工作台`；`lianyue-lawyer-workbench-git` 为当前 B/Git 协作线）。
- **发布线未定**：先确认改哪条线，再实施下面 P0–P3；**不要同时在两条线改**。

## P0：先决策 / 先确认

- [ ] **确认发布线**：
  - 建议：以 `lianyue-lawyer-workbench-git`（PR #1 合并后的统一基线）作为新软件发布线，把 `lianyue-lawyer-workbench-main` 的 `scripts/build-portable.ps1`、`scripts/launcher/Program.cs`（及所需 portable 资源）移植到 git 线；
  - 若确定继续用 `main` 线出绿色包：在 `main` 实现全部改动，随后把方法和必要代码同步回 git 线（注意 main 的 AGENTS 为本地快照、禁 git、连越 OCR；git 线为 PR/8+1/PRO 4000，两条线文档口径不同，需先核对再动）。
- [ ] 确认“目标软件”的实际构建源（上条目）并记录到交接；确认后在此清单勾选并注明日期。
- [ ] 若需对外分发，提前确认 Poppler（GPL-2.0-or-later）/LibreOffice（MPL 等）许可与源码/许可证随附方式由谁负责。

## P1：把 Poppler 内置到目标软件 runtime（用户已同意）

- [ ] 在构建缓存/构建机获取 Poppler portable zip（建议按 winget 包 `oschwartz10612.Poppler` `26.09.0-0`；SHA256 `7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0`；portable zip 源见交接），校验 SHA256；**不要** `winget install` 到 Windows，不写系统 PATH。
- [ ] 解压所需内容到构建缓存（如 `%LOCALAPPDATA%\lianyue-portable-cache\poppler`）：至少 `pdftoppm.exe` + 所需 DLL + `poppler-data`；保留 LICENSE/COPYING 等许可文件；注意 VC++ x64 运行时依赖（确认目标机已具备或随包带上所需运行库）。
- [ ] 改打包脚本：将 Poppler 复制到 `<app>\runtime\poppler\bin`（可保留 `Library/bin` 内容到该目录）；将 `runtime\poppler\bin\pdftoppm.exe` 加入 `mustExist`；体积报告加 `runtime\poppler`；加 `pdftoppm -v` 冒烟（若 `-v` 返回码非 0 需查明）。
- [ ] 确认不把运行时二进制提交到 git/版本快照；用构建缓存或发布产物交付；在 `.gitignore`/打包脚本中明确排除。

## P2：把完整 LibreOffice（不裁剪）内置到目标软件 runtime（用户已同意）

- [ ] 准备完整 LibreOffice 运行时源：优先取官方安装包/已安装的 26.8.3.1（需固定版本与来源；若改用新版本先做转换回归）；复制完整目录到构建缓存或直接由构建脚本复制；保留 LICENSE.html/license.txt/NOTICE 等；**不做目录裁剪**。
- [ ] 改打包脚本：新增参数（如 `-LibreOfficeRuntimeDir`，默认探测本机 LibreOffice 或构建缓存）→ `Copy-Tree` 到 `<app>\runtime\libreoffice`；将 `runtime\libreoffice\program\soffice.com` 加入 `mustExist`；体积报告加 `runtime\libreoffice`；冒烟 `soffice.com --version`。
- [ ] 确保调用/探测用 `soffice.com`（不是 `soffice.exe`）；用临时独立 profile `-env:UserInstallation=<file URI>`；修正 Windows `file://` URI 构造（如 `pathToFileURL(profileDir)`），并测带空格/中文路径。
- [ ] 加一次合成转换冒烟：用包内 bundled Python 生成最小 DOCX/XLSX/PPTX → 包内 `soffice.com` 转 PDF → 包内 `pdftoppm.exe` 转 PNG；失败则构建失败（或至少给出明确阻断）。

## P3：目标软件代码与启动器接线（按发布线选择文件）

- [ ] **启动器**（`main` 的 `scripts/launcher/Program.cs` 及其编译步骤；git 线需移植相应启动器/打包脚本）：按自身目录计算 `<app root>`，为子进程设置：
  - `LIANYUE_WORKBENCH_ROOT=<app root>`
  - `LIBREOFFICE_BIN=<app root>\runtime\libreoffice\program\soffice.com`
  - `PDFTOPPM_BIN=<app root>\runtime\poppler\bin\pdftoppm.exe`
  不写死盘符；确保服务端及其启动的 DSH 子进程能继承（需要修改 DSH 子进程 env 的话列在 PR 中）。
- [ ] **LibreOffice 探测**：在发布线 `apps/server/src/config.ts` 的 `detectLibreOffice()` 增加包内路径候选（相对应用根：`runtime/libreoffice/program/soffice.com`，Windows；非 Windows `soffice`），并支持/保留 `LIBREOFFICE_BIN`。
  - git 线当前只有 POSIX 路径（需加 Windows/包内/env）；main 线已有 `LIBREOFFICE_BIN` 与 Windows 安装路径（需加包内路径）。
- [ ] **Poppler 探测**：git 线 `docParser.ts` 已有 `PDFTOPPM_BIN`、`runtime/poppler/bin`、`tools/poppler/bin` 与 PyMuPDF 探测，可直接复用包内路径；若发布线是 main，需把 git 线的 `resolvePdftoppmBin`/`bundledPdftoppmCandidates`/`PDFTOPPM_BIN` 能力移植到 main 的 `docParser.ts`（main 现仅查 POSIX 路径），并补相应测试。
- [ ] **权限/路径安全**：确认包内 runtime 路径解析不改系统 PATH、不依赖管理员；部署到不同盘符/中文目录/带空格目录均测试。

## P4：`build-evidence-bundle` 与目标软件联调（DSH 副本已改，等待 runtime）

- [ ] 技能已支持 `--app-root` 与 `LIANYUE_WORKBENCH_ROOT` / `LIBREOFFICE_BIN` / `PDFTOPPM_BIN`（详见交接第四节）；**不要重复改已改文件**（`office_capabilities.py`、`convert_office.py`、`test_office_capabilities.py`、`SKILL.md`、`references/portable-runtime.md`）。
- [ ] 目标软件 runtime 就绪后运行：`office_capabilities.py --json --app-root <app root>`，验收 `office_to_pdf=available`、`pdf_to_png=available`，两者 `discovery` 应为 `bundled`（或 env）；再跑 `convert_office.py` 对合成 DOCX/XLSX/PPTX 做真实转换验证。
- [ ] 若通过 DSH 启动器调用技能，确认环境变量已传入 DSH 子进程；若某调用点无法设 env，显式传 `--app-root` 或显式 tool 参数。
- [ ] 再跑 `build-evidence-bundle` 8 个自带测试全部 PASS；确认修改只存在于 DSH 副本，WorkBuddy 原副本未改（若需同步到 WorkBuddy 或重新安装，保留本技能 4 处修改）。
- [ ] `contract-review` 不动；模块 4 的 OCR 使用工作台内置 OCR 设置（扫描件先经工作台 OCR，再交给技能）；D-D3 的清洁版/修订版定义待律师拍板。

## P5：验收清单（全部通过才算完成）

- [ ] 目标软件全新解压/复制到另一个盘符（如 `D:\test\连越工作台`），在该路径启动；
- [ ] 启动器设置好 env / 技能解析正确；`LIANYUE_WORKBENCH_ROOT`、`LIBREOFFICE_BIN`、`PDFTOPPM_BIN` 指向新路径的包内文件；
- [ ] 包内 `pdftoppm.exe -v`、`soffice.com --version` 正常；`mustExist` 校验通过；
- [ ] `office_capabilities.py --json --app-root <app root>` 两个能力 available；
- [ ] 一次真实 Office→PDF→PNG（含晚/中文路径）成功；`build-evidence-bundle` QA 不再因无渲染器/转换器 HOLD；
- [ ] 目标软件自身 `hasLibreOffice`/PDF 渲染状态正确（若相关代码已改）；原有测试不得新增失败；
- [ ] 未向 Windows 系统安装 Poppler、未改系统 PATH；包内无 `.env`/真实案卷/凭据；许可证/notice 已随包；
- [ ] 按发布线流程更新交接/文档/版本（git 线：PR；main 线：按其 AGENTS 本地快照流程）；远端推送状态如实记录。

## P6：前序会话遗留（非本次技能/runtime 主线，但新会话需知道）

- PR #1（`feat/b0-docchain-module5`，v0.131）open、尚无 review；`main` 仍 v0.130；本分支 `fix/win-test-compat` 已含 Windows 兼容提交 f938688/e948789 与 B 侧准备提交 22fe022/616de86；远端分支停在 b35be4b（推送未成功，见交接第二节）。
- A 侧 22 个 Windows 测试文件与 `teamTodoStore.ts` 修复由 A 负责（或 A/B 直接约定）；B1 迁移基座、类型/路由/API seam 等接口对齐见 `b-side-v0.131/NOW-7_INTERFACE_LEDGER.md`。
- 模块 4：D-D3（是否真修订痕迹）、D-D4（临时项目转正）；模块 7：D-D6 格式样板；模块 5：P0-5 模板缺口；均仍待用户/律师确认。
- OCR 路线按发布线确认：git 线为 PRO 4000（已拍板不迁连越 OCR）；main 旧线文档为连越 OCR；在发布线确定前不要混用两套 OCR。
- `build-evidence-bundle` 只是 DSH 技能，尚未把其逻辑移植进目标软件后端；模块 6 事实底座/证据规则等仍按 `B_INDEPENDENT_WORKLIST_v0.131.md` 与 NOW-1/2 推进。

## 常用路径 / 命令（给新会话）

- Git 仓库：`E:\ds workstation\station 1\lianyue-lawyer-workbench-git`（当前分支 `fix/win-test-compat`）
- 旧 main 副本（含打包脚本）：`E:\ds workstation\station 1\lianyue-lawyer-workbench-main`
- 现有绿色包参考：`E:\ds workstation\station 1\lianyue-lawyer-workbench-main\dist-portable\v0.143\连越工作台`
- 本机 LibreOffice：`C:\Users\52913\AppData\Local\Programs\LibreOffice\program\soffice.com`（完整目录约 1.53 GB）
- Bundled Python：`C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`
- DSH 已装技能：`C:\Users\52913\.dsh\skills\contract-review-3.4.1`、`...\build-evidence-bundle`
- 打包脚本关键处（`main`）：参数区；4.4/4.4b runtime 复制；4.6 编译 `scripts\launcher\Program.cs`；4.7 启动冒烟；第 5 节 `mustExist`/体积报告。

---

**维护提示**：每完成一项在上面对应 `[ ]` 回填并更新交接文档；若改了 `build-evidence-bundle` 的 DSH 副本，记录改动文件；若发布线选了 git 线，先在 git 侧建好 `build-portable.ps1` 的移植/评审再打包。
