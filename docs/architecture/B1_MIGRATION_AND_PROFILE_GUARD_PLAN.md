# A 侧解除 B 侧阻塞修订方案（A-1 ～ A-4 · B1 迁移基座与手填保护）

- **日期**：2026-12-18
- **基线版本**：`main` @ `7cc6540`（`v0.136`）
- **适用范围**：Layer 0 共享底座（`db.ts`、`dbMigrations.ts`、`profileManualEdits.ts`）与模块 2 路由（`routes/casesAndDashboard.ts`）
- **对应交接单**：[A_SIDE_TODO_v0.135.md](../handover/b-side-v0.135/A_SIDE_TODO_v0.135.md)、[B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md](../handover/b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md)
- **目标**：一次性完成解除 B 侧暂停所需的全部前置工程项（A-1、A-2、A-3）并明确 A-4 / A-7 协作口径，使 B 侧在 `v0.137` 合入后即可恢复模块 6 画像候选开发。

---

## 一、核查背景与方案总览

对照 `v0.136` 实际源码核实后，四项事项的定位与实施方案如下：

| 编号 | 事项 | 性质 | 本轮实施方案 |
| :--- | :--- | :--- | :--- |
| **A-1** | B1 数据库迁移基座 + `case_profile_candidates` 建表 | 底座规范 + 建表 | 新建 `apps/server/migrations/`、执行器 `dbMigrations.ts`、CLI `migrateCli.ts` 与 `0001_case_profile_candidates.sql`，接入 `getDb()` 自动执行，并随 `build` 同步至 `dist/migrations/` |
| **A-2** | `db.ts` 保存 `profile_json` 时保留 `fieldManualEdits` | 代码硬缺口 | 在 `apps/server/src/db.ts` 新增 `serializeProfileJson()`，`saveCaseRow()` 更新时保留已有 `fieldManualEdits` 附加键，不改共享 `CaseProfile` 类型 |
| **A-3** | `PATCH /api/cases/:caseId/profile` 登记六字段手填变更 | 代码硬缺口 | 新增 `apps/server/src/profileManualEdits.ts` 并在 `routes/casesAndDashboard.ts` 的 `PATCH /api/cases/:caseId/profile` 成功后 `try/catch` 登记真正变化的六字段 |
| **A-4** | 共享 seam 写域书面确认 | 协作契约 | 放行 `syncLedgerFiles` 等只调用不改实现；`CaseInfoPanel.tsx` 定性为多模块共用面板，授权 B 做最小接线（不改模块 2 主逻辑） |

> **不在本轮阻塞范围内**：A-5（Windows 45 项既有测试兼容）、A-6（C1 剩余 5 个解析调用点切换）与产品拍板项（D-D3 / D-D4 / D-D6 / P0-5 / 决策 X / 决策 Y）保持单独排期，不拖慢 B 侧恢复。

---

## 二、A-1：B1 数据库迁移基座与 `0001_case_profile_candidates.sql`

### 2.1 目录、命名与构建分发
- 迁移目录：`apps/server/migrations/`
- 文件命名：`NNNN_<snake_case>.sql`（4 位数字递增编号，仅小写字母/数字/下划线，正则 `^(\d{4})_([a-z0-9_]+)\.sql$`）。
- 增量红线：
  - 每个迁移文件只允许增量操作（`CREATE TABLE IF NOT EXISTS`、`CREATE INDEX IF NOT EXISTS`、可空或带默认值的 `ALTER TABLE ADD COLUMN`），严禁修改、重命名或删除既有业务表列；
  - 已进入 `main` 的迁移文件不可篡改内容（执行器校验 SHA-256 摘要），亦不可复用编号。
- 构建与绿色包兼容：
  - `apps/server/package.json` 的 `build` 在 `tsc` 后将 `migrations/` 拷贝至 `dist/migrations/`；
  - 运行时 `resolveMigrationsDir()` 依次探测：`customDir` → `../migrations`（源码 `tsx` 或标准仓库 `dist`）→ `./migrations`（绿色包仅携带 `apps/server/dist` 时的兜底目录）。

### 2.2 迁移记录表与执行口径（`apps/server/src/dbMigrations.ts`）
- 记录表 `schema_migrations`：
  ```sql
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
  ```
