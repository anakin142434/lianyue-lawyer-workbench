# B1 接口契约与评审清单：模块 6 画像候选（B 侧提案 · v0.135）

- **性质**：设计/契约文档（只写文档，不改代码）；待 A 确认 B1 迁移基座与 seam 后按本契约开分支实现。
- **基线**：`main` @ `db1b72c`（2026-12-18，工作区干净；PR #1–#8 已合并；未打 tag）。
- **适用模块**：模块 6 案卷梳理（B）；A 侧/共享底座只列 seam 与待确认项，不代改。
- **附件**：表结构草案 [`case_profile_candidates.draft.sql`](case_profile_candidates.draft.sql)。
- **参考**：[NOW-1 模块 6 迁移对照](../b-side-v0.131/NOW-1_MODULE6_MIGRATION_MAP.md)、[NOW-7 接口台账](../b-side-v0.131/NOW-7_INTERFACE_LEDGER.md)、[HANDOVER v0.135](../HANDOVER_v0.135.md)、[REMAINING_WORK v0.135](../REMAINING_WORK_v0.135.md)。
- **事实依据**：除文档外，已对照当前 `main` 源码与 v0.172 快照参考实现（`profileCandidates.ts`、`caseProfileExtractor.ts`、`routes/cases.ts`、`db.ts` 候选 DDL）；快照只作行为参考，不整文件覆盖，不迁移连越 OCR。

## 一、现状与缺口（HEAD `db1b72c` 实测）

| 能力 | 当前 main 状态 | 本次动作 |
| :--- | :--- | :--- |
| 抽取纯逻辑 | 已合并：`apps/server/src/extraction/{keyPages,fieldWindows,quoteVerify,conflicts}.ts`，定向 17/17 通过 | 接入管线，不改纯逻辑语义 |
| 共享类型 | 已合并：`packages/shared/src/extraction.ts`、`docKind.ts` 并从 `index.ts` 导出 | 无需新增共享类型 |
| 证据目录规则 | 已合并：`evidenceListRules.ts` + 路由/导出对齐 | 不在本契约范围 |
| 画像候选 UI | 已合并独立组件 `ProfileCandidateReview.tsx`、纯逻辑 `profileCandidateReview.ts`、7 项前端测试 | 待接入 `CaseInfoPanel.tsx` 工作区 |
| 前端 API 客户端 | `apps/web/src/api/caseAnalysis.ts` 已有 `extractCaseProfile` 与 `list/accept/reject/reopenProfileCandidate` 及返回类型 | 路径与响应结构作为契约冻结，服务端按此实现 |
| 候选落库 | **缺失**：无 `case_profile_candidates` 表、无 `profileCandidates.ts`、无候选路由；`apps/server/migrations/` 目录尚不存在 | 本契约主体，等 B1 |
| 抽取管线 | `caseProfileExtractor.ts`（273 行）仍为「整篇材料 → 一次模型 → 直接写概况」；保留 C1 `parseDocumentForUse('preview')` 与 `activeExtractions` 并发去重 | 改为六段管线，保留旧导出/旧测试/C1 策略 |
| 手填保护 | 服务端无 `fieldManualEdits` 记录；`PATCH /api/cases/:caseId/profile` 在 A 侧路由，直接 `updateCaseProfile` | 需要 A 侧 1 处 hook + `db.ts` 保留字段（见第四节） |
| 工作区接线 | `CaseInfoPanel.tsx` 仅调用抽取并展示消息，未渲染候选确认区 | 在 `CaseInfoPanel.tsx` 内最小接线（见第八节） |

**基线验证数（接手时口径）**：全量 `pnpm build` exit 0；Web 115/115；服务端 572 tests / 525 pass / 45 fail / 2 skipped（45 项为既有 A/共享层 Windows 失败）；抽取定向 17/17；LOCAL_SKILL_DIRS 4/4；Python 生成器 140 tests OK。本契约实现后不得新增失败。

## 二、目标与硬约束

1. 只改模块 6（B）：`caseProfileExtractor.ts`、新增 `profileCandidates.ts`、`routes/caseAnalysis.ts`、`CaseInfoPanel.tsx` 及对应测试/迁移 SQL；不改 A 的模块 1/2/3/8 业务代码。
2. **抽取只给候选与出处，未经律师确认不写概况**；直接写入仅限「一致 + 逐字引用通过 + 字段为空 + 未被手填 + 无冲突/低置信/多案」的既有兼容路径。
3. 保留 C1 文档入口：只读 `document_pages` 或 `parseDocumentForUse('preview')` 本地文本层；**不调用 OCR/视觉**，不写 `document_pages.text`/`ocr_corrected`；OCR 继续走 PRO 4000 既有队列。
4. 不覆盖律师手填值：采纳候选命中手填保护返回 409 且**零写入**；显式 `overwriteManual: true` 才覆盖。
5. 兼容：`extract-profile` 原六个响应字段语义与类型不变，只追加 `conflicts/candidates/rejected/warnings/truncated`；`caseProfileExtractor.test.ts` 既有 2 项继续通过。
6. 迁移只做增量：仅新增表/索引，不改旧表列、不做数据回填；迁移执行/备份/dry-run/回滚由 A 的 B1 基座负责。
7. 单机 SQLite 私有数据，不入坚果云；测试只能用临时 `CASE_STORAGE_ROOT` 与合成夹具，不碰真实案卷。

