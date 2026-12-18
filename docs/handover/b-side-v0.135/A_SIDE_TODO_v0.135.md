# A 侧待实现清单（B 侧开发暂停等待交接 · v0.135）

- **性质**：B 侧挂起后的 A 侧工作交接单（只写文档，不改代码）；B 侧自本清单产出起暂停新功能开发，待 A 完成本清单并回复后恢复。
- **基线**：`main` @ `db1b72c`（2026-12-18；PR #1–#8 已合并；工作区干净；未打 tag）。
- **配套**：[B1 接口契约与评审清单](B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md)、[待拍板事项决策简报](DECISION_BRIEF_v0.135.md)、[B1 表结构草案](case_profile_candidates.draft.sql)、[REMAINING_WORK v0.135](../REMAINING_WORK_v0.135.md)。
- **B 侧暂停范围**：模块 4/5/6/7 的新功能开发（含模块 6 画像候选落库/抽取管线/工作区接线、模块 6 事实底座、模块 5 留痕迁表、模块 4/7 业务实现）全部暂停；B 不再改代码，等 A 交接。
- **A 侧范围**：A 负责模块 1/2/3/8 与 Layer 0 共享底座；本清单只列**解除 B 阻塞所必需**及**A 侧门禁**的工程项，产品/律师决策（D-D3/D-D4/D-D6/P0-5）不在 A 侧实现范围。

## 一、优先级总览

| 编号 | 事项 | 阻塞 B 恢复？ | 归属/文件 | 交付形态 |
| :--- | :--- | :--- | :--- | :--- |
| **A-1** | B1 迁移基座 + `case_profile_candidates` 建表 | **是（硬阻塞）** | A；`apps/server/migrations/`（新建）、`db.ts` | 迁移 SQL/执行器 + 编号确认 + 测试 |
| **A-2** | `db.ts` 保存 `profile_json` 时保留 `fieldManualEdits` | **是（硬阻塞）** | A / 共享；`apps/server/src/db.ts` | 最小代码改动 + 回归测试 |
| **A-3** | `PATCH /api/cases/:caseId/profile` 登记手填字段 | **是（硬阻塞 409 保护）** | A（模块 2 路由）；`apps/server/src/routes/casesAndDashboard.ts` | 最小代码改动 + 测试 |
| **A-4** | 共享 seam 确认（路由注册/前端 API/共享类型/写域） | 否（确认即可） | A | 书面确认 |
| **A-5** | 修复 A/共享层 45 项 Windows 既有测试失败 | 否（但影响全量门禁） | A；22 个测试文件 + `teamTodoStore.ts` | 修复 + 全量测试对比 |
| **A-6** | C1 剩余解析调用点切换到显式策略 | 否（A 侧收尾） | A（模块 1/2）；5 个调用点 | 代码 + 零外呼测试 |
| **A-7** | （可选）Windows 测试环境配置 PDF 渲染器 | 否 | A/owner | 环境或明确保持 skip |

> 最小可恢复 B 的条件：**A-1 + A-2 + A-3 + A-4**（A-1 与 A-2 可先做；A-3 无需依赖 B 代码即可由 A 独立完成，见下）。A-5 是全量门禁转绿所需，A 若能同步推进更好。

---

## 二、A-1（P0）：B1 迁移基座 + 模块 6 候选表

### 现状

- 仓库**没有** `apps/server/migrations/` 目录；现有表全部写在 `apps/server/src/db.ts:getDb()` 的内联 `CREATE TABLE IF NOT EXISTS` 中；
- 远端没有 B1 分支/PR，A 侧尚未提供规范化迁移基座；
- B 侧模块 6 候选表、事实底座表，模块 4/7 新表，模块 5 留痕表都等待基座。

### 需要 A 实现

