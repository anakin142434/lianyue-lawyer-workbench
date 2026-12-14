# 连越律师工作台 8+1 模块化架构与坚果云防冲突契约（modules.md）

> **强制协作规范**：所有开发者与 AI Agent 在开始任何功能迭代、缺陷修复或重构前，必须先阅读本文件与根目录 [AGENTS.md](../../AGENTS.md)。
> - 严禁跨模块修改非当前任务的业务代码；
> - 严禁破坏既有测试相对路径导入（老 Service 文件原地保留，新模块统一建在 `apps/server/src/modules/<模块名>/`）；
> - 凡涉及坚果云同步目录的读写，必须强制遵守本文第二章「坚果云防冲突 8 条红线」。

---

## 一、8 + 1 模块全景划分与二人协作分工

| 层级 / 模块 | 名称 | 核心职责与禁止越界边界 | 负责角色 | 后端路由文件 | 现有核心资产 / 新建目录 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Layer 0** | **共享底座** | 数据库迁移、本机私有配置、坚果云安全守卫、AI 内核与审批闸门、文档基础读写与 SuperDoc 预览编辑 | 共同遵守契约（变更先对齐） | `routes/system.ts` | `db.ts`、`config.ts`、`nutstoreGuard.ts`、`ledgerService.ts`、`dshBridge.ts`、`modelProvider.ts`、`agentApprovals.ts`、`docParser.ts`、`mineruClient.ts`、`wordEditor.ts`、`docxEdit.ts`、`SuperDocEditor.tsx`、`packages/shared`、`packages/legal-mcp` |
| **模块 1** | **信息和材料入口** | 微信通道、法院短信、网页收件箱上传/拖入、暂存待分配、未立项待办。**不做长篇案卷分析或文书起草** | 成员 A | `routes/intake.ts` | `intakeEngine.ts`、`smsDelivery.ts`、`standaloneTodoService.ts`、`wechatChannel/*`、`GlobalIntakeModal.tsx`、`WechatAssistantCard.tsx`、`StandaloneTodoDocumentModal.tsx` |
| **模块 2** | **案件扫描与管理** | 本地/坚果云文件夹扫描、增量检查、排除同步根、业务总控只读同步、案件台账状态与首页排期看板。**不再混杂办案日志与团队任务** | 成员 A | `routes/casesAndDashboard.ts` | `caseManager.ts`、`localCaseScanner.ts`、`incrementalCaseScanner.ts`、`businessControlImport.ts`、`workflowService.ts`、`sharedLedger.ts`、`excludedSyncRoots.ts`、`nutstoreRoots.ts`、`caseDismissalService.ts`、`portableIndexService.ts`、`TodayDashboard.tsx`、`CaseCardGrid.tsx` |
| **模块 3** | **团队办案日志与多用户任务** | **团队协同中心**：多成员坚果云同步目录（同时支持统一父目录发现 + 异构独立目录映射）、每条独立 Markdown（`.md`）只追加日志、多用户任务状态分栏、单案「待办与日志」双栏、客户版工作日志导出 | 成员 A | `routes/teamCollab.ts` | `caseLogService.ts`、`caseTodosLogsBatchService.ts`、`caseLogExporter.ts`、`teamTodoService.ts`、`teamTodoStore.ts`、`DailyCaseLog.tsx`、`CaseLogPanel.tsx`、`CaseTodosLogsWorkspace.tsx`、`TeamTodoPanel.tsx`、`TeamTodoSettings.tsx` |
| **模块 4** | **合同审查（主页面独立板块）** | **方案 B**：顶部导航独立「合同审查」主视图 + 首页快捷拖入卡片；支持匹配常年顾问/正式案/未委托「临时项目」（可一键转正）；输出底层 XML 批注修订版 `.docx` 并复用右栏 SuperDoc 微调。**严禁向 `cases` 表写独立诉讼案件** | 成员 B | `routes/contractReview.ts` | 新建 `apps/server/src/modules/contractReview/`（表 `contract_reviews`、`temp_projects`）与前端合同审查主视图组件 |
| **模块 5** | **程序性材料生成** | 委托代理合同、授权委托书、所函、会见信、风险告知、律师名册维护（金助理按 `AGENTS.md` 默认冻结） | 成员 B | `routes/retainer.ts` | `retainerService.ts`、`lawyerService.ts`、`kinglex*.ts`、`CaseIntakeWizard.tsx`、`LawyerRosterPanel.tsx`、`vendor/litigation-retainer-generator` |
| **模块 6** | **案卷梳理** | PRO 4000 OCR、刑事阅卷、证据清单、庭前准备、事实时间轴、法律主体与法律关系图谱、单案结构化事实底座（`CaseFactSheet`） | 成员 B | `routes/caseAnalysis.ts` | `caseOcrService.ts`、`criminalReviewService.ts`、`criminalReviewExporter.ts`、`caseProfileExtractor.ts`、`hearingCandidate.ts`、`preservationCandidate.ts`、新建 `apps/server/src/modules/caseAnalysis/` |
| **模块 7** | **部分法律文书起草** | 律师函、延期审理申请书、财产保全申请书、异议/情况说明等；**必须读取模块 6 核验事实 + 模块 5 律师名册 + 固定 Word 模板**，禁止凭空编造事实 | 成员 B | `routes/drafting.ts` | 新建 `apps/server/src/modules/drafting/` |
| **模块 8** | **案件归档与知识沉淀入库** | 结案归档质检清单、卷宗标准化整理、跨案脱敏裁判规则/范本/经验知识库（与单案坚果云目录物理隔离） | 成员 A | `routes/archiveAndKnowledge.ts` | `archiveEngine.ts`、`caseStatus.ts`、新建 `apps/server/src/modules/archiveAndKnowledge/` |