## 三、数据模型契约

### 3.1 新表 `case_profile_candidates`

完整 DDL 见 [`case_profile_candidates.draft.sql`](case_profile_candidates.draft.sql)。字段与约束：

- 列：`id, case_id, field, value, doc_id, page_number, locator_type, quote, source_kind, confidence, status, note, dedupe_key, created_at, decided_at, decided_by, source`；
- `case_id REFERENCES cases(id) ON DELETE CASCADE`；`UNIQUE (case_id, dedupe_key)`；索引 `(case_id, status)`；
- `doc_id` 故意不设外键：抽取可直接读磁盘原件（无 `documents` 行）或文档删除后候选仍需保留出处；
- 不加 CHECK 约束（沿用既有表口径），`field`/`status` 由服务层校验；
- `status` 落库取值 `pending | accepted | rejected`；共享层 `ProfileCandidateStatus` 的 `confirmed` 与 `accepted` 同义（查询参数两种写法都接受）。

### 3.2 `cases.profile_json.fieldManualEdits`（不新增表/共享类型）

手填保护账本存在 `cases.profile_json` 的附加键 `fieldManualEdits`，共享包 `CaseProfile` 类型**不新增字段**（不改包类型）：

```json
{
  "fieldManualEdits": {
    "court": { "value": "上海市浦东新区人民法院", "source": "manual_edit", "decidedAt": "2026-12-18T00:00:00.000Z", "decidedBy": "workbench" },
    "ourParties": { "value": "张三、李四", "values": ["张三", "李四"], "source": "candidate_accept", "candidateId": "cand_xxx", "decidedAt": "...", "decidedBy": "workbench" }
  }
}
```

- 只覆盖六个可抽字段：`caseNumber/court/causeOfAction/ourParties/opponentParties/thirdParties`；
- `source`：`candidate_accept`（确认表采纳）或 `manual_edit`（案件资料里手填）；
- 当事人字段同时存 `value`（「、」连接）与 `values` 数组；
- 单机 SQLite 私有数据：只存本机 `profile_json`，不写入 `_案件元数据.json`/坚果云，跨机不同步（与快照一致）；
- **持久化不变量**：任何整份覆写 `cases.profile_json` 的路径都必须带回已有 `fieldManualEdits`，否则一次普通资料保存就会抹掉保护（当前 `db.ts:saveCaseRow` 不保留，见第四节 B1-2）。

### 3.3 候选展示视图（`toProfileCandidateView`）

在共享 `ProfileCandidate` 基础上追加 `docId/dedupeKey/sourceKind/locatorType/createdAt/decidedAt/decidedBy/storedStatus`：

- `status`：落库 `accepted` → `confirmed`，`rejected` → `rejected`，其余 `pending`；
- `quoteVerified` 由不变量回推：`confidence > 0 && quote.trim() !== ''`（表不存布尔列）。因此**落库时必须保证：引文未逐字命中 ⇒ 不存 quote（空串）或 confidence=0**；
- `reason` 来自 `note`；`updatedAt` = `decidedAt || createdAt`；`page` = `page_number`；`source` 为案卷相对路径/文件名；
- `docKind` 表内不落库，视图可不返回（前端 `formatCandidateLocator` 已按缺省处理）。

## 四、B1 迁移基座与 A / 共享 seam（评审清单）

> 下表每一行都需要 A 明确回复。B 在 A 回复前不开始接入代码。

