# NOW-1 模块 6 旧能力迁移对照（v0.131）

- **日期**：2026-12-17
- **性质**：B 侧先行盘点（只读对照；不改代码、不迁数据、不提前占版本号）。
- **快照来源**：`E:/ds workstation/station 1/lianyue-lawyer-workbench-main/versions/v0.172-20261215224419.zip`（已通过本地测试的 v0.172 源码，非工作目录）。
- **对照目标**：当前分支 `fix/win-test-compat`（基于 PR #1 `feat/b0-docchain-module5`，v0.131）。
- **固定约束**：OCR 继续走 **PRO 4000**，不迁移连越 OCR；预览/登记/抽取零 OCR/视觉外呼；不碰 A 侧模块 1/2/3/8 文件；新表等 A 的 B1 迁移基座；PR #1 未合并期间不把新功能代码堆到现有分支。

## 一、远端模块 6 现状（与快照对照）

| 能力 | 远端 v0.131 现状 | 快照 v0.172 对应资产 | 迁移结论 |
| :--- | :--- | :--- | :--- |
| 案卷画像抽取 | `apps/server/src/caseProfileExtractor.ts`（273 行）：一次模型调用直接写 `CaseProfile`，无逐字引用校验、无候选、无冲突表 | `caseProfileExtractor.ts`（983 行）：六段管线 + 候选 + 冲突 + 降级 | **核心缺口**；不能整文件覆盖（远端已有 C1 `parseDocumentForUse('preview')` 与并发锁） |
| 抽取纯逻辑 | 无 `extraction/` 目录；无 `packages/shared/src/extraction.ts`、`docKind.ts` | `extraction/{keyPages,fieldWindows,quoteVerify,conflicts}.ts`（100/250/153/231 行）；`shared/extraction.ts`（141 行）；`shared/docKind.ts`（289 行） | 可先按要求合并为无表 PR |
| 画像候选落库 | 无 `case_profile_candidates` 表、无 `profileCandidates.ts`、无候选路由 | `profileCandidates.ts`（585 行）+ 快照 `db.ts` 表 DDL（约 204–227 行）+ 候选路由（快照 `routes/cases.ts` 230–341 行） | **等 B1**；候选 UI 可先独立做 |
| 画像候选 UI | 远端无 `views/` 目录，`apps/web/src/App.tsx` 1416 行；无候选组件 | `profileCandidateReview.ts`（281 行）、`components/ProfileCandidateReview.tsx`（229 行）、`CaseInfoPanel.tsx` 接入点 | 独立组件 + mock 先做，接工作区待 B1/前端入口对齐 |
| 证据目录规则 | 远端 `routes/caseAnalysis.ts` 81–112 行内联规则；无 `evidenceListRules.ts`；`docxExporter.EvidenceListEntry` 仅 5 字段 | `evidenceListRules.ts`（259 行）、`skills/evidence-list/SKILL.md`、`docxExporter.ts` 扩展、路由段（快照 `routes/cases.ts` 833 行起） | **可直接拆纯 B PR**（无新表） |
| 刑事阅卷暂停 | 远端 `criminalReviewService.ts`（1190 行）只有 cancel/resume/abandon/ocr，无 `/pause` 路由；`resume` 白名单里保留了 `paused` 但无产生 `paused` 的入口 | 快照 `criminalReviewService.ts`（1377 行）含 `pauseRequested`、`pause()`、`handleCriminalReviewPause`；`routes/criminalReview.ts` 含 `/pause`；`criminalReviewPause.test.ts`（403 行，5 项） | 先确认远端是否仍需要暂停；需要再做独立 PR |
| OCR 路线 | PRO 4000/MinerU 单通道，C1 守卫已接入 | 快照是连越 OCR 路线（`lianyueOcrClient`） | **不迁移**；抽取只读已解析页文本 |
| 案件事实底座（M6） | 未开始；无 `case_facts` 等表 | 无实现（只有施工方案） | 见 NOW-2 契约草案 |

补充核对（避免误判）：
- 远端 `db.ts` **已有** `document_pages.locator_type/start_line/end_line` 补列与 `getDocumentPages` 读取，无需为本项再改 db。
- 远端 `packages/shared/src/caseNumber.ts` 与快照同名文件内容一致（已迁移），本项不重复搬。
- 远端 `db.ts` 中**没有** `case_profile_candidates` 表（已 grep 确认）。
- 远端无 `apps/server/src/extraction/` 目录（已确认）。

