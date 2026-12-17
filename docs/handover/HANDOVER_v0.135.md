# HANDOVER v0.135（2026-12-18）— 模块 6 证据规则/抽取纯逻辑/候选确认 UI 与 LOCAL_SKILL_DIRS 修复

> **性质**：本轮工作已通过 PR #3–#6 合并进远端 `main`（`6b8bc6c`）；PR #1、#2 已分别合并 v0.131 与 v0.132–v0.134。本轮未打 tag（按既有流程待发布确认）。

## 一、本轮完成内容（按合并顺序）

### 1. 模块 6 证据目录规则服务端化（PR #3，`a883e98`，合并 `a61c57c`）
- 新增 `apps/server/src/evidenceListRules.ts`（来自 v0.172 已验证快照）与 `apps/server/src/tests/evidenceListExport.test.ts`。
- `apps/server/src/docxExporter.ts` 统一复用规则模块；表头新增「原始文件路径」、占位提示与纯文本摘要同步；条目类型改由规则模块定义并重导出。
- `apps/server/src/routes/caseAnalysis.ts` 导出路由默认只收 `02_我方提交材料/02_我方证据材料`，显式 `documentIds` 与手工 `entries` 均走同一规则归一，响应返回 `{ document, entries }`。
- 验证：server build exit 0；`evidenceListExport` + `evidence` 14 tests / 12 pass / 2 skipped（渲染器缺失 skip，与基线一致）；全量服务端 551 tests / 504 pass / 45 fail / 2 skipped（新增 5 项全过，多出的 1 项为既有 A 侧 `localCaseScanner` 并发/临时目录抖动，非本轮改动文件）。

### 2. 模块 6 抽取纯逻辑与共享类型（PR #4，`6bd6870`，合并 `3cb6674`）
- 新增 `packages/shared/src/docKind.ts`、`packages/shared/src/extraction.ts`，并在 `packages/shared/src/index.ts` 导出（共享类型只追加）。
- 新增 `apps/server/src/extraction/{keyPages,fieldWindows,quoteVerify,conflicts}.ts`：关键页选择、字段切窗（≤300 字/≤3 窗/≤6000 字）、逐字引文校验、引用区识别与案号聚类、冲突不选边。
- 新增 `apps/server/src/tests/extractionPureV145.test.ts`（8 项）与 `sharedExtractionV145.test.ts`（9 项）。
- 验证：shared/server build exit 0；全量 `pnpm build` exit 0；定向测试 17/17 pass。
- 边界：纯逻辑尚未接入 `caseProfileExtractor.ts` 或候选落库；`profileCandidates` 表/API 与抽取管线接线等待 A 的 B1 迁移基座，另起 PR。

### 3. 模块 6 画像候选确认 UI 独立组件（PR #5，`18c8f42`，合并 `37bc44c`）
- 新增 `apps/web/src/profileCandidateReview.ts`、`apps/web/src/components/ProfileCandidateReview.tsx`、`apps/web/src/profileCandidateConfirm.test.ts`（7 项）。
- `apps/web/src/api/caseAnalysis.ts`：`extractCaseProfile` 返回类型追加可选确认区字段；新增候选列表/采纳/忽略/恢复客户端方法（路径与服务端约定一致，服务端接口待 B1）。
- 验证：web build exit 0；web 全量测试 115 tests / 115 pass（本轮新增 7 项全部通过）。
- 边界：组件未接入案件工作区（当前远端无 `CaseInfoPanel.tsx`）；接线等 B1/接口确认后另做。

### 4. Windows `LOCAL_SKILL_DIRS` 解析修复（PR #6，`0f4486d`，合并 `6b8bc6c`）
- `apps/server/src/config.ts` 新增导出 `parseLocalSkillDirList(raw, platform)`：POSIX 仍按 `:` 拆分；Windows 按 `;` 拆分并保留盘符冒号，同时兼容默认 `~/.claude/skills:~/.agents/skills`；`.env.example` 说明同步更新。
- 新增 `apps/server/src/tests/localSkillDirs.test.ts`（4 项）。
- 验证：server build exit 0；定向测试 4/4 pass。

## 二、GitHub 状态