| 编号 | 事项 | 当前缺口（HEAD） | B 提案 | 确认人 | 阻塞 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| B1-1 | 编号 SQL/迁移执行器/回滚 | `apps/server/migrations/` 不存在；表都在 `db.ts:getDb()` 内联创建；B1 基座待 A | B 提供 `case_profile_candidates.draft.sql`；A 分配编号与目录（如 `apps/server/migrations/000X_case_profile_candidates.sql`）并定义启动执行、`VACUUM INTO` 备份、dry-run、失败回滚口径 | A（B1 负责人） | **阻塞落库** |
| B1-2 | `db.ts` 保留 `fieldManualEdits` | `saveCaseRow`（`db.ts:509` 起）用 `JSON.stringify(profile)` 整份覆写 `profile_json`；`profileFromRow` 的 `normalizeProfileObject` 不保留未知键 → 任意资料保存会清掉手填账本 | 采用快照最小改法：新增 `serializeProfileJson(db, profile, isNew)`，`isNew=false` 时读旧行，若存在对象型 `fieldManualEdits` 则写回 `{...profile, fieldManualEdits}`；`saveCaseRow` 两处 `JSON.stringify(profile)` 改用它。改动仅在 `db.ts`（A 复核），约 20 行 | A 复核/落地（或授权 B 在 A review 下改） | **阻塞 409 手填保护** |
| B1-3 | `PATCH /api/cases/:caseId/profile` 记录手填 | 路由在 A 侧 `routes/casesAndDashboard.ts:235–254`；更新后未比对/登记六字段变化 | B 在 `profileCandidates.ts` 导出 `recordManualProfileEditsIfChanged(caseId, before: CaseProfile, after: CaseProfile, options?)`（内部比对六字段，仅真正变化才登记，值不变/失焦不锁）；A 在该路由 `updateCaseProfile` 成功后加 try/catch 调用（失败不阻断保存）。若 A 不便改，授权 B 做 1 处最小改动并由 A review。Agent 通道（`dshBridge.ts:1101`）本次建议不登记，保持一致口径 | A（模块 2 路由 owner） | **阻塞手填 409** |
| B1-4 | 共享类型/导出 | `packages/shared/src/extraction.ts`、`docKind.ts` 已导出（PR #4） | 本契约不再新增共享类型/导出；请 A 复核确认 | A | 不阻塞（已就绪） |
| B1-5 | 路由注册 / 前端聚合 | `index.ts:113` 已注册 `registerCaseAnalysisRoutes`；`apps/web/src/api.ts:31` 已展开 `caseAnalysisApi` | 候选路由直接加在 B 的 `routes/caseAnalysis.ts`；不改 `index.ts`/`api.ts` | A 知晓 | 不阻塞 |
| B1-6 | `CaseInfoPanel.tsx` 写域 | 组件在 `apps/web/src/components/CaseInfoPanel.tsx`，`App.tsx:1235` 已挂载 | 工作区接线只改 `CaseInfoPanel.tsx`（B 模块 6 组件）与新增测试；不改 `App.tsx` | A 确认组件归属 | 阻塞 UI 接线 |
| B1-7 | 共享函数调用 | `withDocumentTransaction`（`db.ts:765` 导出）、`syncLedgerFiles`（`ledgerService.ts:90` 导出）、`updateCaseProfile`（`caseManager.ts:301`）均已存在 | B 的候选服务/路由可 import 调用（不改其实现）；确认符合写域 | A 知晓/确认 | 不阻塞 |
| B1-8 | 测试库迁移 | 服务端测试用临时 `CASE_STORAGE_ROOT` + `getDb()` 初始化 | B1 基座让 `getDb()`（或测试 helper）在临时库自动建 `case_profile_candidates`；B 测试不手工建表、不碰真实库 | A | 阻塞测试 |
| B1-9 | 上线顺序 | B 代码依赖新表存在 | A 的 B1 迁移先合入；B 分支从含 B1 的最新 `main` 开出并实现；B 代码不自行执行迁移。回滚：回退代码即可，表为纯增量，旧代码忽略该表 | A/B | 上线顺序 |

**建议的 A 侧最小 diff 形状（供评审，非本次改动）**：

```ts
// apps/server/src/profileCandidates.ts（B 新文件，导出给 A 路由调用）
export function recordManualProfileEditsIfChanged(
  caseId: string,
  before: CaseProfile,
  after: CaseProfile,
  options?: { decidedBy?: string }
): void;

// apps/server/src/routes/casesAndDashboard.ts（A 路由）
// const before = getCaseRow(req.params.caseId); ... 现有校验 ...
const updated = updateCaseProfile(req.params.caseId, patch);
if (!updated) return reply.code(404).send({ error: '案件不存在' });
try { recordManualProfileEditsIfChanged(req.params.caseId, before.profile, updated); } catch { /* 不阻断资料保存 */ }
syncLedgerFiles();
return { profile: updated };
```

**已知取舍（评审时确认）**：

- 只有进入 `fieldManualEdits` 的字段才触发 409；抽取器直接写入的字段（未手填）在律师显式点「采纳」时可被候选替换，属于显式操作，不弹 409；
- 手填账本仅本机 SQLite；换机/删库后保护不跨机延续（与候选表同为本机缓存性质）；
- 重复抽取按 `dedupe_key` 更新候选内容，但**不重置** `accepted/rejected` 状态；被驳回的值按 `(field, 归一值)` 在抽取阶段抑制，`reopen` 后恢复。

## 五、服务层契约：`apps/server/src/profileCandidates.ts`（B 新文件）

