# v0.129 8+1 模块化架构拆分、坚果云防冲突守卫与单人主库安全迁出

日期为 2026-12-14。本轮完成面向两位协作者 + AI 并行开发的第一阶段地基改造：正式确立 **8 个业务模块 + 1 个共享底座（Layer 0）** 架构契约，实现坚果云同步防冲突底层守卫 `nutstoreGuard.ts`，将后端 2,526 行 `index.ts` 与前端 1,166 行 `api.ts` 按 8+1 模块物理拆分（零业务变更、预建 4 个新模块骨架），并将当前位于 5 人共享坚果云同步目录中的单人 SQLite 主库安全迁出至本机非同步目录 `/Users/jujun/LitigationHarnessLocal`。

## 一、改动背景与思路

1. **解决双人 + AI 协作的文件冲突热点**：
   - 原先后端所有路由挤在 114KB 的 `apps/server/src/index.ts`，前端所有请求挤在 53KB 的 `apps/web/src/api.ts`，两人并行让 AI 加功能极易撞车。
   - 确立 **8+1 模块划分**：Layer 0 共享底座、1 信息和材料入口、2 案件扫描与管理、3 团队办案日志与多用户任务（独立合并为团队协同模块，支持坚果云成员目录 Append-Only `.md` 日志 + 双目录模式）、4 合同审查（方案 B 顶栏独立主视图 + 首页快捷卡片，支持常顾/正式案/未委托「临时项目」且不入 `cases` 表）、5 程序性材料生成、6 案卷梳理、7 部分法律文书起草、8 案件归档与知识沉淀入库。
   - **老 Service 原地不动**：仅拆分巨型入口并把新增能力规划到 `apps/server/src/modules/*`，保证存量 600+ 自动化测试导入路径零破坏。
2. **根除坚果云多机同步造成的坏库与密钥外泄风险**：
   - 实查发现本机此前 `caseStorageRoot` 直接位于 5 人共享坚果云目录 `居君&蔡晓瑜&张瑜&郑振江&周海沺/⭐️业务总控/⭐️案件平台日志文件`，内含 SQLite WAL 三文件（`.db`/`-wal`/`-shm`）、含 API Key 的 `.litigation-harness-settings.json`、进程锁与 `.dsh-runtime`。
   - 新增 `nutstoreGuard.ts`，落实坚果云防冲突 8 条红线（N1～N8）：阻断 SQLite 迁入坚果云同步根、迁出坚果云时不再把个人凭据回写进旧坚果云目录、统一 NFC 路径归一、过滤隐藏/临时/Office 锁/坚果云冲突副本文件名、提供排他硬链接不可变发布与 YAML Frontmatter + Markdown 往返读写原语。

## 二、修改文件清单

- **架构契约与规范**：
  - 新增 [docs/architecture/modules.md](../architecture/modules.md)（8+1 模块边界、坚果云防冲突 8 条红线、跨模块数据契约、两人 + AI 协作铁律）
  - 更新 [AGENTS.md](../../AGENTS.md)（增加必读 `docs/architecture/modules.md` 与严禁单人 SQLite/锁/凭据入坚果云红线）
- **坚果云防冲突守卫与主库保护**：
  - 新增 `apps/server/src/nutstoreGuard.ts`、`apps/server/src/tests/nutstoreGuard.test.ts`
  - 更新 `apps/server/src/ledgerService.ts`（`getLedgerStatus` 新增 `storageInNutstore`/`nutstoreWarning`；`validateMigrationRoot` 阻断迁入坚果云同步目录）
  - 更新 `apps/server/src/config.ts`（迁出坚果云目录时不再把含 API Key 的设置回写至旧坚果云目录，并同步更新默认本地入口设置）
