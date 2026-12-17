# NOW-2 模块 6 事实底座 M6.0 契约草案（v0.131）

- **日期**：2026-12-17
- **性质**：M6.0 契约评审稿（不写库、不建分支、不占版本号；等 A 的 B1 迁移基座与类型/路由 seam 确认后进契约 PR）。
- **来源依据**：v0.172 快照 `docs/handover/PLAN_MEMBER_B_CONSTRUCTION_v0.171.md` 4.3、`PLAN_GITHUB_COLLAB_AND_B0_REVIEW_v0.172.md` 2.4；当前仓库 `docs/architecture/modules.md` 三之 2。
- **附件**：[`case_facts_0003.draft.sql`](case_facts_0003.draft.sql)、[`facts_types.draft.ts`](facts_types.draft.ts)。
- **PR 归属**：B 模块 6 写域（`caseAnalysis`/`facts`）；`db.ts` 不直接改，新表走 A 的 B1；共享类型/路由/前端 API 需 A 先建 seam。

## 一、目标与边界

目标：为模块 6 建立单案结构化事实底座（`CaseFactSheet` 的持久化与 API 基础），满足红线：
1. 任何 `confirmed` 事实都能核对到 `docId + page + quote`，且确认/导出前服务端再次逐字校验；
2. 模型/规则只能产出 `candidate`，无出处或校验失败不得入库为事实，更不得进入 `confirmed`；
3. 原文变更/换页后标 `stale` 并明示，不冒充通过；
4. 冲突并排展示、不预选；重复抽取/提交幂等；
5. 预览/查看/抽取零 OCR、零视觉模型调用（只读 `document_pages`，无文本页标 `needs_ocr` 提示走既有 PRO 4000 入口）；
6. 不改既有 `cases`/`documents`/`document_pages` 表与正文；只加新表。

首版事实类型：`timeline` / `party` / `legal_relation`（`claim` / `amount` / `other` 先保留枚举，后续开放）；首版范围决定仍待 owner 确认（D5，默认按此）。

## 二、数据模型（SQL 草案见附件）

| 表 | 用途 | 关键字段/约束 |
| :--- | :--- | :--- |
| `case_facts` | 事实/候选取证主表 | `case_id` FK CASCADE；`fact_type`、`status` CHECK；`source_doc_id/source_page/source_quote/source_doc_sha256`；`quote_verified_at`；`operation_id` 按案唯一（部分唯一索引）；索引 `(case_id,fact_type,status)`、`(case_id,event_date)`、`(source_doc_id)` |
| `case_fact_extraction_runs` | 抽取运行记录/幂等 | `status`（queued/running/succeeded/failed/cancelled）；`model`、`prompt_version`、`candidate_count`、`error`；同 `(case_id,doc_id,doc_sha256,prompt_version)` 只允许一条 queued/running/succeeded（失败/取消可重跑并留历史） |
| `case_fact_audit` | 审计 | `action`（create/confirm/reject/edit/restore/mark_stale/delete）、`actor`、`before_json`/`after_json`；不随事实删除外键级联 |

设计取舍：
- **一事实一出处**（`source_*` 列）：首版简化实现；多出处/互相印证如需要，二期再加 `case_fact_sources` 关联表。
- `source_doc_id` **不设外键**：文档删除后事实经 verify 标 `stale`，不静默丢失/不阻塞文档删除。
- 冲突分组**不落表**：GET 时确定性计算返回 `factIds`，避免「系统已选定」的假象。
- 不做物理删除；`DELETE` 仅预留审批/审计口径，功能上优先用 `rejected` 状态。

## 三、共享类型（`packages/shared/src/types/facts.ts`，草案见附件）

`CaseFactType`、`CaseFactStatus`、`CaseFactExtractionRunStatus`、`CaseFact`、`CaseFactSource`、`CaseFactExtractionRun`、`CaseFactAuditEntry`、`CaseFactConflictGroup`、`CaseFactListResult`、`CaseFactValidationResult`、`CreateCaseFactRequest`、`UpdateCaseFactRequest`、`ExtractFactsRequest`、`ExtractFactsResult`、`FactsVerifyResult`、`FactsExportResult`。