1. **迁移基座**（具体形式由 A 定，以下为 B 侧需要的契约能力）：
   - 编号 SQL 目录（如 `apps/server/migrations/NNNN_name.sql`）与启动执行器；
   - 迁移前用 `VACUUM INTO` 备份主库（并等待/处理 WAL 刷新），禁止覆盖已有备份；
   - 支持 dry-run（只检查不写）、重复执行幂等、失败不留下半迁移状态；
   - 测试环境（临时 `CASE_STORAGE_ROOT`）调用 `getDb()` 时自动按同一路径建表；
   - 规则：只允许新增表/索引或可空 `ALTER TABLE ADD COLUMN`，不改/删旧表列；
   - 说明迁移编号分配与后续 B 侧新表如何提报（B 已准备以下提案，编号请 A 确认或重排）：
     - `case_profile_candidates`（本清单立即需要；DDL 见 [`case_profile_candidates.draft.sql`](case_profile_candidates.draft.sql)）；
     - `template_generation_records`（模块 5，NOW-5 草案，曾建议 0002）；
     - `case_facts` / `case_fact_extraction_runs` / `case_fact_audit`（模块 6，NOW-2 草案，曾建议 0003）；
     - `temp_projects` / `contract_reviews` 及子表（模块 4，NOW-3 草案，曾建议 0004）；
     - `drafting_documents` / `drafting_events`（模块 7，NOW-4，曾建议 0005）。
2. **本次建表**：用 A 分配编号新增 `case_profile_candidates`（DDL 以 [`case_profile_candidates.draft.sql`](case_profile_candidates.draft.sql) 为准：17 列、`UNIQUE(case_id, dedupe_key)`、索引 `(case_id, status)`、`case_id` 外键 CASCADE、`doc_id` 不设外键、不加 CHECK）。

### 验收

- 在空库与含既有数据的库副本上执行迁移：exit 0，旧数据与旧表结构不变；
- 重复执行幂等；dry-run 不落盘；备份文件存在且可读；失败场景可回滚/不半迁移；
- 新表列、唯一约束、索引与草案一致；`PRAGMA table_info(case_profile_candidates)` 可验证；
- 测试环境自动建表，现有测试不因迁移报错；
- 交付时告知：迁移编号、文件路径、执行/备份/回滚方式、是否需要 B 补任何 SQL。

---

## 三、A-2（P0）：`db.ts` 保存时保留 `fieldManualEdits`

### 问题

- `apps/server/src/db.ts:saveCaseRow`（约 509 行起）当前用 `JSON.stringify(profile)` 整份覆写 `cases.profile_json`；`profileFromRow`/`normalizeProfileObject` 只保留 `CaseProfile` 已知字段；
- 手填保护账本 `fieldManualEdits` 需要以附加键存在 `cases.profile_json` 中（不改共享包 `CaseProfile` 类型），若整份覆写不带回，**任意一次案件资料保存都会把手填记录抹掉**，B 侧采纳候选的 409 保护就会失效。

### 需要 A 实现（最小改动，参考快照同口径）

- 新增内部函数（示意）：

```ts
function serializeProfileJson(db: DatabaseSync, profile: CaseProfile, isNew: boolean): string {
  if (!isNew) {
    try {
      const row = db.prepare('SELECT profile_json FROM cases WHERE id = ?').get(profile.caseId) as { profile_json?: string } | undefined;
      if (row?.profile_json) {
        const parsed = JSON.parse(row.profile_json) as { fieldManualEdits?: unknown };
        if (parsed?.fieldManualEdits && typeof parsed.fieldManualEdits === 'object') {
          return JSON.stringify({ ...profile, fieldManualEdits: parsed.fieldManualEdits });
        }
      }
    } catch { /* 旧库非法 JSON 不阻塞保存 */ }
  }
  return JSON.stringify(profile);
}
```

- `saveCaseRow` 中 insert 与 update 两处 `JSON.stringify(profile)` 改走该函数（insert/isNew 时保持原样）；
- 不改共享 `CaseProfile` 类型、不改旧表列、不迁移旧数据；只保留这一附加键。

### 验收

- 在 `cases.profile_json` 写入 `fieldManualEdits` 后，经 `updateCaseProfile` / `saveCaseRow` 保存其它字段，再读 `profile_json` 仍在；
- 新建案件（isNew=true）路径正常；旧库非法 JSON 不导致保存失败；
- 既有案件保存/磁盘 `_案件元数据.json`/`_案件摘要.md` 同步行为不变；
- 新增对应回归测试（A 侧或与 B 约定测试位置均可）。