- **后端路由 8+1 物理拆分与新模块骨架**：
  - 瘦身 `apps/server/src/index.ts`（2,526 行 → 165 行）
  - 新增 `apps/server/src/routes/`：`shared.ts`、`system.ts`、`intake.ts`、`casesAndDashboard.ts`、`teamCollab.ts`、`contractReview.ts`、`retainer.ts`、`caseAnalysis.ts`、`drafting.ts`、`archiveAndKnowledge.ts`
  - 新增 `apps/server/src/modules/`：`contractReview/index.ts`、`caseAnalysis/index.ts`、`drafting/index.ts`、`archiveAndKnowledge/index.ts`
- **前端 API 物理拆分**：
  - 新增 `apps/web/src/api/`：`client.ts`、`system.ts`、`intake.ts`、`casesAndDashboard.ts`、`teamCollab.ts`、`contractReview.ts`、`retainer.ts`、`caseAnalysis.ts`
  - 瘦身 `apps/web/src/api.ts` 为向后兼容统一聚合导出入口（并在 `LedgerStatus` 增补可选 `storageInNutstore` / `nutstoreWarning` 字段）
- **测试修复**：
  - 更新 `apps/server/src/tests/workflow.test.ts`（将硬编码过期日期 `2026-12-10` 改为动态未来日期，避免随系统日期推进误报失败）
- **版本文档**：本交接文档、`docs/handover/README.md`、`CHANGELOG.md`、`README.md`。

## 三、新增 / 变更接口

- 所有既有 HTTP API 路由路径、请求参数与响应结构 **100% 保持不变**。
- `GET /api/ledger/status` 增量返回 `storageInNutstore: boolean` 及（当为 `true` 时）`nutstoreWarning: string`。
- `POST /api/ledger/initialize` 迁移目标若位于坚果云同步目录内，直接返回 400 拒绝迁入。

## 四、已实测项与未测项

### 已实测项
- **四包生产构建**：`pnpm build` 全部通过（前端新产物 `index-CnB2eVeW.js`、`index-f9uJp9I3.css`）。
- **全量回归测试**：`pnpm test:all` 退出码 0：
  - 服务端：**504/504** 通过（含新增 `nutstoreGuard.test.ts` 4 项及 `ledgerService.test.ts` 8 项）；
  - Web 前端：**84/84** 通过；
  - Legal MCP：**4/4** 通过；
  - Python 委托生成器：**120/120** 通过；执行计算：**1/1** 通过。
- **真实主库安全迁出与 3090 重启验证**：
  - 通过官方 `POST /api/ledger/initialize` 执行 `VACUUM INTO` 备份并将主库从共享坚果云目录迁出至 `/Users/jujun/LitigationHarnessLocal`；
  - 完全重启 3090 服务后核对：`/api/health` 返回 `storageRoot: "/Users/jujun/LitigationHarnessLocal"`，`/api/ledger/status` 返回 `storageInNutstore: false`，首页加载 `index-CnB2eVeW.js`，611 件在册案件与待归口工作日志完整无损。

### 未测项与后续待办
- 本轮为第一阶段架构地基拆分，尚未实现第二阶段具体业务功能：
  1. **成员 A 下一步（模块 3）**：在 `routes/teamCollab.ts` 与 `caseLogService.ts` 落地坚果云成员目录 Append-Only `.md` 日志写入、双目录模式（统一父目录 + 独立目录映射）与团队状态看板；
  2. **成员 B 下一步（模块 4）**：在 `modules/contractReview/` 与 `routes/contractReview.ts` 落地顶栏「合同审查」主视图、首页快捷卡片、`temp_projects` 临时项目（含一键转正）与批注修订 DOCX 输出。
- 原坚果云目录 `⭐️案件平台日志文件` 中的旧文件已按保守原则保留只读备份未删除；建议确认本地新库稳定运行数日后，由律师人工从共享坚果云目录中清理旧 `.litigation-harness-settings.json`（含个人 API Key）及旧 `.db` 文件，彻底消除历史文件同步泄露风险。
