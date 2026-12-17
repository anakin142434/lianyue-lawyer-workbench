# HANDOVER v0.131（2026-12-16）— 协作基线统一：B 侧 C1 文档入口收敛与模块 5 模板治理迁移

> 本文件是远端 `main`（v0.130）与本地 v0.172 B 侧已完成内容的统一基线迁移记录。本轮只迁移成员 B 负责的 Layer 0 文档链（C1）与模块 5（程序性材料生成）已改好且有测试覆盖的部分；不修改 A 侧模块 1/2/3/8，不覆盖远端 8+1 架构拆分、`nutstoreGuard` 与协作文档。
>
> **新会话接手请同时读取**：[REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)（当前分支/PR 状态、待拍板事项、B 侧后续模块、环境与测试复跑命令）。
>
> **版本与路线决策（用户 2026-12-16 确认）**：版本号采用远端下一号 **v0.131**（替代迁移初版 v0.174）；OCR 继续使用远端 **PRO 4000**，不迁移连越 OCR；测试门禁在 **Windows** 运行，代码与测试保持 **macOS 兼容**。
>
> **后续工作交接（2026-12-17 更新）**：Windows 测试门禁兼容修复与 A/B 分工口径见 [HANDOVER_WIN_TEST_COMPAT_2026-12-17.md](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)；B 侧可先行工作清单见 [B_INDEPENDENT_WORKLIST_v0.131.md](B_INDEPENDENT_WORKLIST_v0.131.md)。

## 一、改动背景与思路

- 远端 `main` 已推进到 v0.130，包含 8+1 模块架构、`nutstoreGuard`、协作文档与 v0.130 模块 3 修复；本地 v0.172 的 B 侧在 C1（文档入口收敛）与模块 5（模板治理、逐人当事人、生成字段校验与留痕）上已完成并通过测试，但分布在本地旧路由结构中。
- 本轮在克隆副本新建 B 侧功能分支 `feat/b0-docchain-module5`，以远端 8+1 模块边界为骨架，只移植 B 侧已完成改动。
- 重要事实：本地工作目录的 v0.172 拷贝并不完整（`retainerService.ts`、`docParser.ts` 等仍是旧文件，相关测试会失败）；真正已通过测试的 v0.172 源码在 `versions/v0.172-20261215224419.zip`。本轮以该**已验证快照**作为迁移来源，不复制未验证的工作目录杂项。
- 远端 OCR 仍保持既有 PRO 4000 / MinerU 单通道；C1 守卫只约束“预览/登记/重解析不触发 OCR 或视觉模型”，不改变显式 OCR 行为。

## 二、迁移清单

### 2.1 新增（B 侧已改好部分）

| 文件 | 说明 |
| :--- | :--- |
| `apps/server/src/documentAccess.ts` | C1 文档使用策略（preview/register/reparsePreview/ocr）、统一 Word 解析与保存入口、统一索引回写 |
| `apps/server/src/templateRegistry.ts` | 模块 5 模板注册表校验、模板选择与生成留痕读写 |
| `apps/server/src/retainerValidation.ts` | 生成前字段校验统一入口（多字段定位） |
| `apps/server/src/routes/templates.ts` | `GET /api/retainer-templates`、`GET /api/cases/:caseId/template-generations`、`POST /api/cases/:caseId/retainer/validate` |
| `apps/server/src/pythonRuntime.ts` | 委托生成器的跨平台 Python 解释器解析 |
| `apps/server/assets/templates/registry.json` | 23 份程序性材料模板的版本、hash、必需槽位与字段 schema 注册表 |
| `apps/server/vendor/litigation-retainer-generator/` | 与 v0.172 配套的模板文件、生成器与生成器测试 |
| `packages/shared/src/caseNumber.ts` | 案号归一化/解析/校验纯函数 |
| `apps/web/src/retainerGenerationError.ts`、`apps/web/src/retainerParties.ts` | 委托生成错误解析与逐人当事人草稿/合并 |
| 对应测试 | `documentEntryGuard.test.ts`、`templateGovernance.test.ts`、`retainerRequiredSlots.test.ts`、`helpers/winCompat.ts`、`fixtures/retainer_required_slots_check.py`、`retainerParties.test.ts`、`retainerSlotMissing.test.ts` |

### 2.2 修改