- PR #1（v0.131）已合并：`4c0a017`；PR #2（v0.132–v0.134）已合并：`5f2989a`。
- PR #3（证据目录规则）合并 `a61c57c`；PR #4（抽取纯逻辑）合并 `3cb6674`；PR #5（候选 UI）合并 `37bc44c`；PR #6（LOCAL_SKILL_DIRS）合并 `6b8bc6c`。
- 当前 `main` HEAD：`6b8bc6c`；本地 `main` 已同步；本轮文档提交随后进入 main。
- 未打 tag、未创建 Release；未重启本地 3090 服务（本轮为服务端/前端源码与测试，未启动服务验收）。

## 三、接口 / 配置变更

- `@litigation/shared` 新增导出：`DocKind`、`DOC_KINDS`、`DOC_KIND_LABELS`、`classifyDocumentKind`、`ROLE_MAP`、`isPartyAliasBlacklisted`、`PROFILE_EXTRACTION_FIELDS`、`ProfileCandidate`、`ProfileConflict`、`ProfileExtractionReport` 等。
- Web 客户端新增 `listProfileCandidates`/`acceptProfileCandidate`/`rejectProfileCandidate`/`reopenProfileCandidate` 与 `ProfileCandidate*Result` 类型；服务端对应路由尚未实现。
- 环境变量 `LOCAL_SKILL_DIRS`：Windows 推荐分号分隔；盘符冒号保留；旧默认冒号写法继续兼容。
- 无新数据库表、无新服务端路由；无 OCR/视觉调用；未改 A 侧模块 1/2/3/8 文件。

## 四、验证汇总（本轮实测）

| 项目 | 结果 |
| :--- | :--- |
| 全量 `pnpm build`（shared→legal-mcp→server→web） | exit 0 |
| 服务端全量（证据规则分支） | 551 tests / 504 pass / 45 fail / 2 skipped；本轮新增测试全过；45 项为既有 A/共享层 Windows 失败（含 1 项 localCaseScanner 抖动） |
| Web 全量（候选 UI 分支） | 115 tests / 115 pass |
| 抽取纯逻辑定向 | 17/17 pass |
| LOCAL_SKILL_DIRS 定向 | 4/4 pass |
| Python 生成器（v0.134 修复后） | 140 tests OK（见 v0.134 交接） |
| 绿色包 v0.135 重建（工作区外） | exit 0，`E:\lianyue-build\0.135\连越工作台`，3208.9 MB；server smoke 与 Office→PDF→PNG 冒烟通过 |

## 五、遗留 / 下一步

1. **B1 迁移基座与委托**：`case_profile_candidates` 表、候选路由、画像候选 UI 接线、`caseProfileExtractor.ts` 接入新抽取管线与候选落库；这些是下一批模块 6 工程，需 A 的 B1 与共享接口确认。
2. **A 侧**：A/共享层 Windows 既有测试失败（本轮全量 45 项，1 项为 localCaseScanner 抖动）与 B1 迁移基座。
3. **待产品/律师决定**：D-D3（合同审查修订版形式）、D-D4（临时项目转正）、D-D6（模块 7 样板）、P0-5（模块 5 模板缺口）。
4. **绿色包**：已用最新 main 在**工作区外**重新构建 `E:\lianyue-build\0.135\连越工作台`（`-Version 0.135 -OutDir E:\lianyue-build`，exit 0，3208.9 MB，server `/api/health` 200 与 LibreOffice/Poppler 转换冒烟通过）；仍待决定是否内置 `@oai/artifact-tool`（约 116 MB）。注意 DSH 工作区 ACL 问题见 v0.133 交接。
5. **清理**：工作区内失败的 `dist-portable\0.133` 半成品仍在（git 忽略）；删除前需用户确认。
6. **版本/发布**：未打 tag；是否将 v0.131–v0.135 正式打 tag/Release 由发布负责人确认。

## 六、提交与入口

- 功能提交：`a883e98`、`6bd6870`、`18c8f42`、`0f4486d`；合并提交见第二节。
- 文档提交紧随其后，更新 `docs/handover/README.md`、根目录 `README.md`/`CHANGELOG.md`/`AGENTS.md`。
- 后续待办：[`REMAINING_WORK_v0.135.md`](REMAINING_WORK_v0.135.md)。
