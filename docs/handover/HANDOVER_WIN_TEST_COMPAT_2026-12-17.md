# HANDOVER — Windows 测试门禁兼容修复与 A/B 分工口径（2026-12-17）

> **性质**：工作交接（非新版本发布）。当前基线仍是 PR #1 的 v0.131（未合并），远端 `main` 仍为 v0.130（`3479e61`）。本轮不做版本号顺延、不新增发布 tag。
>
> **新会话请同时读取**：[HANDOVER_v0.131.md](HANDOVER_v0.131.md)、[REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)、[B_INDEPENDENT_WORKLIST_v0.131.md](B_INDEPENDENT_WORKLIST_v0.131.md)。

## 一、当前分支与 PR 状态

- 远端 `main`：`3479e61`（v0.130），本轮未改。
- PR #1：**open**，尚无 review/评论；head `feat/b0-docchain-module5` @ `3ef0ce6`；基线 v0.131；base `main`。
- 本轮工作分支：`fix/win-test-compat`（基于 PR #1 分支），已推送至 `origin/fix/win-test-compat`。提交 `f938688`（生产端 Windows 兼容）与 `e948789`（B 侧测试兼容）；**尚未创建 PR**。
- 处理顺序：PR #1 合并 → B 把 `fix/win-test-compat` rebase 到最新 `main` 并开 PR → A 复核共享文件改动（特别是 `docParser.ts`）→ 合并。PR #1 合并前不把 Windows 修复提交计入 PR #1。
- 本交接与 B 工作清单提交在当前 `fix/win-test-compat` 分支；若 PR #1 先合并，本分支 rebase 后这些文档随 Windows 修复 PR 进入 `main`。

## 二、GitHub `main` 文档确认的 A/B 分工口径

依据 `main` @ `3479e61` 的 `docs/architecture/modules.md`、`docs/TEAM_COLLAB_GUIDE.md`、`docs/AI_WORK_DISCIPLINE.md`、`docs/TEAM_HANDOVER_OVERVIEW.html`：

- **成员 A**：模块 1 信息和材料入口、2 案件扫描与管理、3 团队办案日志与多用户任务、8 案件归档与知识沉淀；对应 `routes/intake.ts`、`casesAndDashboard.ts`、`teamCollab.ts`、`archiveAndKnowledge.ts` 及归属的 `modules/` 文件。
- **成员 B**：模块 4 合同审查、5 程序性材料生成、6 案卷梳理、7 部分法律文书起草；对应 `routes/contractReview.ts`、`retainer.ts`、`caseAnalysis.ts`、`drafting.ts` 及归属的 `modules/` 文件。
- **Layer 0 共享底座**（`db.ts`、`config.ts`、`routes/system.ts`、`docParser.ts`、`packages/shared`、`packages/legal-mcp` 等）：文档定位为「共同遵守契约（变更先对齐）」，不是 A 独占；B 的 `docParser.ts` 改动已列在本交接与分支中，需 A 在 PR 中复核。
- **同一时间一个模块只由一人修改**；需要调整人力时，两人按整个模块互换认领，提前在微信里说一声即可；无需用户逐项裁决模块归属。
- **测试不绿绝不合并**：`pnpm build` + `pnpm test:all`。
- 说明：GitHub 文档**没有**规定「Windows 测试由谁牵头」，也没有规定 B1 迁移基座归属；B 牵头来自用户本轮指示，B1 迁移基座按 v0.131 交接文档由 A 提供、B 等接口。

### 当前剩余 Windows 失败的责任划分

- 剩余 45 项失败、22 个测试文件全部位于 A 模块/共享层；其中 `teamTodoStore.ts` 是模块 3 资产，A 侧测试文件（对应模块 1/2/3/8）归 A。
- B 的 Windows 牵头职责：定位、列清单、修 B 侧与共享底座测试/代码、验证并推动；**不擅自代改 A 模块文件**。A 若愿让 B 代改，A 与 B 按文档直接约定（微信/PR），不由用户逐项确认。
- 本轮不再就「谁改 A 文件」向用户提问；A 侧工作清单见本文第五节与工作区对齐单。

## 三、本轮 Windows 兼容修复内容

### 3.1 生产端（提交 `f938688`）