- 核心行为不变量：
  1. **幂等**：已记录且 checksum 一致的迁移自动跳过；重复运行 `runDbMigrations()` / `getDb()` 零副作用。
  2. **防篡改 / 防撞号**：同一目录若存在重复 `version` 编号，或已执行版本的 SQL checksum 发生变化，立即抛错中止。
  3. **dry-run 零写入**：`dryRun: true` 时仅只读检查 `sqlite_master` 与 `schema_migrations`，不建表、不备份、不改库，返回 `pending` 与 `alreadyApplied` 清单。
  4. **迁移前 `VACUUM INTO` 备份**：
     - 当存在待执行迁移（`pending.length > 0`），且目标库为已有数据的本地文件（非 `:memory:`、非新建空库，或调用方显式指定 `backupBeforeMigrate: true`）时：
     - 先执行 `PRAGMA wal_checkpoint(TRUNCATE);` 刷平 WAL；
     - 在 `<dbDir>/_同步记录/db-backups/`（可由 `backupDir` 覆盖）生成唯一备份路径 `pre-migration-<timestamp>-<uuid>.db`，校验目标文件不存在后执行 `VACUUM INTO ?`，绝不覆盖已有备份；
     - 新建空库（含临时 `CASE_STORAGE_ROOT` 自动化测试库）默认不产生多余空库备份文件，同时完整跑通同一套 SQL 迁移。
  5. **事务与失败回滚**：每条迁移在 `BEGIN IMMEDIATE ... COMMIT` 中原子执行 SQL 与写入 `schema_migrations`；任一步骤报错即 `ROLLBACK` 并向上抛出，绝不留下半迁移状态。
  6. **坚果云红线**：迁移只作用于本机 SQLite 主库（`.litigation-harness.db`），不向任何坚果云同步目录写库或备份。

### 2.3 CLI 与 `getDb()` 自动接线
- `apps/server/src/db.ts:getDb()`：在打开数据库前检测是否已有存量库文件，完成存量内联表初始化后自动调用 `runDbMigrations(db, ...)`；测试环境通过临时 `CASE_STORAGE_ROOT` 调用 `getDb()` 自动建表。
- 新增 `apps/server/src/migrateCli.ts` 与根脚本：
  - `pnpm db:migrate`：对当前 `CASE_STORAGE_ROOT` 主库执行迁移（自动备份）；
  - `pnpm db:migrate:dry-run`：仅检查待执行迁移，零落盘；
  - 支持参数：`--dry-run`、`--db <path>`、`--migrations-dir <dir>`、`--backup-dir <dir>`、`--no-backup`。

### 2.4 本次迁移文件与后续编号预约
- 本次落地：`apps/server/migrations/0001_case_profile_candidates.sql`
  - 表结构完全对齐 `docs/handover/b-side-v0.135/case_profile_candidates.draft.sql`：17 列、`UNIQUE (case_id, dedupe_key)`、`case_id REFERENCES cases(id) ON DELETE CASCADE`、`doc_id` 不设外键、不加 `CHECK` 约束、索引 `idx_profile_candidates_case_status ON case_profile_candidates(case_id, status)`。
- 后续 B 侧新表编号预约与提报规则（B 侧在功能分支起草并在合回 `main` 前核对当前最大编号，顺延不撞号）：
  - `0001_case_profile_candidates.sql`（本次已落地）
  - `0002`：模块 5 `template_generation_records`（预约）
  - `0003`：模块 6 `case_facts` / `case_fact_extraction_runs` / `case_fact_audit`（预约）
  - `0004`：模块 4 `temp_projects` / `contract_reviews` 及子表（预约）
  - `0005`：模块 7 `drafting_documents` / `drafting_events`（预约）

---

## 三、A-2：`db.ts` 保存 `profile_json` 时保留 `fieldManualEdits`

### 3.1 改动位置
- 文件：`apps/server/src/db.ts`（`saveCaseRow`）

### 3.2 实现细节
- 新增内部函数 `serializeProfileJson(db: DatabaseSync, profile: CaseProfile, isNew: boolean): string`：
  - `isNew === true`：直接返回 `JSON.stringify(profile)`；
  - `isNew === false`：查询 `SELECT profile_json FROM cases WHERE id = ?`，安全解析旧 JSON；若 `parsed.fieldManualEdits` 为非数组普通对象，则返回 `JSON.stringify({ ...profile, fieldManualEdits: parsed.fieldManualEdits })`；
  - 旧库存在损坏 JSON 时 `try/catch` 吞掉解析异常，退回 `JSON.stringify(profile)`，绝不阻断保存。
- `saveCaseRow()` 中 insert/update 两处统一调用 `serializeProfileJson(db, profile, isNew)`。
- 不修改 `packages/shared/src/types.ts` 中的 `CaseProfile`，不向 `_案件元数据.json` / `_案件摘要.md` / 坚果云写入 `fieldManualEdits`。

---

## 四、A-3：`PATCH /api/cases/:caseId/profile` 登记六字段手填变更

### 4.1 改动位置
- 新增：`apps/server/src/profileManualEdits.ts`
- 修改：`apps/server/src/routes/casesAndDashboard.ts`（`PATCH /api/cases/:caseId/profile`）