---

## 四、A-3（P0）：`PATCH /api/cases/:caseId/profile` 登记手填字段

### 为什么需要 A 做

- 该路由属于 A 的模块 2：`apps/server/src/routes/casesAndDashboard.ts:235–254`；B 不可直接改 A 路由；
- B 侧将来要在「采纳候选」时识别律师手填值并返回 409，因此需要在**律师编辑案件资料**时把真正被改动的六个可抽字段登记进 `fieldManualEdits`；
- B 侧暂不写 `profileCandidates.ts`（暂停中），所以本项由 A 直接实现比对/写入，不依赖 B 新文件；只要写入格式符合 [B1 契约第三节](B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) 即可，B 后续按同一格式读取。

### 需要 A 实现

1. 在 `PATCH /api/cases/:caseId/profile` 中，`updateCaseProfile` 前读取 `before = getCaseRow(caseId)`（当前路由已校验存在性，可在校验后取），更新后比对六字段：`caseNumber`、`court`、`causeOfAction`、`ourParties`、`opponentParties`、`thirdParties`；
2. 只有**值真正发生变化**才登记（失焦自动保存、值没变不算）；当事人字段按 `PartyInfo.name` 数组比较；
3. 为每个变化字段写 `profile_json.fieldManualEdits[field]`：
   - 标量字段：`{ value, source: 'manual_edit', decidedAt: ISO, decidedBy: 'workbench' }`；
   - 当事人字段：`{ value: names.join('、'), values: names, source: 'manual_edit', decidedAt: ISO, decidedBy: 'workbench' }`；
   - 只更新 `fieldManualEdits` 这个键，不修改 `cases.updated_at` 等其它列（可直接 `UPDATE cases SET profile_json = ?` 写回合并后的 JSON）；
   - 写失败用 try/catch 包住，**不得阻断案件资料保存**（与既有保存行为一致）；
4. 建议把比对/写入抽成 A 侧小 helper 便于单测；依赖 A-2 的 `saveCaseRow` 保留逻辑，否则下一次保存会丢。

### 验收

- 律师在案件资料改案号/法院/案由/当事人后，`profile_json.fieldManualEdits` 出现对应记录，字段、格式与 B1 契约一致；
- 自动保存未改值、只改备注/阶段/承办人等非抽取字段时不产生记录；
- 记录写入后再次保存案件资料，记录仍在；
- 写记录失败不影响资料保存与响应；
- 新增路由级测试（PATCH → 读库断言）。

---

## 五、A-4（确认项）：共享 seam 现状核对

以下均已就绪，**只需 A 确认/知悉**，预计无需改动：

- [x] `apps/server/src/index.ts:113` 已注册 `registerCaseAnalysisRoutes(app)`（B 的候选路由直接加在 `routes/caseAnalysis.ts`）；
- [x] `apps/web/src/api.ts:31` 已展开 `caseAnalysisApi`（B 的前端候选客户端已合入）；
- [x] `packages/shared/src/extraction.ts`、`docKind.ts` 已在 `packages/shared/src/index.ts` 导出（PR #4 已合并）；
- [x] `apps/server/src/db.ts:765` 已导出 `withDocumentTransaction`；`ledgerService.ts:90` 已导出 `syncLedgerFiles`；`caseManager.ts:301` 已导出 `updateCaseProfile`；
- [x] `App.tsx:1235` 已挂载 `CaseInfoPanel`（B 下次只需在 `CaseInfoPanel.tsx` 内接线，不改 `App.tsx`）；
- [ ] **待 A 确认**：`CaseInfoPanel.tsx` 归 B 模块 6 写域（B 工作区接线只改此文件 + 测试）；
- [ ] **待 A 确认**：B 后续代码允许调用 `syncLedgerFiles()`（采纳候选后同步台账，只调用不改实现）。

---

## 六、A-5（P1）：修复 A/共享层 Windows 既有测试失败（45 项）

### 现状（见 [HANDOVER_WIN_TEST_COMPAT_2026-12-17](../HANDOVER_WIN_TEST_COMPAT_2026-12-17.md) 第 3.4 节）