- `apps/server/src/docParser.ts`：新增跨平台 PDF 渲染器解析（`PDFTOPPM_BIN` → 包内 `runtime/poppler/bin` 或 `tools/poppler/bin` → `PATH` 上的 `pdftoppm` / `pdftoppm.exe`；Python PyMuPDF 1.27 `pymupdf` / 旧 `fitz`；macOS `sips`）；新增 `resolvePdftoppmBin` / `getPdfRendererStatus` / `resetPdfRendererCache`；Python 渲染改走 `pythonRuntime`；失败提示给出配置方式。
- `apps/server/src/kinglexService.ts`：`runChannel` 由硬编码 `python3` 改为 `pythonInvocation`（`pythonRuntime`）。
- `apps/server/vendor/kinglex/application_channel.py`：Windows 排他锁从 `fcntl` 改为 `msvcrt`（POSIX 保留 `fcntl`）；`main()` 将 stdout/stderr 设为 UTF-8，避免中文输出乱码导致 JSON 解析失败。
- `apps/server/src/tests/pdfRenderer.test.ts`：新增渲染器探测/显式配置/缺失提示测试。
- `apps/server/src/tests/evidence.test.ts`：2 项依赖渲染器的测试在 `getPdfRendererStatus` 不可用时显式 skip（此前 Windows 无渲染器导致失败）。
- 归属说明：`docParser.ts` 为 Layer 0 共享文件，需 A 复核；`kinglex*` 与 `vendor/kinglex/application_channel.py` 属模块 5。

### 3.2 B 侧测试兼容（提交 `e948789`）

- 13 个 B 侧测试文件：临时目录清理改用 `winCompat.removeTempDir`；软链改用 `makeDirLink` / `makeFileLink` / `removeDirLink`；`0600` 权限断言改用 `assertPrivateFile` / `isPosix`；`retainerLawyersKinglex` 的 `python3` 改用 `pythonInvocation`；另含 `evidence` 渲染器 skip 与新增 `pdfRenderer.test.ts`。
- 测试文件：`caseOcrManualOutput`、`caseOcrService`、`caseProfileExtractor`、`criminalReviewDefects`、`criminalReviewService`、`editorRegression`、`kinglexApiWorkflow`、`kinglexSecurity`、`preservationCandidate`、`previewAndTextEditor`、`retainerGeneration`、`retainerLawyersKinglex`、`superdocEditor`、`evidence`、`pdfRenderer`（均为 `apps/server/src/tests/*.test.ts`）。

### 3.3 测试结果（本机 Windows）

- `pnpm build`（shared → legal-mcp → server → web）：**exit 0**。
- B 侧影响测试 15 个文件：**100 tests / 98 pass / 0 fail / 2 skipped**（2 项为依赖 PDF 渲染器的 `evidence` 测试）。
- 全量服务端（本轮用 tsx 直接运行 79 个测试文件）：**535 tests / 488 pass / 45 fail / 2 skipped**；剩余 45 项全部位于 A/共享的 22 个测试文件，**B 侧 0 失败**。用例总数与 2026-12-16 交接记录的 541 存在口径差异；正式合并前建议用项目标准 `pnpm test:all` 复核。
- Web/MCP：本轮未重跑；此前 v0.131 记录为 Web 108/108、MCP 4/4。未做真实浏览器验收（本分支未部署）。
- Python 生成器：本轮未改动，仍为 139 tests / 5 failures / 9 errors（集中在 `test_execution_application`，缺 `@oai/artifact-tool` / `EXECUTION_NODE_BINARY`）；需 B 在 Windows 门禁中继续处理（确认补测试环境或显式平台 skip）。

### 3.4 剩余 45 项（全部 A/共享，待 A 处理）

- 目录 `fsync` EPERM：18 项（`teamTodo.test.ts` 17、`caseLogService.test.ts` 1；根因 `teamTodoStore.ts`，A 模块 3 生产文件）。
- 临时目录清理 EPERM：16 项（`bulkCaseStatus`、`businessControlImport`、`caseAttorney`、`caseDismissal`、`caseFileTreeIntegrity`、`caseFilesAndStatus`、`caseNumberIndex`、`commandRouter`、`fullDiskScan`、`incrementalCaseScanner`、`intakeGuidance`、`intakeHearingFailure`、`localCaseScanner`、`smsIntake`、`wechatDocumentIntake`、`workflow` 测试文件）。
- 符号链接 5 项（`caseSafetyRegression`、`fullDiskScan`、`localCaseScanner`、`wechatChannel`）；`0600` 权限 2 项（`runtimeSecurity`、`wechatChannel`）；路径分隔符正则 1 项（`wechatAgentRuntime`）；`/Volumes` 路径假设 1 项（`caseFilesAndStatus`）；目录不可读断言 1 项（`caseFileTreeIntegrity`）。
- 涉及 22 个测试文件：`bulkCaseStatus`、`businessControlImport`、`caseAttorney`、`caseDismissal`、`caseFileTreeIntegrity`、`caseFilesAndStatus`、`caseLogService`、`caseNumberIndex`、`caseSafetyRegression`、`commandRouter`、`fullDiskScan`、`incrementalCaseScanner`、`intakeGuidance`、`intakeHearingFailure`、`localCaseScanner`、`runtimeSecurity`、`smsIntake`、`teamTodo`、`wechatAgentRuntime`、`wechatChannel`、`wechatDocumentIntake`、`workflow`。