### 5.1 导出接口

```ts
export type StoredCandidateStatus = 'pending' | 'accepted' | 'rejected';
export interface ProfileCandidateInput {
  field: ProfileExtractionField | string; value: string;
  docId?: string; page?: number; locatorType?: string; quote?: string;
  sourceKind?: string; confidence?: number; note?: string; reason?: string; source?: string;
}
export interface StoredProfileCandidate {
  id: string; caseId: string; field: ProfileExtractionField; value: string;
  docId: string; pageNumber: number; locatorType: string; quote: string;
  sourceKind: string; confidence: number; status: StoredCandidateStatus;
  note?: string; dedupeKey: string; source: string;
  createdAt: string; decidedAt?: string; decidedBy?: string;
}
export interface ProfileFieldManualEdit {
  value: string; values?: string[];
  source: 'candidate_accept' | 'manual_edit';
  candidateId?: string; decidedAt: string; decidedBy: string;
}
export type ProfileFieldManualEdits = Partial<Record<ProfileExtractionField, ProfileFieldManualEdit>>;

export function isProfileExtractionField(value: unknown): value is ProfileExtractionField;
export function normalizeCandidateValue(value: unknown): string;
export function computeProfileCandidateDedupeKey(input: { field: ProfileExtractionField; value: string; docId?: string; page?: number; sourceKind?: string }): string;
export function upsertProfileCandidates(caseId: string, items: ReadonlyArray<ProfileCandidateInput>): StoredProfileCandidate[];
export function listProfileCandidates(caseId: string, status?: string | null): StoredProfileCandidate[];
export function getProfileCandidate(caseId: string, candidateId: string): StoredProfileCandidate | null;
export function toProfileCandidateView(candidate: StoredProfileCandidate): ProfileCandidate & { docId: string; dedupeKey: string; sourceKind: string; locatorType: string; createdAt: string; decidedAt?: string; decidedBy?: string; storedStatus: StoredCandidateStatus };
export function readProfileFieldManualEdits(caseId: string): ProfileFieldManualEdits;
export function recordManualProfileEdits(caseId: string, patch: Partial<CaseProfile>, options?: { decidedBy?: string }): ProfileFieldManualEdits;
export function recordManualProfileEditsIfChanged(caseId: string, before: CaseProfile, after: CaseProfile, options?: { decidedBy?: string }): void;
export function acceptProfileCandidate(caseId: string, candidateId: string, options?: { overwriteManual?: boolean; decidedBy?: string }): AcceptProfileCandidateResult;
export function rejectProfileCandidate(caseId: string, candidateId: string, options?: { decidedBy?: string }): StoredProfileCandidate | null;
export function reopenProfileCandidate(caseId: string, candidateId: string): StoredProfileCandidate | null;
export function listRejectedCandidateValues(caseId: string): Array<{ field: string; value: string }>;
```

`AcceptProfileCandidateResult` 为判别联合：成功 `{ ok: true; candidate; profile: CaseProfile | null; manualOverride: boolean }`；失败 `{ ok: false; reason: 'not_found' | 'manual_conflict'; message; field?; candidate? }`。

### 5.2 行为不变量

1. **dedupe**：`dedupe_key = sha1(field|NFKC(去空白/小写)value|docId|page|sourceKind)`；`docId` 缺省时按 `source` 回查本案 `documents`（`rel_path`/`file_name`/`original_file_name`），查不到记空串；`page` 取整且 ≥0；
2. **upsert**：`INSERT ... ON CONFLICT(case_id, dedupe_key) DO UPDATE` 只刷新 `value/quote/confidence` 与空白的出处字段（`doc_id/page_number/locator_type/source_kind/source`）、`note = COALESCE(excluded.note, 旧值)`；**不碰** `status/decided_at/decided_by`；新候选一律 `pending`；
3. **清洗**：value ≤240（当事人 ≤80），source ≤400，quote ≤400，note ≤300，confidence 夹在 0..1；非法 field/空值跳过；
4. **accept**：先查候选与案件；`accepted` 重复采纳幂等成功（不重复记账、不触发 409）；`fieldManualEdits[field]` 存在且 `overwriteManual !== true` → 返回 `manual_conflict`（写前返回，零副作用）；否则在**同一事务**（`withDocumentTransaction`）内：更新候选为 `accepted` → `buildProfilePatch`（标量整值替换；当事人按归一姓名去重追加）→ `updateCaseProfile`（同步 `_案件元数据.json`/`_案件摘要.md`，避免磁盘元数据盖回旧值）→ `writeProfileFieldManualEdits` 登记 `candidate_accept`、当事人合并 `values`；
5. **reject**：只把候选改 `rejected` 并记 `decided_at/decided_by`，不回滚已写入概况的值；
6. **reopen**：仅 `rejected` 改回 `pending` 并清空 `decided_at/decided_by`，其它状态幂等返回；
7. **手动登记**：`recordManualProfileEdits` 只登记真正变化的六字段（`recordManualProfileEditsIfChanged` 先做 before/after 比较：标量按字符串、当事人按 `name` 序列，值不变不登记）；`decidedBy` 缺省 `'workbench'`；
8. **手填账本写入**：只更新 `cases.profile_json` 的 `fieldManualEdits` 键，不改 `cases.updated_at`；依赖 B1-2 保证后续整份保存不丢失；
9. **参与事务的函数必须同步**（`withDocumentTransaction` 为同步事务，内部不可 `await`）；
10. 所有查询必须按 `case_id` + `id` 双条件，防止跨案操作候选。