- 当前服务端全量基线：**572 tests / 525 pass / 45 fail / 2 skipped**；45 项全部位于 A 模块/共享层的 22 个测试文件；
- 分类：目录 `fsync` EPERM 18 项（`teamTodo.test.ts` 17、`caseLogService.test.ts` 1，根因 `teamTodoStore.ts`）；临时目录清理 EPERM 16 项；符号链接 5 项；`0600` 权限 2 项；路径分隔符正则 1 项；`/Volumes` 路径假设 1 项；目录不可读断言 1 项；
- 涉及文件：`bulkCaseStatus`、`businessControlImport`、`caseAttorney`、`caseDismissal`、`caseFileTreeIntegrity`、`caseFilesAndStatus`、`caseLogService`、`caseNumberIndex`、`caseSafetyRegression`、`commandRouter`、`fullDiskScan`、`incrementalCaseScanner`、`intakeGuidance`、`intakeHearingFailure`、`localCaseScanner`、`runtimeSecurity`、`smsIntake`、`teamTodo`、`wechatAgentRuntime`、`wechatChannel`、`wechatDocumentIntake`、`workflow`（均为 `apps/server/src/tests/*.test.ts`）。

### 需要 A 实现

- 生产端修复：`teamTodoStore.ts` 的 `fsync` EPERM 兼容（Windows 下的持久化语义不能削弱）；
- 测试端兼容：复用 `apps/server/src/tests/helpers/winCompat.ts` 的 `removeTempDir`、`makeDirLink`/`makeFileLink`/`removeDirLink`、`assertPrivateFile`、`isPosix` 等；消除 `/Volumes` 硬编码与 POSIX 路径分隔符/权限假设；
- 不删除测试、不放宽业务断言；保持 macOS 兼容；
- 注：其中 1 项 `localCaseScanner` 偶发并发/临时目录抖动，按根因处理。

### 验收

- Windows 下 `pnpm --filter @litigation/server test` 新增失败为 0（目标 0 fail；如个别 skip 必须写明原因）；
- `pnpm build` exit 0；Web 115/115、Python 生成器 140 tests 不回归；
- 在 A 的 PR/回复中贴实际计数与改动文件清单。

---

## 七、A-6（P1）：C1 剩余解析调用点切换到显式策略（A 模块 1/2）

现状与建议见 [NOW-5 第二节](../b-side-v0.131/NOW-5_MODULE5_C1_LEFTOVERS_PREP.md)，A 侧待切换 5 处：

| 调用点 | 现状 | 建议 |
| :--- | :--- | :--- |
| `apps/server/src/caseNumberIndex.ts:98–118` | `parseDocumentFile({ skipVision: true })` | 改用 `parseDocumentForUse('preview', ...)`（只读、零外呼、临时目录清理） |
| `apps/server/src/intakeEngine.ts:244–251` | `parseDocumentFile({ forceMineru, onProgress })` | 显式区分：`forceMineru=true` 走 `ocr` 策略；否则走本地 `preview`/`register` 策略，不接受隐式默认 OCR |
| `apps/server/src/routes/intake.ts:242–258` | 同上 | 同上，保留 `onProgress` |
| `apps/server/src/wechatChannel/documentIntake.ts:175–183` | 本地文本提取 `skipVision/preferRawText`，其后单独 OCR 兜底 | 本地步骤改 `parseDocumentForUse('preview', ...)`；若保留 OCR 兜底必须显式 `ocr` 且可审计 |
| `apps/server/src/wechatChannel/fileSummary.ts:42–51` | 本地摘要 `parseDocumentFile({ skipVision:true, preferRawText:true })` | 改用 `parseDocumentForUse('preview', ...)` |

（`routes/system.ts:260` 已用 `reparsePreview`，保持；`wordEditor/docxEdit/textEditor/caseProfileExtractor/criminalReviewService` 已收口。）

**验收**：本地路径测试中替换 OCR/视觉客户端计数，断言 0 次外呼；显式 OCR 路径按 A 确认保留并可观察；无文本页/扫描 PDF 本地场景返回空页/失败原因但不外呼；临时目录清理。

---

## 八、A-7（可选）与其他确认