接入约定：按 A 的 `types` 域拆分方案放进 `types/facts.ts` 并在 `types.ts`（或 `index.ts`）重导出；只在事实分区追加，不改旧类型。

## 四、API 契约（`apps/server/src/routes/facts.ts`）

通用约定：非 GET 必须带 `x-litigation-workbench: 1`（沿用全局 local API guard）；错误体 `{ error, code?, details? }`；`actor` 优先取现有本机用户/会话身份（取不到时允许请求显式传入，待 A 确认身份来源）。

| 方法/路径 | 请求 | 响应 | 说明 |
| :--- | :--- | :--- | :--- |
| `GET /api/cases/:caseId/facts` | query：`factType`、`status` | `CaseFactListResult` | 列表 + 按类型/状态计数 + 冲突分组；`confirmed` 默认只返回校验通过的 |
| `POST /api/cases/:caseId/facts` | `CreateCaseFactRequest` | 201 `{ fact: CaseFact }` | 手工新增候选；创建前必须逐字校验出处；重复 `operationId` 返回已有事实 |
| `PATCH /api/facts/:factId` | `UpdateCaseFactRequest`（含 `expectedUpdatedAt`） | `{ fact: CaseFact }` | 乐观锁冲突 409 `FACT_CONFLICT`；改出处/正文需重新校验；已确认事实被编辑后回 `candidate` 并写审计 |
| `POST /api/facts/:factId/confirm` | 可选 `{ operationId? }` | `{ fact: CaseFact }` | 再次逐字校验 + 文档 sha 校验；失败 409 `FACT_SOURCE_STALE` 并标 `stale`（写 `mark_stale` 审计） |
| `POST /api/facts/:factId/reject` | 无 | `{ fact: CaseFact }` | 仅 candidate/confirmed/stale 可驳回；幂等 |
| `POST /api/facts/:factId/restore` | 无 | `{ fact: CaseFact }` | `rejected → candidate`；幂等 |
| `POST /api/cases/:caseId/facts/extract` | `ExtractFactsRequest` | 202 `ExtractFactsResult` | 按文档/全案增量抽取；已有活跃/成功运行复用不发新调用；同步/异步边界见下 |
| `GET /api/cases/:caseId/facts/extract/:runId` | 无 | `{ run: CaseFactExtractionRun }` | 轮询运行状态；必要时补 SSE（沿用现有任务模式） |
| `POST /api/cases/:caseId/facts/verify` | 可选 `{ factIds?: string[] }` | `FactsVerifyResult` | 批量复核引文与原文 sha；失败标 `stale` 并写审计 |
| `GET /api/cases/:caseId/facts/export` | query：`format=docx|md|json` | `FactsExportResult` | 默认只导出 `confirmed`；docx/md 写入 `05_办案工作底稿/02_案情时间线与事实表/` 唯一命名并用 `register` 策略登记；json 返回内容 |

不提供物理 `DELETE`（如需，必须走 `agentApprovals` 审批通道 + 审计，v1 不做）。

接口字段补充：
- `CaseFact.source` 对外拍平为 `{ docId, page, quote, docSha256?, quoteVerifiedAt? }`；数据库仍用 `source_*` 列。
- `GET` 的 `conflictGroups`：按语义槽位确定性分组（见第六节）。
- 导出响应中的 `document` 复用现有 `CaseDocument` 精简字段（id/relPath/fileName），不新建文档表。

## 五、状态机与权限

```text
create(校验通过) ──────────────► candidate
candidate --confirm(复核通过)──► confirmed
candidate --reject─────────────► rejected
rejected  --restore────────────► candidate
candidate/confirmed --原文变化/校验失败--► stale
stale --verify 通过────────────► candidate（需人工重新确认，不自动回 confirmed）
confirmed --PATCH 编辑─────────► candidate（写审计；确认人/时间清空）
```

- 状态转换全部在服务端事务内完成，并写 `case_fact_audit`；重复同一转换视为幂等（无实际变化不重复写审计）。
- 仅 `confirmed` 且引文/原文校验通过的事实可被模块 7 与导出接口消费（`listConfirmedFacts`）。
- 不接受客户端直接指定 `status=confirmed`；确认必须走 `confirm` 端点并触发服务端复核。

## 六、逐字引用校验、冲突分组、审计与幂等