## 二、逐项迁移清单（文件 / 接口 / 表 / 测试 / 依赖）

### 2.1 抽取六段管线（纯逻辑优先，对应 `feat/mod6-extraction-core`）

| 文件 | 快照内容 | 处理方式 |
| :--- | :--- | :--- |
| `apps/server/src/extraction/keyPages.ts` | 关键页选择（首页 + 案号/法院锚点页 + 末页，每份 ≤3 页） | 新增；无表无 IO |
| `apps/server/src/extraction/fieldWindows.ts` | 按字段切窗（案号/法院/当事人/落款/案由），单窗 ≤300 字、每字段 ≤3 窗、总上下文 ≤6000 字 | 新增；无表无 IO |
| `apps/server/src/extraction/quoteVerify.ts` | 引文归一化 + 逐字命中 + 原文 offset 映射 | 新增；无表无 IO |
| `apps/server/src/extraction/conflicts.ts` | 案号引用区识别、按案号聚类、多来源字段冲突聚合（不选边） | 新增；无表无 IO |
| `packages/shared/src/extraction.ts` | `ProfileExtractionField`/`ProfileCandidate`/`ProfileConflict`/`ProfileExtractionReport` 等共享类型 | 新增（共享类型，按 A 分区约定导出） |
| `packages/shared/src/docKind.ts` | `DocKind`、`classifyDocumentKind`、`ROLE_MAP`、`isPartyAliasBlacklisted`、`DOC_KIND_LABELS` | 新增（共享类型，抽取与测试依赖） |
| `apps/server/src/caseProfileExtractor.ts` | 快照 983 行管线：选页 → 切窗 → 模型 → 逐字校验 → 冲突 → 候选；同时依赖 `profileCandidates.ts` | **合并改造**，保留远端 C1 预览策略与现有导出函数兼容；本 PR 先落纯逻辑/无表部分，候选落库留到下一 PR |

相关测试（快照）：
- `apps/server/src/tests/extractionPipelineV145.test.ts`（18 个 test：选页、切窗、引文校验、案号聚类、冲突不选边、管线写/不写 profile、非诉不抽案号、手填保护、当事人角色、多案聚类）。
- `apps/server/src/tests/sharedExtractionV145.test.ts`（9 个 test：案号归一/解析/白名单、文书类型、角色词、代称黑名单、报告结构兼容）。
- `apps/server/src/tests/extractionSedimentV146.test.ts`（4 个 test：OCR 差字静默、聚合候选、O/0 变体、驳回抑制与恢复）。
- 远端现有 `apps/server/src/tests/caseProfileExtractor.test.ts`（2 个 test：本地补读、低置信度不写）必须继续通过。

依赖：`@litigation/shared` 的 `docKind`/`extraction` 导出；远端 `caseProfileExtractor.ts` 现有 C1 调用（`parseDocumentForUse('preview')`）必须保留；模型调用继续走 `modelProvider`（隐私开关不新增 provider）。**无新建表**。

### 2.2 画像候选（落库/API 等 B1；UI 可先独立）