- **Windows PDF 渲染器**：绿色包已内置 Poppler 26.09.0；测试环境 2 项 `evidence` 渲染测试仍因缺渲染器显式 skip。绿色包外的测试机可配置 `PDFTOPPM_BIN`/PATH（或确认保持 skip），非 B 恢复阻塞项；
- **Agent 通道写概况**：`dshBridge.ts:1101` 也有 `updateCaseProfile` 调用；建议首次只登记人工 `PATCH profile` 的手填字段，Agent 写入是否算手填请 A 明确（默认不算，B 按此实现）；
- **后续 B 表编号**：A 建好基座后确认后续 B 表提交/编号规则（见 A-1 第 1 条）；
- **不在 A 侧范围**：D-D3/D-D4/D-D6/P0-5 产品与律师决策、`@oai/artifact-tool` 内置、tag/Release、模块 4/5/6/7 业务实现、绿色包重建、删除 `dist-portable\0.133`（用户已指示暂不删除）。

---

## 九、A 完成后交接与 B 恢复条件

A 完成后请回复（可回填下方确认单）并给出提交/PR 链接。B 收到后按以下顺序恢复：

1. 核对 A-1 迁移编号/建表与 A-2/A-3 实际代码，确认与 [B1 契约](B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) 一致；
2. 从最新 `main` 拉分支（如 `feat/mod6-profile-candidates-b1`）；
3. 按 B1 契约实现：`profileCandidates.ts` 服务 → `caseProfileExtractor.ts` 六段管线接入 → `routes/caseAnalysis.ts` 四个候选路由 → `CaseInfoPanel.tsx` 工作区接线 → 服务端/前端测试；
4. 跑 `pnpm build`、服务端/Web/Python 全量测试，与基线对比不新增失败；
5. 只有模块 6 候选闭环完成并验证后，B 才继续模块 6 事实底座；模块 4/7 仍需等 D-D3/D-D4/D-D6 与模块 5 P0-5 拍板。

### A 侧确认单（可直接回填）

```text
A 侧交接回复（B 侧暂停等待）：

A-1 迁移基座：
- 状态：☐ 已完成  ☐ 进行中  ☐ 暂排期
- 迁移目录/执行命令：____________________
- 备份/dry-run/回滚口径：____________________
- case_profile_candidates 迁移编号/文件：____________________
- 测试库自动建表：☐ 已支持  ☐ 说明：____________________

A-2 db.ts 保留 fieldManualEdits：☐ 已完成  ☐ 进行中  ☐ 暂排期；提交/PR：__________
A-3 PATCH profile 手填登记：☐ 已完成  ☐ 进行中  ☐ 暂排期；提交/PR：__________
A-4 确认：CaseInfoPanel.tsx 归 B 写域 ☐ 是  ☐ 否；B 可调 syncLedgerFiles ☐ 是  ☐ 否；其他：__________
A-5 Windows 45 项失败：☐ 已修复（计数：__ pass / __ fail / __ skip）  ☐ 部分  ☐ 暂排期
A-6 C1 调用点切换：☐ 已完成  ☐ 部分  ☐ 暂排期
A-7 其他：☐ Agent 写概况不算手填  ☐ 算手填  ☐ 后续表编号规则：__________

完成人/日期：__________
```

## 十、参考

- [B1 接口契约与评审清单（含 DDL、服务/路由/UI 契约）](B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md)
- [待拍板事项决策简报](DECISION_BRIEF_v0.135.md)
- [HANDOVER v0.135](../HANDOVER_v0.135.md)、[REMAINING_WORK v0.135](../REMAINING_WORK_v0.135.md)
- [HANDOVER_WIN_TEST_COMPAT_2026-12-17](../HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)（45 项失败明细）
- [NOW-5 模块 5/C1 收尾预备](../b-side-v0.131/NOW-5_MODULE5_C1_LEFTOVERS_PREP.md)（C1 调用点）
- [NOW-2 事实底座契约草案](../b-side-v0.131/NOW-2_M6_FACTS_CONTRACT_DRAFT.md)、[NOW-3 模块 4 决策材料](../b-side-v0.131/NOW-3_MODULE4_DECISION_MATERIAL.md)