---

## 二、坚果云同步防冲突 8 条强制红线

> **总原则：单人主数据库放本机非同步目录；仅团队协作数据走坚果云，且严禁在坚果云中共享 SQLite。**

1. **N1 · 禁止 SQLite 入坚果云**：`.litigation-harness.db` 及其 `-wal`/`-shm` 必须保存在本机非同步私有目录（默认 `~/LitigationHarnessData` 或本机独立目录），严禁置于任何坚果云同步根下；`ledgerService.ts` 迁移与初始化通过 `nutstoreGuard.ts` 阻断将数据库迁入坚果云同步目录。
2. **N2 · 凭据与本机设置严禁入坚果云**：API Key、模型档位、本机目录映射、微信/金助理凭据只存本机非同步私有目录（权限 `0600`），绝不写进共享同步文件夹。
3. **N3 · 进程锁严禁入坚果云**：`.litigation-harness-server.lock` 只存本机状态目录，避免跨机 PID 误判导致启动死锁。
4. **N4 · 团队共享数据一律 Append-Only（只追加、不覆盖他人文件）**：
   - **团队办案日志（模块 3）**：采用 **每条日志一个独立 Markdown 文件（`<成员目录>/logs/YYYY-MM/YYYY-MM-DD_log_<uuid>.md`，顶部带 YAML Frontmatter 结构化元数据，正文纯 Markdown）**；本机仅写当前操作人自己的成员目录，对他人目录严格只读；后续归口/编辑/删除通过追加独立事件文件表达，通过 `atomicPublishImmutableFile` 排他硬链接发布。
   - **多用户任务（模块 3）**：复用 `teamTodoStore.ts` 的 `items/*.json` + `events/<todoId>/*.json` 不可变事件流协议，并与 `.md` 日志通过 `sourceTodoId` 双向互链。
   - **本机 SQLite 仅作高速只读索引缓存**：删库重建不丢失任何坚果云团队数据。