### 6.1 逐字校验
1. 用 `source_doc_id` + `source_page` 读 `document_pages` 当前文本（物理页码；`locator_type` 沿用现有列）；无页/空文本 → 失败原因 `needs_ocr` 或 `page_not_found`。
2. 复用 `apps/server/src/extraction/quoteVerify.ts` 的归一化逻辑（NFKC/空白折叠/O-0 等易混字按既有规则）判定 `source_quote` 归一后是否为页文本归一后的连续子串；命中才写 `quote_verified_at`。
3. 文档变化检测：读取文档登记/文件当前 sha256 与 `source_doc_sha256` 比对（或重新计算文件 hash，视性能选择；首版确认/导出时按需计算）；不一致直接失败/标 stale。
4. 无出处、校验失败或非连续拼接的引文不写入 `case_facts`（抽取结果进报告 `rejected`/`warnings` 并记原因）；确认与导出前再次执行同一校验。

### 6.2 冲突分组（不落表、不预选）
- 分组键（首版确定性规则，后续可调）：
  - `timeline`：`event_date`（或 `normalized_time`）+ `subject_ref`；同键下 `statement` 不同值即冲突；
  - `party`：`subject_ref` 归一 + 当事人角色（由 `factType='party'` 的 `title`/`subject_ref` 约定，待 D5 确认字段口径）；
  - `legal_relation`：`(subject_ref, object_ref)` 无序对 + `title` 关系类型；
  - `claim`/`amount`：`title` + `subject_ref`。
- 同组返回全部 `factIds` 与说明，前端并排展示、无预选；`confirmed` 与 `candidate` 都可参与展示，但系统不自动选边。

### 6.3 审计
- 动作：`create`/`confirm`/`reject`/`edit`/`restore`/`mark_stale`/`delete`；记录 `actor`、`before_json`/`after_json`、`created_at`。
- `before/after` 仅存事实快照，不存密钥/整卷文本；`actor` 不写本机绝对路径。

### 6.4 幂等与并发
- `POST /api/cases/:caseId/facts`：`operation_id` 在案内唯一，重复请求返回已有事实（200/201 均可，响应体一致）；
- 抽取：同 `(case_id, doc_id, doc_sha256, prompt_version)` 活跃/成功运行复用；失败/取消可重跑；`operation_id` 防重复点击；内存级按案串行（沿用 `activeExtractions` 模式），避免并发重复模型调用；
- `PATCH`：`expectedUpdatedAt` 不一致 409；`confirm/reject/restore` 对相同目标状态幂等；
- 运行记录与候选的写入放在同一事务（或运行成功后再落候选并回写 `candidate_count`），失败不留半截候选。

## 七、抽取管线（M6.2 概要，复用 NOW-1 纯逻辑）

1. **取材料**：只读已解析文档（`documents`/`document_pages`），优先起诉状/答辩状/合同/判决/笔录/关键证据；无文本页标 `needs_ocr` 提示，不自动 OCR。
2. **选页/切窗**：复用 `extraction/keyPages.ts`、`fieldWindows.ts` 的纯逻辑；按事实类型（时间轴/主体/关系）组织字段窗，不整卷灌模型。
3. **规则先行 + 模型补齐**：日期、金额、案号、主体称谓用确定性规则（shared `caseNumber`/`docKind`）；模型只补事件、关系与待核陈述；模型受现有 `allowCloudModels`/隐私开关约束，不新增 provider。
4. **逐字校验**：模型输出引文统一过 6.1；未命中进 `rejected`/告警，不入库。
5. **冲突/降级**：按 6.2 返回冲突；模型不可用/关闭时规则路径仍可产出候选；单文档失败不影响其他文档，错误入 `error`。
6. **幂等/增量**：按 sha + prompt_version 判断是否已抽；新文档/文档变更才重跑；重复抽取不重复产生事实（按来源与内容去重，或 `operation_id`）。

## 八、对 A / B1 的依赖与需确认项