### 4.2 数据格式（严格对齐 B1 契约 §3.2）
- 监控的 6 个字段（复用 `@litigation/shared` 的 `PROFILE_EXTRACTION_FIELDS`）：
  - 标量字段：`caseNumber`、`court`、`causeOfAction`
  - 当事人字段：`ourParties`、`opponentParties`、`thirdParties`
- 写入 `cases.profile_json` 顶层键 `fieldManualEdits`：
  - 标量字段：`{ value: "<trimmed>", source: "manual_edit", decidedAt: "<ISO>", decidedBy: "workbench" }`
  - 当事人字段：`{ value: "甲、乙", values: ["甲", "乙"], source: "manual_edit", decidedAt: "<ISO>", decidedBy: "workbench" }`
- 变更判定规则：
  - 标量字段：比较 `(before[field] || '').trim()` 与 `(after[field] || '').trim()`，相等不登记；
  - 当事人字段：提取 `PartyInfo.name` 去除首尾空白并过滤空项后逐项比较数组长度与内容，完全一致不登记；
  - 失焦自动保存未改值、或仅修改备注/阶段/承办人/结案日期等非六字段时，**不产生任何登记**；
  - 写入时仅执行 `UPDATE cases SET profile_json = ? WHERE id = ?`，**不修改 `cases.updated_at` 等其他列**。
- 路由容错：
  - `PATCH /api/cases/:caseId/profile` 在 `updateCaseProfile()` 之前先取 `before = getCaseRow(caseId)`（不存在直接返回 404）；
  - `updateCaseProfile()` 成功后，在 `try/catch` 内调用 `recordManualProfileEditsIfChanged(caseId, before.profile, updated)`，登记异常只记 warning，绝不阻断资料保存或影响响应。
- Agent 通道（`dshBridge.ts`）：保持默认口径**不登记为手填**，避免 AI 改概况误锁律师候选确认。

---

## 五、A-4 与 A-7 书面确认口径

1. **`syncLedgerFiles()` / `withDocumentTransaction()` / `updateCaseProfile()`**：确认允许 B 侧直接导入调用（只调用，不改动其实现）。
2. **`apps/web/src/components/CaseInfoPanel.tsx` 写域**：
   - 该文件为多模块共用面板（承载模块 2 资料/状态/移出、模块 5 委托入口、模块 6 抽取入口），**不改为 B 独占**，但**正式授权 B 侧在 `CaseInfoPanel.tsx` 中做最小接线**（仅挂载 `ProfileCandidateReview` 候选确认区与抽取/采纳/驳回回调，不改动模块 2 状态切换、移出平台与自动保存核心逻辑）；复杂状态编排继续保留在 B 侧独立组件与 helper 中。
3. **Agent 写概况（`dshBridge.ts`）**：默认**不算手填**，仅人工 `PATCH /api/cases/:caseId/profile` 计入 `manual_edit`。
4. **后续 B 侧新表编号**：按本文 §2.4 预约表顺序提报，合并 `main` 前核对无撞号即可。

---

## 六、测试与交付验收清单

1. **新增单元测试 `apps/server/src/tests/dbMigrationsAndManualEdits.test.ts`**：
   - A-1：空库自动建表 + 校验 `case_profile_candidates` 17 列、唯一约束 `(case_id, dedupe_key)` 与索引 `idx_profile_candidates_case_status`；
   - A-1：已有数据旧库副本执行迁移：自动 `VACUUM INTO` 备份且备份可读、旧数据不变、重复执行幂等；
   - A-1：`dryRun: true` 零落盘（不建表、不写 `schema_migrations`、不建备份）；
   - A-1：错误 SQL 迁移原子回滚（不留下半迁移状态、不记入 `schema_migrations`）；已执行迁移被篡改 checksum 拒绝执行；
   - A-2：向 `cases.profile_json` 写入 `fieldManualEdits` 后调用 `saveCaseRow` / `updateCaseProfile` 修改其他字段，`fieldManualEdits` 完整保留；旧库损坏 JSON 不阻塞保存；新建案件正常；
   - A-3：路由级测试 `PATCH /api/cases/:caseId/profile`：修改六字段（标量与当事人）按契约写入 `fieldManualEdits`；自动保存未改值或改 `notes`/`stage`/`attorney` 不登记；再次保存其他字段后旧记录仍在；异常写入不阻断保存响应。
2. **全量验证**：
   - `pnpm build`（验证四包构建及 `apps/server/dist/migrations/0001_case_profile_candidates.sql` 产物）；
   - `pnpm test:all`（服务端、Web、Legal MCP、Python 委托生成器与执行计算全绿）；
   - 合并回 `main` 后发布 `v0.137`（含 `HANDOVER_v0.137.md`、更新 `docs/handover/README.md`、`CHANGELOG.md`、`README.md`、`AGENTS.md`、打 `v0.137` annotated tag、推送 `origin main --tags` 并重启本地 3090 服务校验 `/api/health` 与首页资源）。