### 5.3 待补测试（新建 `apps/server/src/tests/profileCandidates.test.ts`）

- dedupe key 归一（全角/空白/大小写）；重复 upsert 不重置 `accepted/rejected`；
- 列表按字段顺序/置信度/创建时间排序；状态过滤 `confirmed` 别名；
- accept 成功写概况 + 手填记录；重复 accept 幂等；`manual_conflict` 零写入；`overwriteManual: true` 覆盖并返回 `manualOverride: true`；
- 当事人候选追加且同名去重；reject 不回滚概况；reopen 后候选可被重新抽取恢复；
- `recordManualProfileEdits` 只登记变化字段；`saveCaseRow`/`updateCaseProfile` 之后 `fieldManualEdits` 仍在（B1-2 回归）；
- 跨案 candidateId 返回 not_found；空/非法候选跳过；事务异常回滚（候选状态与概况一致）。

## 六、抽取管线接入契约：`caseProfileExtractor.ts`（B 改）

### 6.1 保留的对外接口与行为

- 保留导出：`CaseProfileExtraction`、`ProfileFieldKey`、`CaseProfileClassifier`、`mergeExtractedProfile`、`extractCaseProfileFromMaterials(caseId, classifierOverride?)`；
- 返回类型升级为共享 `ProfileExtractionReport`：原 `profile/updatedFields/sourceDocumentCount/diskReadCount/sources/message` 六字段语义与类型不变，追加 `conflicts/candidates/rejected/warnings/truncated`；无材料早退也要返回完整新字段空值；
- 保留 `activeExtractions` 同案并发复用同一 Promise；保留 `resolveChatModel/createModelClient/getModelRequestDefaults` 与现有隐私开关；
- 保留 C1：`parseDocumentForUse('preview', ...)` 读取磁盘兜底；不写 `document_pages`；图片/旧版 Office 只记 warning/跳过，不 OCR；
- `classifierOverride` 仍可注入（新管线按材料逐份调用，最多 4 份；既有测试仅 1 份材料，仍应通过）。

### 6.2 六段管线

| 段 | 输入 → 输出 | 使用现有资产 | 记录 |
| :--- | :--- | :--- | :--- |
| ① 材料加载 + 判型 | 本案已解析文档（优先 `parseStatus='ready'`）+ 磁盘兜底（文本层）→ 材料列表（≤8 份，模型用 ≤4 份） | `listDocuments/getDocumentPages`、`parseDocumentForUse('preview')`、`classifyDocumentKind` | 每条失败/跳过进 `warnings`；不触发 OCR/视觉 |
| ② 关键页 | 材料页 → 每份 ≤3 页 | `selectKeyPages` | 截断/空页进 `warnings` |
| ③ 字段切窗 | 关键页 → 每字段 ≤3 窗、每窗 ≤300 字、全部材料合计 ≤6000 字 | `planFieldWindows` | 丢弃窗口计入 `warnings`、`truncated=true` |
| ④ 窄上下文抽取 | 每份材料一个窗口上下文 → 模型抽取 JSON（`caseNumber/court/causeOfAction/ourParties/opponentParties/thirdParties/partyRoles/confidence/evidence`） | 现有模型客户端；每次调用一次模型 | 模型失败进 `warnings`，不阻断其它材料 |
| ⑤ 逐字引用校验 | 每份材料的 `evidence` → verified/rejected | `verifyQuotes`：先本材料窗，再本材料+全部窗兜底；跨材料引文不给他材料背书；未命中进 `rejected` 并标记该字段 `unverifiedFields` | rejected 中文案可读；引文仅取 verified 的 `quote/page` |
| ⑥ 冲突/聚类 | 全部材料 → 案号聚类与字段冲突 | `clusterByCaseNumber`（引用区案号不投票、一材料一票、主案号投票）、`detectConflicts`（冲突不选边） | 多案/聚类告警进 `warnings`；`truncated` 汇总 |

### 6.3 候选生成与直接写入判定（与快照同口径）

