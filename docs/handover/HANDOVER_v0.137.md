# v0.137 A 侧解除 B 侧阻塞：B1 数据库迁移基座、候选表建表与手填保护底座

日期为 2026-12-18。本轮属于 **Layer 0 共享底座 + 模块 2（A 侧）**，针对 B 侧在 [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md) 与 [B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) 中提出的阻塞项（A-1～A-4），一次性完成数据库迁移基座、`case_profile_candidates` 建表、`profile_json.fieldManualEdits` 持久化保护、资料路由手填登记及共享 seam 书面口径确认，正式解除 B 侧模块 6 画像候选开发暂停。

## 一、改动背景与思路

1. **A-1（B1 迁移基座 + 候选表建表）**：
   - 建立编号 SQL 目录 `apps/server/migrations/`（命名规范 `NNNN_<snake_case>.sql`），随服务端构建自动同步至 `apps/server/dist/migrations/`，确保开发态、生产态、测试库及绿色包（仅带 `apps/server/dist`）均可自动定位同一套迁移文件；
   - 实现 `apps/server/src/dbMigrations.ts`：引入 `schema_migrations` 记录表、SHA-256 防篡改校验（统一归一化换行符兼容 Windows/macOS）、防重复编号校验、只读 `dryRun: true` 零写入检查、存量库迁移前 `PRAGMA wal_checkpoint(TRUNCATE)` + `VACUUM INTO` 非覆盖自动备份、单迁移 `BEGIN IMMEDIATE ... COMMIT` 原子事务与失败回滚；
   - 接入 `db.ts:getDb()` 自动执行（空库/测试临时库自动建表且不产生空库冗余备份，存量旧库自动先备份后迁移）；提供独立 CLI `apps/server/src/migrateCli.ts` 与 `pnpm db:migrate` / `pnpm db:migrate:dry-run` 脚本；
   - 落地 `apps/server/migrations/0001_case_profile_candidates.sql`，17 列、唯一约束 `(case_id, dedupe_key)`、外键 `case_id REFERENCES cases(id) ON DELETE CASCADE`、`doc_id` 不设外键、不加 CHECK、索引 `idx_profile_candidates_case_status(case_id, status)`，与 B1 草案完全一致。
2. **A-2（`db.ts` 保留 `fieldManualEdits`）**：
   - 在 `apps/server/src/db.ts` 新增 `serializeProfileJson(db, profile, isNew)`：`saveCaseRow()` 更新时回读旧行 `cases.profile_json`，若存在对象型 `fieldManualEdits` 则原样写回，防止普通资料保存或自动保存抹掉手填账本；旧库 JSON 损坏时 `try/catch` 兜底不阻断保存；不修改共享 `CaseProfile` 类型，不写入磁盘 `_案件元数据.json` / 坚果云。
3. **A-3（`PATCH /api/cases/:caseId/profile` 登记手填字段）**：
   - 新增 `apps/server/src/profileManualEdits.ts`，提供 `readProfileFieldManualEdits`、`writeProfileFieldManualEdits` 与 `recordManualProfileEditsIfChanged`，按 B1 契约 §3.2 仅在六字段（`caseNumber`、`court`、`causeOfAction`、`ourParties`、`opponentParties`、`thirdParties`）值真正变化时写入 `profile_json.fieldManualEdits`，不修改 `cases.updated_at` 等其他列；
   - 在模块 2 路由 `apps/server/src/routes/casesAndDashboard.ts` 的 `PATCH /api/cases/:caseId/profile` 中，`updateCaseProfile()` 前读取 `before`、成功后在 `try/catch` 中调用 `recordManualProfileEditsIfChanged`，登记失败只记告警、绝不阻断资料保存。
4. **A-4 / A-7（共享 seam 与协作口径书面确认）**：
   - 允许 B 侧调用 `syncLedgerFiles()`、`withDocumentTransaction()`、`updateCaseProfile()`（只调用不改实现）；
   - `apps/web/src/components/CaseInfoPanel.tsx` 为多模块共用面板（不改为独占），正式授权 B 侧在其中做**最小接线**（挂载 `ProfileCandidateReview` 与抽取/采纳/驳回回调，不动模块 2 状态切换/移出/自动保存主逻辑）；
   - Agent 通道（`dshBridge.ts`）写概况默认**不算手填**；
   - 后续 B 侧新表编号按 `0002`（模块 5）→ `0003`（模块 6 事实底座）→ `0004`（模块 4）→ `0005`（模块 7）预约，合回 `main` 前核对最大编号不撞号。

## 二、修改文件清单

- `docs/architecture/B1_MIGRATION_AND_PROFILE_GUARD_PLAN.md`：新增 A-1～A-4 修订方案文档。
- `apps/server/migrations/0001_case_profile_candidates.sql`：新增模块 6 画像候选表正式迁移 SQL。
- `apps/server/src/dbMigrations.ts`：新增编号 SQL 迁移执行器（dry-run、防篡改、防撞号、VACUUM INTO 备份、事务原子回滚）。
- `apps/server/src/migrateCli.ts`：新增独立命令行迁移入口。
- `apps/server/src/profileManualEdits.ts`：新增六字段手填账本比对与持久化模块。
- `apps/server/src/db.ts`：`getDb()` 接入自动迁移执行；`saveCaseRow()` 新增 `serializeProfileJson()` 保留 `fieldManualEdits`。
- `apps/server/src/routes/casesAndDashboard.ts`：`PATCH /api/cases/:caseId/profile` 成功后调用 `recordManualProfileEditsIfChanged`（`try/catch` 兜底）。
- `apps/server/package.json`、`package.json`：构建脚本同步拷贝 `migrations/` 至 `dist/migrations/`，新增 `db:migrate` 与 `db:migrate:dry-run` 脚本。
- `apps/server/src/tests/dbMigrationsAndManualEdits.test.ts`：新增 5 项覆盖 A-1/A-2/A-3 全部验收条件的回归测试。
- 版本文档：本交接文档、`docs/handover/README.md`、`CHANGELOG.md`、`README.md`、`AGENTS.md`。