| 文件/接口 | 快照内容 | 远端动作 |
| :--- | :--- | :--- |
| `apps/server/src/profileCandidates.ts`（585 行） | 候选去重键、upsert（已 accepted/rejected 不被重抽重置）、列表、接受/驳回/恢复、手填保护（`PROFILE_FIELD_MANUALLY_EDITED`）、手动编辑记录 | 新增服务（等表） |
| `apps/server/src/db.ts` | `case_profile_candidates` DDL：`id, case_id, field, value, doc_id, page_number, locator_type, quote, source_kind, confidence, status, note, dedupe_key, created_at, decided_at, decided_by, source`，`UNIQUE(case_id, dedupe_key)`，索引 `(case_id,status)` | 由 A 的 B1 基座建表（B 提交 SQL 草案，见 NOW-2 约定） |
| `POST /api/cases/:caseId/extract-profile` | 路径不变；响应在原 6 字段外追加 `conflicts/candidates/rejected/warnings/truncated`；候选落库并回填 id | 扩展 `routes/caseAnalysis.ts` 现有单条路由（B 文件） |
| `GET /api/cases/:caseId/profile-candidates?status=` | 列表（含 `toProfileCandidateView`） | 新增到 `routes/caseAnalysis.ts`（B 文件） |
| `POST /api/cases/:caseId/profile-candidates/:id/accept` | 可带 `overwriteManual`；手填保护返回 409 + `code/field/candidate` | 新增（B 文件） |
| `POST /api/cases/:caseId/profile-candidates/:id/reject`、`/reopen` | 驳回/恢复；恢复后重新出现 | 新增（B 文件） |
| `apps/web/src/profileCandidateReview.ts` + `components/ProfileCandidateReview.tsx` | 分组/出处格式化、冲突并排不预选、采纳/驳回编排、409 二次确认 | 先做独立组件 + mock + 单测（`feat/mod6-profile-candidate-ui`）；接入案件工作区等 B1/入口对齐 |
| 快照 `apps/web/src/profileCandidateConfirm.test.ts` | 7 个前端 test（API 路径、双列卡片、409 流程、刷新、失败透传、空态不渲染） | 作为前端单测蓝本 |

依赖：`case_profile_candidates` 表（B1）、共享 `extraction` 类型；`syncLedgerFiles()` 调用（接受候选后同步台账）需确认远端对应函数与写域（A 侧台账同步只能调用，不改 A 文件）。

### 2.3 证据目录规则（`feat/mod6-evidence-rules`，无新表）

| 文件/接口 | 快照内容 | 远端动作 |
| :--- | :--- | :--- |
| `apps/server/src/evidenceListRules.ts`（259 行） | 编排阶段（基础法律关系→履约→违约/催告→损失→其他）、证据名/来源/形式/页数/证明目的、机械摘要替换为待律师填写占位、ingest 归一、`formatEvidenceSource`；与 `skills/evidence-list/SKILL.md` 一致性常量 | 新增（纯 B 模块 6） |
| `apps/server/src/docxExporter.ts` | 快照把 `EvidenceListEntry` 类型改由 `evidenceListRules.ts` 定义并重导出，`generateEvidenceListDocx` 接收 `EvidenceListEntryInput[]` | 按快照对齐（改 `EvidenceListEntry` 字段与调用方；`docxExporter` 属共享导出工具，改动需 A 复核） |
| `POST /api/cases/:caseId/export/evidence-list` | 默认只收 `02_我方提交材料/02_我方证据材料`；显式 `documentIds` 按目录判定来源；无我方证据材料 400；手工 `entries` 走同一规则归一 | 修改 `routes/caseAnalysis.ts` 对应段（B 文件），替换内联规则 |
| `skills/evidence-list/SKILL.md` | 远端已存在同名 skill | 只读引用，不修改 |

相关测试（快照 `apps/server/src/tests/evidenceListExport.test.ts` 5 项）：规则与 SKILL 一致、排序/来源/页数/证明目的、默认导出 DOCX 回读、显式选材、无材料 400。远端现有 `evidence.test.ts` 需继续通过；`EvidenceListEntry` 类型变更会波及 `routes/caseAnalysis.ts` 与任何引用处，改前先 grep。

### 2.4 刑事阅卷暂停（`feat/mod6-criminal-review-pause`，可选，先确认需求）

| 项 | 快照 | 远端 |
| :--- | :--- | :--- |
| 路由 | `POST /api/cases/:caseId/criminal-review/pause`（`routes/criminalReview.ts` 21 行） | 无；路由集中在 `routes/caseAnalysis.ts` 116–122 行 |
| 服务 | `pauseRequested` 标志、`pause(caseId, runId?)`（落 `paused`，不被进度覆盖为 cancelled）、`handleCriminalReviewPause`、`pauseCriminalReview` 导出（快照 `criminalReviewService.ts` 91–92、1036–1085、1340–1387 行） | `criminalReviewService.ts` 无 pause 方法；`resume` 第 976 行仅把 `paused` 列在可续阅状态中 |
| 测试 | `criminalReviewPause.test.ts` 5 项：暂停落 paused/续阅同 runId、进度回退轮询、重复候选复核、GET status 只读、暂停收尾窗口取消优先 | 现有 `criminalReviewService.test.ts`、`criminalReviewDefects.test.ts` 必须保持通过 |
| 前端 | 快照有 `components/CriminalReviewPanel.tsx`、`hooks/useCriminalReview.ts`、`criminalReviewControls.ts` 等（远端结构不同） | 若确认要做，先看远端前端入口形态再决定，不整包覆盖 |