## 四、环境与工具链发现

- **本机 `@litigation/shared` 链接曾指向 baseline worktree**：`apps/server/node_modules/@litigation/shared` 曾指向 `E:/ds workstation/station 1/lianyue-lawyer-workbench-baseline/packages/shared`，缺 `normalizeCaseNumber` 等新导出，导致 `retainerValidation.ts` 等报缺导出。已在本机把该符号链接改回当前仓库 `packages/shared`（只改本机 `node_modules`，不入库）。下次跑测前先确认其 `realpath` 指向当前仓库。
- **Windows 无默认 PDF 渲染器**：本机没有 `pdftoppm`，所选 Python 也没有 PyMuPDF，因此 2 项 `evidence` 渲染测试显式 skip；产品端扫描 PDF 的视觉解析在 Windows 也会因缺少渲染器失败。**待决定**：Windows 部署提供 poppler（放入 `runtime/poppler/bin` 或 `tools/poppler/bin`、配置 `PDFTOPPM_BIN` 或加入 `PATH`），还是为所选 Python 安装 PyMuPDF（`pymupdf`）。
- **Python 解释器**：`pythonRuntime` 已能从 bundled Python 解析；`kinglexService` 与 `docParser` 不再硬编码 `python3`。`application_channel.py` 在 Windows 使用 `msvcrt` 锁并输出 UTF-8。
- **测试环境**：本轮测试用 bundled Node + `apps/server/node_modules/tsx/dist/cli.mjs` 直接执行；项目标准命令见 `REMAINING_WORK_v0.131.md` §5.2。

## 五、未测 / 遗留

- PR #1 仍为 open、无 review；B 的 Windows 修复分支尚未开 PR。
- A 侧 22 个测试文件与 `teamTodoStore.ts` 的 Windows 修复由 A 负责（或 A 与 B 直接约定授权 B）；在完成前 Windows 门禁未全绿。
- 共享文件 `docParser.ts` 的改动需 A 在 Windows 修复 PR 中复核。
- Windows PDF 渲染器提供方式待决定（poppler 或 PyMuPDF）。
- Python 生成器 5F+9E 仍待 B 处理；B1 迁移基座仍待 A 提供。
- 模块 4/7 的 D-D3/D-D4/D-D6 决策、P0-5 模板缺口仍待律师/用户确认。

## 六、下一步建议

1. **A**：审阅并合并 PR #1；处理或授权处理 A 侧 22 个测试文件与 `teamTodoStore.ts`；在 Windows 修复 PR 中复核 `docParser.ts`；提供 B1 迁移基座接口。
2. **B**：PR #1 合并后把 `fix/win-test-compat` rebase 到最新 `main` 并开 PR；等待期间按 [B_INDEPENDENT_WORKLIST_v0.131.md](B_INDEPENDENT_WORKLIST_v0.131.md) 做 B 侧可先行准备；A 侧与共享底座按 GitHub 分工由对应方处理，不再就模块归属向用户提问。
3. Windows 门禁绿 + PR #1 合并后，B 再推进模块 6 旧能力对齐、模块 6 事实底座、模块 4/7（详见工作清单）。
4. 待决定项：Windows PDF 渲染器提供方式；D-D3/D-D4/D-D6；P0-5 模板缺口；B1 基座排期。

## 七、相关文件

- [HANDOVER_v0.131.md](HANDOVER_v0.131.md)（v0.131 基线迁移交接）
- [REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)（v0.131 后续待办总表）
- [B_INDEPENDENT_WORKLIST_v0.131.md](B_INDEPENDENT_WORKLIST_v0.131.md)（B 侧可先行工作清单）
- 本机工作区对齐单（未入库）：`E:/ds workstation/station 1/B-A_interface_alignment_v0.131.md`