| 项 | A 需提供/确认 | 说明 |
| :--- | :--- | :--- |
| 迁移编号与位置 | 确认 `0003_case_facts.sql`（或 A 分配的编号）与 `apps/server/migrations/` 目录/命名 | 编号冲突由 A 拍板；模板留痕 0002、模块 4 0004、模块 7 0005 同理 |
| 迁移执行器语义 | 编号自发现、事务、失败不前进、重复执行幂等、`--dry-run`、副本演练 | 模块 6 新表只走基座，B 不直接改 `db.ts` 写真实库 |
| 路由 seam | `routes/facts.ts` 预建空壳并由 `index.ts` 注册 | B 独占该文件；不需要 B 改 `index.ts` |
| 类型 seam | `packages/shared/src/types/facts.ts` + 重导出 | A 确认命名风格与分区；B 只改自己分区 |
| 前端 API seam | `apps/web/src/api/facts.ts` + `api.ts` 聚合 | 避免与 A 的 `api.ts` 冲突 |
| 身份口径 | `actor`/`confirmed_by` 从哪里取（本机会话/请求体） | 影响确认与审计字段 |
| 导出目录 | `05_办案工作底稿/02_案情时间线与事实表/` 是否仍为约定目录 | 沿用施工方案；如 A 侧目录规则有变先对齐 |
| D5 业务确认 | 首版三类事实（timeline/party/legal_relation）与 1 个可作验收的真实案卷（仅本机，不入库） | 真实样例回归放 M6.4 |

不依赖 A 的部分：纯函数引文校验、冲突分组算法、类型草案评审、合成夹具（NOW-6）与测试计划。

## 九、测试计划（M6.0/M6.1 验收）

1. **迁移**：空库执行两次幂等；只新增表/索引，不改旧表；`PRAGMA foreign_keys` 下删除案件级联清理事实与审计；运行记录/事实的 `operation_id` 唯一约束生效。
2. **CRUD/状态机**：手工新增 → candidate；confirm 前复核；reject/restore；PATCH 乐观锁 409；编辑 confirmed 回 candidate；重复转换幂等；审计条数与内容正确。
3. **引文校验**：命中/未命中/归一化（空格、全半角、O/0）/页码缺失/空页 `needs_ocr`/文档 sha 变更 `stale`；无出处无法创建；非连续拼接拒绝。
4. **冲突**：同槽位不同取值并排、无预选；同值不产冲突；换日期/主体不进同组。
5. **幂等/并发**：重复 `operationId` 返回同一事实；同文档同 sha 抽取复用运行；并发抽取只发一次模型调用；失败运行可重试且不产生重复候选。
6. **导出/消费**：仅 confirmed 导出；docx/md 唯一命名不覆盖；json 与库一致；`listConfirmedFacts` 只返回 verified confirmed；导出/确认前后原文变化会失败。
7. **零 OCR/视觉守卫**：抽取/确认/导出/预览路径对 OCR/视觉客户端调用计数为 0；无文本页只提示不自动 OCR。
8. **夹具**：只用 NOW-6 合成夹具；测试 `CASE_STORAGE_ROOT` 隔离、临时目录入系统临时目录；真实案卷回归单独本机记录，不入库。

## 十、分阶段 PR 计划（M6.0 → M6.4）

1. **M6.0 契约 PR（先 draft）**：本契约 + `0003_case_facts.sql` + `facts_types.ts` 空壳 + `routes/facts.ts` 骨架（不外呼、不写业务）→ A review 冻结。
2. **M6.1 CRUD/状态机**：服务/路由/校验/审计/幂等 + 单测；接表走基座。
3. **M6.2 抽取管线**：复用 NOW-1 的 `extraction/*` 纯逻辑 + 模型/规则 + 运行记录；不新增 provider。
4. **M6.3 UI/导出**：事实底稿组件/时间轴/主体表/关系/待确认队列、预览联动、docx/md/json 导出。
5. **M6.4 集成**：庭前准备/证据目录衔接、真实样例回归（本机）、门禁与全量验证。

## 十一、开放问题（待 A/owner 回复后更新本稿）

- [ ] A：迁移编号、执行器语义与目录约定（blocking M6.0 落地）。
- [ ] A：路由/类型/API seam 是否按本稿文件路径预建。
- [ ] owner/律师：D5 首版事实类型与验收案卷（不影响类型草案，只影响 M6.2 验收）。
- [ ] 身份字段来源（本机会话/请求显式传入）。
- [ ] 多出处是否必须进首版（默认先单出处）。