依赖：先与用户确认「远端是否仍要刑事阅卷暂停」；确认前不实施。实施时只改 `criminalReviewService.ts` 与 `routes/caseAnalysis.ts`（均为 B 模块 6 文件），并保留现有 cancel/resume 语义。

### 2.5 OCR（不迁移，仅登记口径）

- 远端继续 PRO 4000/MinerU：同 Key 并发=1、单 PDF ≤20 页/≤20MiB、右栏预览/登记/重解析零 OCR/视觉。
- 快照连越 OCR 相关文件（`lianyueOcrClient.ts`、`lianyueOcr*`）**不搬、不并存**。
- 抽取/画像管线只读 `document_pages`；无文本页标 `needs_ocr` 或 `warnings`，不自动调用 OCR。

## 三、建议 PR 切分（与工作清单第三节对应）

| 顺序 | 分支 | 内容 | 前置 | 依赖表 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `fix/win-test-compat`（现有） | rebase 后开 PR；不含本盘点之外的模块 6 新功能 | PR #1 合并 | 无 |
| 2 | `feat/mod6-evidence-rules` | `evidenceListRules.ts` + `docxExporter` 类型对齐 + 路由段替换 + 测试 | PR #1 合并 | 无 |
| 3 | `feat/mod6-extraction-core` | `extraction/*` + `shared/extraction.ts` + `shared/docKind.ts` + 抽取管线纯逻辑/测试；候选落库接口留桩或适配 | PR #1 合并 | 无（纯逻辑）/候选落库延后 |
| 4 | `feat/mod6-profile-candidate-ui` | 独立确认区组件 + 纯逻辑 + mock 单测 | PR #1 合并；前端公共入口先对齐 A | 无（mock） |
| 5 | `feat/mod6-facts-schema-api` 等 | NOW-2 契约 → M6.1–M6.4 | A 的 B1 + 类型/API seam | 是（B1） |
| 6 | `feat/mod6-criminal-review-pause` | 暂停/恢复补全 | 需求确认后 | 无 |

## 四、风险与冲突点

1. **`caseProfileExtractor.ts` 分叉**：远端 273 行已接入 C1 预览策略且被 `routes/caseAnalysis.ts` 调用；快照 983 行含完整管线但依赖 `profileCandidates.ts`。迁移必须保留远端预览策略与 `extractCaseProfileFromMaterials` 导出兼容，不能整文件覆盖；若候选服务未就绪，先以可注入的候选 sink 或纯函数返回报告，避免写半截表。
2. **共享类型导出**：`extraction.ts`、`docKind.ts` 落在 `packages/shared/src`，需按 A 的分区/重导出约定接入；`ProfileExtractionReport` 原六个字段语义不变，只做追加。
3. **前端结构差异**：远端没有快照的 `views/` 目录，`App.tsx` 是单体；不能照搬 `CaseInfoPanel.tsx`/`App.tsx` wiring。UI 先独立组件 + mock，接线另行对齐。
4. **证据入口类型连锁**：`docxExporter.EvidenceListEntry` 由 5 字段扩到含 `source/relPath/docId`，会波及导出路由与调用方；改前 grep 全部引用。
5. **刑事阅卷分叉**：远端 1190 行与快照 1377 行已分叉，不能整文件替换；只移植 pause 语义并回归现有测试。
6. **测试夹具**：快照测试中引用了 `@litigation/shared` 新类型；合成夹具见 NOW-6，不使用真实案卷。

## 五、本轮核对结论（可直接作为拆 PR 的输入）

- 模块 6 旧能力共 5 块：六段抽取管线、画像候选（服务+UI）、证据目录规则、刑事阅卷暂停、OCR（不迁移）。
- 可立即做且无表依赖：证据目录规则、抽取纯逻辑与共享类型、画像候选独立 UI。
- 必须等 B1：`case_profile_candidates` 表与候选 API 落库、工作区接线。
- 必须等确认：刑事阅卷 pause 是否仍需要；A 对共享类型/导出工具的复核。