## 三、新增脚本与数据边界

- **CLI**：
  - `pnpm db:migrate`：对 `CASE_STORAGE_ROOT/.litigation-harness.db` 执行待应用迁移（有待执行项且库非空时自动先 `PRAGMA wal_checkpoint(TRUNCATE)` + `VACUUM INTO` 备份至 `<dbDir>/_同步记录/db-backups/pre-migration-*.db`）。
  - `pnpm db:migrate:dry-run`：只读检查 `pending` / `alreadyApplied`，零建表、零写入、零备份。
- **坚果云红线**：`schema_migrations`、`case_profile_candidates`、`profile_json.fieldManualEdits` 与迁移备份均仅存本机非同步 SQLite 根目录，不写入坚果云同步目录与 `_案件元数据.json`。

## 四、已实测项

- **四包生产构建**：`npx pnpm build` 通过，`apps/server/dist/migrations/0001_case_profile_candidates.sql` 自动产出，Web 主资源为 `index-DA1LSidF.js`。
- **迁移 CLI 干跑**：`npx pnpm db:migrate:dry-run -- --db /tmp/nonexistent-dry-run-check.db` 返回 `pending: ["0001"]`、`applied: []`，未落盘任何文件。
- **全量测试（macOS）**：`npx pnpm test:all` 退出码 0：
  - 服务端 **561/561**（0 fail / 0 skipped，含新增 5 项 A-1/A-2/A-3 回归测试）；
  - Web 前端 **115/115**；
  - Legal MCP **4/4**；
  - Python 委托生成器 **140/140**；
  - 执行计算表 **1/1**。
- **真实 3090 服务重启与真实库迁移验证**：
  - 重启本地 3090 服务连接 `/Users/jujun/LitigationHarnessLocal`；
  - 启动时自动触发存量库迁移前 `VACUUM INTO` 备份（生成 `pre-migration-2026-12-18T02-27-00-992Z-2d474b7c.db`，1.47 MB）并成功建表 `0001_case_profile_candidates`；
  - `GET /api/health` 返回 `{"ok":true,"storageRoot":"/Users/jujun/LitigationHarnessLocal","engine":"dsh","model":"qwen3.8-flash"}`，首页加载 `/assets/index-DA1LSidF.js`。

## 五、未测项与遗留问题

- 未在 Windows 机器上实跑本轮测试（已确保换行符归一化与复用 `winCompat.ts` 的 `removeTempDir`）；
- **A-5**（A/共享层 45 项 Windows 既有测试失败）与 **A-6**（C1 剩余 5 个解析调用点切换）不阻塞 B 侧恢复，留待后续独立版本收口；
- 产品与律师拍板项（D-D3 / D-D4 / D-D6 / P0-5 / 决策 X / 决策 Y）仍待业务侧确认。

## 六、A 侧交接确认单（给 B 侧恢复开发）

```text
A 侧交接回复（解除 B 侧暂停 · v0.137）：

A-1 迁移基座：
- 状态：☑ 已完成（提交 68ab754，已合入 main 并发布 v0.137）
- 迁移目录/执行命令：apps/server/migrations/（构建同步至 dist/migrations/）；pnpm db:migrate / pnpm db:migrate:dry-run
- 备份/dry-run/回滚口径：存在待执行迁移且目标为存量库时，先 PRAGMA wal_checkpoint(TRUNCATE) 再 VACUUM INTO <dbDir>/_同步记录/db-backups/pre-migration-*.db（绝不覆盖）；dry-run 只读零写入；单条迁移独立 BEGIN IMMEDIATE 事务失败即 ROLLBACK，防重复编号与防 SHA-256 篡改
- case_profile_candidates 迁移编号/文件：0001 / apps/server/migrations/0001_case_profile_candidates.sql（17 列、UNIQUE(case_id, dedupe_key)、idx_profile_candidates_case_status、case_id ON DELETE CASCADE、无 CHECK）
- 测试库自动建表：☑ 已支持（getDb() 自动调用 runDbMigrations，临时空库直接建表不生成多余空库备份）

A-2 db.ts 保留 fieldManualEdits：☑ 已完成（serializeProfileJson 保留对象型 fieldManualEdits；提交 68ab754）
A-3 PATCH profile 手填登记：☑ 已完成（profileManualEdits.ts + routes/casesAndDashboard.ts 路由 try/catch 调用，仅登记真正变化的六字段；提交 68ab754）
A-4 确认：
- CaseInfoPanel.tsx 写域：多模块共用面板，☑ 授权 B 做最小接线（挂载候选确认区与回调，不动模块 2 状态/移出/自动保存主逻辑）
- B 可调 syncLedgerFiles / withDocumentTransaction / updateCaseProfile：☑ 是（只调用不改实现）
A-5 Windows 45 项失败：☑ 暂排期（不阻塞 B 恢复，后续 A 侧独立清理）
A-6 C1 调用点切换：☑ 暂排期（不阻塞 B 恢复，后续 A 侧独立收口）
A-7 其他：☑ Agent 写概况（dshBridge.ts）默认不算手填；后续 B 表编号按 0002（模块 5）/ 0003（模块 6 事实底座）/ 0004（模块 4）/ 0005（模块 7）预约，合回 main 前核对最大编号不撞号。

完成人/日期：A 侧 / 2026-12-18
```