- **seed 来源**：模型字段（案号受 `businessCategory` 门禁：`retainer/non_litigation` 不抽案号）、`partyRoles` 按 `ourPosition` 归类（无法识别角色进 `rejected`；缺我方立场时当事人只做候选不直写）、代称黑名单入 `rejected`、案号聚类候选（主案号 confidence 0.8，其它 0.5，citationOnly 跳过）；
- **驳回沉淀**：读 `listRejectedCandidateValues`，按 `(field, 该字段归一值)` 过滤 seed，换页码/文档/OCR 变体也不再冒出；
- **冲突**：`detectConflicts(candidates)` 产出 `conflicts`（并列全部候选，`resolution` 不自动选边）；
- **已定即锁**：字段有 `fieldManualEdits[field]` 或概况已有值 → 不再直写；与现值一致/仅 OCR 变体的差异静默；标量差异压成 1 条候选并写明原因，当事人差异作为新增候选逐条保留；
- **直接写入条件**（全部满足）：未被锁定；无冲突/多值歧义；最高置信度 ≥ `MIN_CONFIDENCE=0.55`；没有该字段的逐字校验未通过；有 quote 时 `quoteVerified=true`；案号通过 `parseCaseNumber` + `validateCaseNumberWithCourt` 校验且非多案未定；我方位未知时不直写当事人字段；
- 不满足的字段不直写，全部进候选并附 `reason`（待人工确认原因）；直写通过 `updateCaseProfile(caseId, patch)` 写概况并记入 `updatedFields`；
- **落库**：仅「未直写」的候选进 `upsertProfileCandidates`（deferred）；响应 `candidates` 为落库候选视图（id 为数据库 id），未落库时退回内存候选；`conflicts` 内候选 id 按 `(field, 归一值)` 映射到落库 id；`sources` 仅包含已直写字段的 verified 引文（≤12 条）；
- `message`：直写 N 项 + 待确认 M 项 / 仅待确认 M 项 / 无可补写字段 三种文案，保持既有风格。

### 6.4 兼容与测试

- 既有 `caseProfileExtractor.test.ts`（2 项）：本地补读并只填空缺、低置信度不写，必须继续通过；
- 从快照移植/适配（合成夹具为准，见 NOW-6）：`extractionPipelineV145`（约 18 项：选页/切窗/引文/冲突/不直写/非诉不抽案号/手填保护/角色/多案）、`extractionSedimentV146`（约 4 项：驳回抑制与恢复）；不照搬快照的连越 OCR 假设；
- 新增 C1 守卫回归：对抽取全链路替换 OCR/视觉客户端计数，断言 0 次外呼；磁盘兜底仅文本层；
- 注意：`classifierOverride` 路径的旧调用（如既有测试）在新管线中按材料调用；旧签名不变。

## 七、路由契约：`apps/server/src/routes/caseAnalysis.ts`（B 改）

> 路径与 `apps/web/src/api/caseAnalysis.ts` 现有方法逐字一致；错误体使用 `error` 字段（`req()` 会映射为 `ApiError.message`），409 额外带 `code/field/candidate`。

### 7.1 `POST /api/cases/:caseId/extract-profile`（扩展既有）

- 请求：路径不变，body 可空；案件不存在 → 404 `{ error: '案件不存在' }`；
- 执行 `extractCaseProfileFromMaterials(caseId)`；对返回的 `candidates` 做一次幂等 `upsertProfileCandidates`（防御旧抽取器只返回内存候选；已 `accepted/rejected` 不会被重置）；冲突候选 id 按 `(field, normalizeCandidateValue(value))` 重映射为落库 id；
- 响应：原六字段 + `conflicts/candidates/rejected/warnings/truncated`（缺失时补空数组/false，结构稳定）；`candidates` 优先返回 `toProfileCandidateView`（有落库 id），否则原样返回内存候选；
- 不改请求/响应旧字段语义；候选落库失败应作为 500 暴露，不返回半截未落库 id（除无候选情况）。

### 7.2 `GET /api/cases/:caseId/profile-candidates?status=`

- 案件不存在 → 404；`status` 支持 `pending|accepted|confirmed|rejected`（未知值按不过滤或 400 均可，建议按不过滤并保持与快照一致）；
- 200：`{ caseId, candidates: toProfileCandidateView[] }`（按字段顺序 → 置信度降序 → createdAt 升序）。

### 7.3 `POST /api/cases/:caseId/profile-candidates/:id/accept`

- body：`{ overwriteManual?: boolean; decidedBy?: string }`；只有 `overwriteManual === true` 才算显式确认；
- 案件不存在 → 404 `{ error: '案件不存在' }`；候选不存在/不属本案 → 404 `{ error: '候选不存在或不属于该案件' }`；
- 手填冲突 → **409**：`{ code: 'PROFILE_FIELD_MANUALLY_EDITED', error: message, field, candidate: view }`，且**零写入**（前端 `classifyCandidateActionError` 依据 `status===409 && code===PROFILE_FIELD_MANUALLY_EDITED`、`field` 展示二次确认）；
- 200：`{ ok: true, candidate: view, profile: CaseProfile | null, manualOverride: boolean }`；成功后调用 `syncLedgerFiles()`。