| 文件 | 改动 |
| :--- | :--- |
| `apps/server/src/docParser.ts` | 新增显式 `allowOcr`/`allowVision`/`forceOcr` 策略与外部调用观察钩子；保留远端 PRO 4000 OCR 实现 |
| `apps/server/src/wordEditor.ts`、`docxEdit.ts`、`textEditor.ts` | 改用 C1 统一解析/保存入口 |
| `apps/server/src/routes/system.ts` | 文档 `/reparse` 改用 `parseDocumentForUse('reparsePreview')` |
| `apps/server/src/routes/retainer.ts` | 委托生成错误统一走 `replyRetainerError`（缺槽错误码 + fieldPaths） |
| `apps/server/src/routes/shared.ts` | 新增 `replyRetainerError` 错误映射 |
| `apps/server/src/retainerService.ts` | 移除本地硬编码 Python 路径、接入模板注册表/模板快照/本地生成留痕、逐人当事人与 preflight |
| `apps/server/src/caseProfileExtractor.ts`、`criminalReviewService.ts` | 磁盘/刑事阅卷 PDF 解析改用 `parseDocumentForUse('preview')` |
| `apps/server/src/index.ts` | 注册模板治理路由；启动时只读校验模板注册表，不一致仅告警 |
| `packages/shared/src/types.ts`、`index.ts` | 追加模块 5 类型与案号工具导出 |
| `apps/web/src/api/client.ts` | `ApiError` 携带 `missing`/`template`/`fieldPaths` 等结构化字段 |
| `apps/web/src/api/retainer.ts` | 新增模板注册表、生成前校验、生成留痕三个 API 方法 |
| `apps/web/src/components/CaseIntakeWizard.tsx`、`CaseIntakeFeeFields.tsx` | 接入统一 preflight 字段错误定位与逐人当事人 |
| `README.md`、`CHANGELOG.md`、`AGENTS.md`、`docs/handover/README.md` | 版本号与交接入口同步至 v0.131 |

### 2.3 保留远端提交与边界

- 未修改远端 `routes/intake.ts`、`routes/casesAndDashboard.ts`、`routes/teamCollab.ts`、`routes/archiveAndKnowledge.ts` 等 A 侧模块文件。
- 未修改远端 `nutstoreGuard.ts`、`modules/*` 骨架、`docs/architecture/modules.md`、`docs/TEAM_COLLAB_GUIDE.md`、`TEAM_HANDOVER_OVERVIEW.html`、`auto-release.yml`。
- 远端前端 `apps/web/src/api.ts` 域拆分保留，B 侧接口按模块落在 `api/retainer.ts`，不重建单体 api。

## 三、冲突与暂不迁移项（B 侧对齐说明）

1. **路由拆分冲突**：本地 v0.172 的 retainer/template 端点在旧 `routes/cases.ts`/新增 `routes/templates.ts`；克隆端已拆为 `routes/retainer.ts` 与 `routes/system.ts`。本轮将模板治理注册为新 `routes/templates.ts`，其他 B 端点放入远端 B 侧路由，不触碰 A 侧路由。
2. **OCR 提供方冲突**：本地 v0.172 已迁移到连越 OCR（`lianyueOcrClient`）并带案卷抽取/画像候选/证据规则等工作；远端仍为 PRO 4000 / MinerU 路线。本轮只迁移 C1 守卫并把预览策略接到远端现有文档解析，未迁移本地连越 OCR/抽取管线/画像确认 UI（涉及 Layer 0 配置、数据库表与 A 侧系统路由，另行立项/PR）。**已拍板（2026-12-16）**：远端统一使用 PRO 4000，连越 OCR 不迁移；模块 6 后续的抽取/画像候选/证据规则按 PRO 4000 路线以独立 PR 对齐。
3. **模块 4/7**：本地 v0.172 只有施工方案，没有已完成实现；远端模块骨架保持原样。
4. **官方 v0.172 工作目录不完整**：直接拷工作目录会引入未完成状态；本次只从 `versions/v0.172-*.zip` 中迁移已测试通过的 B0 文件，未整包覆盖远端。
5. **版本号**：远端当前序列到 v0.130，本地快照到 v0.173。迁移初版曾采用 v0.174；**用户 2026-12-16 拍板改用远端下一号 v0.131**，本轮已将版本文档、交接文件名与入口链接统一改为 v0.131；合并后按 v0.131 打 annotated tag。

## 四、接口与数据边界