5. **N5 · 原子落盘 + 噪音/冲突副本免疫**：写入坚果云必须「隐藏 `.tmp` → `fsync` → 原子 `rename`/`link`」；所有读取/扫描器必须调用 `nutstoreGuard.isIgnoredSyncNoiseFile` 过滤 `.*`、`~$*`、`*.tmp`、`*.partial`、`*.writing`、`.DS_Store`、`Thumbs.db` 及 `*冲突副本*`（冲突副本绝不静默删除，按 `operationId` 幂等去重并上报可见诊断提示）；文件监听须带 2~3 秒防抖。
6. **N6 · 共享文件严禁写绝对路径**：坚果云内的共享 `.md`/`.json` 仅允许记录 `portableCaseId`、案件名/案号快照与相对路径，由各机本机 `case_identity_bindings` 映射回本机真实路径；成员身份使用成员目录内首次自动生成的稳定 `memberUuid`（`.workbench-member.json`），避免不同电脑绝对路径哈希漂移。
7. **N7 · 目录离线/未挂载必须 Fail-Closed**：坚果云同步目录暂不可达、按需同步占位或外置卷未挂载时，保留历史缓存只读展示并标 `degraded`，禁止新写、绝不自动删除案件或成员记录。
8. **N8 · Unicode NFC 统一 + 严禁缓存进坚果云**：跨机人名、文件名与相对路径计算哈希/比对前统一 `.normalize('NFC')`；OCR 分片缓存、`.dsh-runtime`、`.intake_staging`、合同审查中间草稿全留本机，仅最终确认的交付 Word 和轻量不可变 `.md`/`.json` 进坚果云。

---

## 三、核心跨模块数据契约（写死边界，严禁私自破坏）

1. **模块 4（合同审查）与模块 2（案件台账）**：
   - 严守 `businessCategoryRules.ts`：合同审查与未委托客户的「临时项目（`temp_projects`）」均**不得直接插入 `cases` 表**；仅当律师主动执行「临时项目一键转正」时，才走标准建案接口创建常年顾问或正式案件并迁入已审合同。
2. **模块 6（案卷梳理）→ 模块 2 & 模块 7（文书起草）**：
   - 模块 6 沉淀单案结构化事实底座 `CaseFactSheet`（`entities`、`relations`、`timeline`，每条强制附 `sources: [{ docId?, relPath, page?, quote }]`）；
   - 律师确认 `entities` 后可一键回写 `cases.profile_json` 当事人字段；
   - 模块 7 起草任何申请书/律师函必须读取已核验的 `CaseFactSheet` 与律师名册，禁止脱离来源编造事实。
3. **模块 3（团队协同）目录双模式**：
   - 同时支持「模式 A：统一 `workLogRoot` 下自动发现成员子目录」与「模式 B：本机手工映射异构独立坚果云目录到成员」。

---

## 四、两人 + AI 并行开发铁律

1. **分支隔离**：两人严禁同时在 `main` 上直接改代码；各自建功能分支（如 `feat/mod3-md-logs`、`feat/mod4-contract-review`），自测全绿后合并回 `main`。版本号（`v0.129` 起）、`HANDOVER_v*.md`、`CHANGELOG.md` 仅在合并进 `main` 时顺延递增。
2. **数据库增量规范**：`db.ts` 只允许末尾追加 `CREATE TABLE IF NOT EXISTS` 或可空 `ALTER TABLE ADD COLUMN`，禁止破坏既有表与字段。
3. **前端 API 拆分规范**：新增模块接口写在 `apps/web/src/api/<模块>.ts` 并在 `apps/web/src/api.ts` 汇总导出，禁止在单一巨型文件里互相挤压。
4. **每次派发给 AI 的标准开场指令**：
   > “先阅读 `AGENTS.md` 和 `docs/architecture/modules.md`。本次任务仅限【模块 X】，请只修改该模块对应的 `routes/`、`modules/` 与前端组件，不改动其他模块；所有坚果云读写必须调用 `nutstoreGuard.ts` 并遵守 8 条红线；改动完成后运行 `pnpm build` 和 `pnpm test:all` 验证全绿。”