### 7.4 `POST /api/cases/:caseId/profile-candidates/:id/reject` 与 `/reopen`

- reject：body `{ decidedBy?: string }`，404 同上；200 `{ ok: true, candidate: view }`；不改概况；
- reopen：body 可空，404 同上；200 `{ ok: true, candidate: view }`（仅 rejected → pending）。

### 7.5 安全/守卫

- 写路由沿用现有本机 API 守卫（`/api/*` 非 GET 需 `x-litigation-workbench: 1` 同源；UI 请求已带 `X-Litigation-Direct-User: 1`），不在各路由重复实现；
- 全链路零 OCR/视觉调用；不新增文件写入/删除；不改变案件目录与台账文件（仅 `syncLedgerFiles` 既有同步）。

## 八、前端工作区接线契约：`CaseInfoPanel.tsx`（B 改）

### 8.1 只改这些文件

- 改：`apps/web/src/components/CaseInfoPanel.tsx`（在「基本资料」卡片内、抽取消息区域附近挂载候选确认区）；
- 复用（不改或仅按测试需要最小改）：`apps/web/src/profileCandidateReview.ts`、`apps/web/src/components/ProfileCandidateReview.tsx`、`apps/web/src/api/caseAnalysis.ts`；
- 不改：`App.tsx`（已挂载 `CaseInfoPanel`）、`apps/web/src/api.ts`（已聚合）。

### 8.2 状态与数据流

1. **新状态**：`candidates`（或 `groups`）、`conflicts`、`candidateBusyId`、`candidateError`、`overwritePrompt`（`{ candidateId, fieldLabel?, backendMessage? }`）；
2. **案件切换/挂载**：`activeCaseId` 变化时清空候选状态并拉取 `api.listProfileCandidates(caseId, { status: 'pending' })`，与 `onProfileUpdated`、自动保存互不干扰；用 `mountedRef`/`activeCaseId.current` 丢弃过期响应；
3. **抽取成功**：现有 `runExtraction` 在 `onProfileUpdated(result.profile)` 之后，用 `groupCandidatesForReview(result.candidates ?? [], result.conflicts ?? [])` 刷新确认区，保存 conflicts 供冲突并排展示；无候选/冲突时确认区不渲染（组件既有行为）；
4. **采纳**：调用 `acceptCandidateAndRefresh(deps, caseId, candidateId)`，`deps.accept/reject/listPending` 绑定 `api.acceptProfileCandidate/rejectProfileCandidate/listProfileCandidates`；成功 → 若 `profile` 非空调用 `onProfileUpdated(profile)`，用返回的 pending 列表重新分组；`manual_conflict` → 设置 `overwritePrompt`（显示后端 message 与固定文案「该字段你手动改过，确认覆盖？」）；`failed` → `candidateError = message`；
5. **确认覆盖**：以 `{ overwriteManual: true }` 重新调用 `acceptCandidateAndRefresh`；取消则清空 prompt；
6. **忽略/恢复**：忽略走 `rejectCandidateAndRefresh`；`RejectedCandidatesToggle` 的 `onRestored` 触发重新拉取 pending；
7. **错误展示**：`candidateError` 传入 `ProfileCandidateReview` 的 `errorMessage`（`role=alert` 显示，不吞错）；加载/操作中禁用对应按钮（`busyId`）；
8. 所有请求不得触发 OCR/视觉；不直接在组件里拼 API URL（只经 `api.*`）。

### 8.3 交互验收点

- 打开已有 pending 候选的案件，进入基本资料即可看到确认区（无需先点抽取）；
- 抽取后出现分组候选，冲突条目双列并排、不预选；采纳后条目消失、概况字段更新且自动保存不会覆盖新值；
- 手填字段后采纳冲突候选 → 条目内展开二次确认，确认后覆盖、取消后无变化；
- 驳回后条目消失、可在「已忽略候选」中恢复；恢复后重新出现；
- 操作失败显示后端原文；案件切换后旧响应不回写新案件；无候选时确认区不占版面。

### 8.4 前端测试（新建/补充）

- 既有 `profileCandidateConfirm.test.ts` 7 项保持通过；
- 新增 `CaseInfoPanel` 接线测试（SSR/纯逻辑可测部分）：抽取后渲染候选、采纳成功刷新概况与列表、409 二次确认、取消/确认覆盖、忽略、恢复、错误透传、案件切换丢弃过期响应；尽量把可测编排抽到 `profileCandidateReview.ts` 或独立纯函数，避免重型 DOM 依赖。