- 新增 `GET /api/retainer-templates`：模板注册表、版本与一致性校验报告。
- 新增 `GET /api/cases/:caseId/template-generations`：该案本地生成留痕（`.litigation_index/template-generations/*.json`，暂未建 SQLite 表）。
- 新增 `POST /api/cases/:caseId/retainer/validate`：生成前多字段校验。
- 变更 `POST /api/cases/:caseId/retainer/generate`、`generate-for-agent`：成功响应追加 `templateRegistryVersion`/`templateSnapshot`/`recordId`；400 错误追加 `fieldPaths`，既有 `message`/`code`/`missing`/`template` 兼容。
- 无数据库结构变更；无 A 侧业务数据/真实案卷移动；生成留痕与模板注册表只读文件都在本机案卷/仓库内。

## 五、已实测

- **构建**：`pnpm build`（shared → legal-mcp → server → web）exit 0；web 1848 modules。
- **Web**：`pnpm --filter @litigation/web test` **108/108 pass，0 fail**。
- **MCP**：4/4 pass，0 fail。
- **B 侧专项测试**：`documentEntryGuard.test.ts` 4/4、`templateGovernance.test.ts` 4/4、`retainerRequiredSlots.test.ts` 1/1 全通过；模板注册表 23 份 hash/槽位校验通过；六分支真实生成回读与留痕测试通过。
- **服务端全量**：541 tests，466 pass，75 fail。与远端 main（v0.130）基线对比：基线 532 tests，449 pass，83 fail；本轮修复 9 个 retainerGeneration 用例，新增 9 个 B 侧用例全通过，无新增失败用例。剩余 75 项为远端自身在 Windows 环境下的既有问题（`symlink`/`chmod 0600`/POSIX 路径分隔符/测试后 `rmSync` EPERM 等），其中 `localCaseScanner.test.ts:454` 在隔离运行通过、全量并发时为临时目录残留导致的平台抖动；不是本轮 B 侧迁移引入。
- **Python 生成器**：139 tests，5 failures / 9 errors；基线（v0.130）为 120 tests，同样 5 failures / 9 errors，失败均集中在 `test_execution_application`（缺少 `@oai/artifact-tool` / `EXECUTION_NODE_BINARY` 执行表环境），新增 19 个模板契约测试全部通过；`test_execution_calculation.mjs` 1/1 pass。需设置 `PYTHONIOENCODING=utf-8` 与 `PYTHONUTF8=1` 避免 Windows 控制台 GBK 编码报错。
- **测试门禁决定（2026-12-16）**：全量测试门禁在 **Windows** 运行，代码与测试保持 **macOS 兼容**；上述 Windows 既有失败按该门禁口径仍需修复（另行排期），不能以改在 macOS 跑全量来规避。

## 六、未测 / 遗留

- 未做真实浏览器点击验收（C1/模板治理目前为自动化路由层与服务层测试）。
- 远端模板生成留痕仍为本地 JSON，待 A 的规范化迁移基座（B1）就绪后再换表。
- 本地 v0.172 的连越 OCR、案卷抽取管线、画像候选、证据目录规则增强（旧模块 6 能力）未在本 PR 迁移，属于独立的 B 侧后续 PR；迁移前需先与远端 PRO 4000 路线及 A 侧 `config`/`db`/`routes/system` 对齐。
- 分支已推送至远端，PR 已创建，状态见文末。

## 七、下一步建议

1. 集成负责人审阅本分支 diff 后合并；合并后由集成负责人统一更新版本快照与 3090 部署（本环境为 Windows，3090 重启需按本机运行方式执行）。
2. 在独立 PR 中按已拍板的 PRO 4000 路线对齐模块 6 的抽取/画像候选/证据规则（连越 OCR 不迁移），不要与本 B0 迁移混在一个 PR。
3. 后续 B 侧按施工方案推进模块 6 事实底座、模块 4 合同审查、模块 7 文书起草，新表走 A 的迁移基座，不直接写真实库。

## 八、分支与 PR 状态

- 分支：`feat/b0-docchain-module5`（基于远端 `main` 的 `3479e61`，v0.130）。
- 提交：`bdf90e7`（代码与生成器/模板）、`4110ea9`（交接与版本记录）、`2dd1b9f`（PR 状态登记）、`3d6f358`（后续待办总表与入口链接）；其后为 v0.174→v0.131 改号与三项决策记录提交。
- PR：[jvjungo-beep/lianyue-lawyer-workbench#1](https://github.com/jvjungo-beep/lianyue-lawyer-workbench/pull/1)，状态 **open**，由 `529138615-cmyk` 创建，尚未合并。
- 版本号已按用户决策确定为 **v0.131**（替代迁移初版的 v0.174）；未直接推送 `main`，未创建/推送版本标签；标签与版本收口待 PR 审核合并后按协作流程处理。
- 新会话接手材料：[REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)。