## 九、文件 / 归属 / 变更清单

| 文件 | 归属 | 变更 | 需谁确认 |
| :--- | :--- | :--- | :--- |
| `apps/server/src/profileCandidates.ts` | 模块 6 / B | 新增服务（第五节） | B |
| `apps/server/src/caseProfileExtractor.ts` | 模块 6 / B | 六段管线接入、候选落库、保留旧导出/C1（第六节） | B |
| `apps/server/src/routes/caseAnalysis.ts` | 模块 6 / B | 扩展抽取 + 4 个候选路由（第七节） | B |
| `apps/web/src/components/CaseInfoPanel.tsx` | 模块 6 / B | 工作区接线（第八节） | A 确认写域 |
| `apps/server/src/tests/profileCandidates.test.ts`、`extractionPipelineV145.test.ts`、`extractionSedimentV146.test.ts`、抽取 C1 守卫测试 | B | 新增/适配测试 | B |
| `apps/web/src/...` 接线测试 | B | 新增 | B |
| `docs/handover/b-side-v0.135/case_profile_candidates.draft.sql`（及 B1 确认后的正式编号 SQL） | B 起草 / A 基座 | 表结构 | A |
| `apps/server/src/db.ts` | Layer 0 / A | B1 建表 + `serializeProfileJson` 保留 `fieldManualEdits`（B1-1、B1-2） | A |
| `apps/server/src/routes/casesAndDashboard.ts` | 模块 2 / A | `PATCH profile` 后调用 `recordManualProfileEditsIfChanged`（B1-3） | A |
| `apps/server/src/index.ts`、`apps/web/src/api.ts`、`packages/shared/src/index.ts` | Layer 0 / A | 无改动（已注册/已导出） | A 复核即可 |
| `apps/server/src/routes/caseAnalysis.ts` 路由注册 | A | 已注册，无改动 | — |

## 十、测试与门禁验收清单

实现顺序与验收（B1 合入后开分支 `feat/mod6-profile-candidates-b1`，基于最新 `main`）：

1. 服务层单测（第五节）+ `db.ts` 保留字段回归；
2. 抽取管线：既有 2 项 + 适配快照测试约 22 项 + C1 零外呼守卫；
3. 路由测试（Fastify inject 或既有测试范式）：404/409/200 形状、状态过滤、id 重映射、`syncLedgerFiles` 调用（可 stub/观察）；
4. Web：115 项既有 + 接线新测试；
5. 全量命令：`pnpm build`；`pnpm --filter @litigation/server test`；`pnpm --filter @litigation/web test`；Python 生成器 140 tests；
6. 门禁口径：Windows 运行、macOS 兼容；与基线对比不新增失败；未真实库/真实案卷；不删除/覆盖用户数据；
7. 手工冒烟（用临时库/合成案卷，不动真实库）：新建合成案 → 抽取 → 采纳/驳回/恢复/409 覆盖 → 重启/再次保存资料确认手填账本仍在；
8. 合并回 `main` 时由集成负责人按既有流程收口版本号/交接文档/tag（功能分支不提前改版本号或 CHANGELOG）。

## 十一、请 A 回复（B1 确认单）

```text
B1 迁移基座：
- 迁移目录/命名/执行时机：____________________
- 备份（VACUUM INTO）/dry-run/失败回滚口径：____________________
- case_profile_candidates 编号：______（B 草案见本目录 draft.sql）
- 测试库自动建表方式：____________________

共享/A 侧 seam：
- B1-2 db.ts 保留 fieldManualEdits：☐ A 落地  ☐ 授权 B 修改（A review）  ☐ 其他：______
- B1-3 PATCH profile 手填登记：☐ A 加调用  ☐ 授权 B 改 routes/casesAndDashboard.ts（A review）  ☐ 其他：______
- B1-7 允许 B 调用 syncLedgerFiles / withDocumentTransaction / updateCaseProfile：☐ 是  ☐ 其他：______
- B1-6 CaseInfoPanel.tsx 归 B 模块 6 接线：☐ 是  ☐ 其他：______
- B1-4/5/8 其他意见：____________________

确认人 / 日期：____________________
```

## 十二、备注

- 本文档只做设计/契约与评审，不含生产代码改动；版本号、CHANGELOG、tag 均未动。
- 快照中出现的 `routes/cases.ts` 单文件路由在本仓库已拆分为 9 模块路由：候选路由落 `routes/caseAnalysis.ts`（B 模块 6），手填登记落 A 的 `routes/casesAndDashboard.ts`（模块 2），这是与快照最大的结构差异。
- 不迁移连越 OCR、不引入 `@oai/artifact-tool`、不改坚果云协议；本文不涉及任何真实案卷数据。
