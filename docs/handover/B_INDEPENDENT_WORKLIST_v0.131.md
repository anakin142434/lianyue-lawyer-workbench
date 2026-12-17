# B 侧可先行工作清单（2026-12-17 · 基于 v0.131 基线与 GitHub main 分工）

- **适用成员**：成员 B（模块 4 合同审查 / 5 程序性材料生成 / 6 案卷梳理 / 7 部分法律文书起草）。
- **当前基线**：PR #1（`feat/b0-docchain-module5`，v0.131，open，尚无 review）；当前 Windows 工作分支 `fix/win-test-compat`（已推送 `f938688`、`e948789`，尚未开 PR）。
- **依据**：[docs/architecture/modules.md](../architecture/modules.md)、[docs/TEAM_COLLAB_GUIDE.md](../TEAM_COLLAB_GUIDE.md)、[docs/AI_WORK_DISCIPLINE.md](../AI_WORK_DISCIPLINE.md)、[HANDOVER_WIN_TEST_COMPAT_2026-12-17.md](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)、[REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)。
- **用途**：回答「B 不等 A 全部工作、现在能先做什么」。本清单只列 **B 可以自主推进** 的事项；A 的文件（模块 1/2/3/8）不要动，共享底座改动先对齐。

## 一、先看约束（决定什么能现在做）

1. **模块边界**：B 只改模块 4/5/6/7 对应的 `routes/`、`modules/`、前端组件、`apps/web/src/api/<模块>.ts`；不碰 A 的模块 1/2/3/8 文件。A 目前负责的 22 个 A 侧 Windows 测试文件与 `teamTodoStore.ts` 不由 B 擅自代改；如 A 要 B 代改，A 与 B 直接在三方群/微信/PR 约定，不问用户。
2. **共享底座先对齐**：`db.ts`、`config.ts`、`routes/system.ts`、`docParser.ts`、`packages/shared`、`apps/web/src/api.ts` 等为「共同遵守契约（变更先对齐）」；B 先列最小改动清单，A 复核。`db.ts` 只允许末尾增量追加或可空列；`types.ts` 按模块分区只增不破。
3. **同一时间一个模块只一人改**：需要换人/调整人力时，A、B 直接按文档约定，不向用户问归属。
4. **PR #1 合并前**：不在 `feat/b0-docchain-module5` 上堆新功能；下面的代码项原则上等 PR #1 合并后从最新 `main` 开新分支；现在先做第二、三节的清单/契约/样例。若确需提前开发，只能基于 PR #1 分支临时叠加并在合并前 rebase，不把 #1 提交混入新 PR。
5. **测试门禁**：Windows 运行、兼容 macOS；`pnpm build` + `pnpm test:all` 测试不绿不合并。功能分支不提前改版本号/`CHANGELOG`/新增 `HANDOVER_vX.Y.md`；合并回 `main` 时再顺延版本、写交接、打 tag。
6. **合并前还要满足**：PR #1 合并；A 侧 45 项 Windows 失败与 `teamTodoStore.ts` 处理完（A）；B 的 Python 生成器 5F+9E 处理完（B）。这些是合并条件，不是「B 不能开始做」的条件。

## 二、现在就能做（不等 PR #1 合并；不碰 A 文件/共享底座）

| 编号 | 事项 | 交付物 | 边界/依赖 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| NOW-1 | 模块 6 旧能力迁移对照 | 从本地 v0.172 已验证快照（`lianyue-lawyer-workbench-main/versions/v0.172-20261215224419.zip`）对照远端 `routes/caseAnalysis.ts` 等，逐项列出：抽取六段管线、画像候选「待确认」UI、证据目录规则、刑事阅卷 pause、旧测试夹具 | 只读快照；连越 OCR 不迁移，OCR 维持 PRO 4000；不碰 A 文件；不复制未验证工作目录 | 清单含文件/接口/新表/测试/依赖，可直接拆 PR |
| NOW-2 | 模块 6 事实底座 M6.0 契约草案 | `case_facts` / `case_fact_extraction_runs` / `case_fact_audit` SQL DDL 提案、共享类型 `types/facts.ts` 草案、`routes/facts.ts` 路由与 API 字段、逐字引用校验/冲突分组/审计/状态机/幂等设计 | 不直接写 `db.ts`；新表走 A 的 B1 迁移基座，A 先确认命名/迁移方式 | A 可据此排 B1 与接口确认；后续 M6.1–M6.4 直接落地 |
| NOW-3 | 模块 4 决策材料 | D-D3 方案对比（「审查意见表 + 清洁修订版 DOCX」vs「真修订痕迹」）、D-D4「临时项目转正规则」提案；`contract_reviews` / `temp_projects` 数据模型草案 | 等用户/律师拍板；临时项目绝不写正式 `cases` 表；新表待 B1 | 一页可决策文档；拍板后可直接进入实现 |
| NOW-4 | 模块 7 格式样板需求单 | 律师函、财产保全申请书、延期/异议/情况说明等所需字段、格式要素、来源要求；与模块 6 核验事实、模块 5 律师名册的读取关系 | 等 D-D6 律师样板；不编造业务字段；不擅自做模板 | 律师确认的样板/字段清单 |
| NOW-5 | 模块 5/C1 收尾预备 | ①模板生成留痕从案内 JSON 迁 SQLite 的 DDL/接口兼容草案（`template_generations` 等，等 B1）；②C1 其余调用点的 A 侧切换说明（`caseNumberIndex.ts`、`intakeEngine.ts`、`routes/intake.ts`、`wechatChannel/*` 的 preview 策略、API、测试样例）；③Python 生成器 5F+9E 的执行表环境方案（`@oai/artifact-tool` / `EXECUTION_NODE_BINARY`：补测试环境或显式平台 skip） | 只写说明与草案，不代改 A 侧调用点；生成器测试属 B 模块 5 可后续单独修 | A 可直接接手；生成器测试方案可执行 |
| NOW-6 | 合成测试夹具与回归样例 | 模块 6/4/7 的虚构合成样例（不真实案卷）、测试计划、真实样例的 D-D5 本机回归清单 | 严禁真实案卷/隐私入库；只在仓库放合成 fixture | 后续 PR 可直接引用 |
| NOW-7 | 交接与接口文档 | 维护本清单、更新 `HANDOVER_WIN_TEST_COMPAT_2026-12-17.md`、PR 描述模板、A-B 接口台账（共享文件/表/API/负责人/确认人） | 文档类；不写版本号发布交接 | 新会话与 A 可直接接手 |

> 说明：第二节能做的是清单、契约、演练与样例，不是把新功能代码堆到现有 PR #1 分支上。PR #1 未合并期间，B 的代码型新分支原则上等到最新 `main` 可用后再开。

## 三、PR #1 合并后即可开发（B 自己的分支，无需等 A 的 B1 或 A 路由切换）

| 顺序 | 建议分支 | 内容 | 前置 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `fix/win-test-compat` | 把已推送的 Windows 修复分支 rebase 到最新 `main`，开 PR；逐项列出生产端/测试端改动；请 A 复核共享文件 `docParser.ts` | PR #1 合并 | 分支 PR 可 review；B 侧测试 0 fail；A 侧 45 项与门禁状态在 PR 中如实记录 |
| 2 | `fix/mod5-vendor-tests-win`（名称可定） | Python 生成器 5F+9E：确认 `test_execution_application` 是补 `@oai/artifact-tool` / `EXECUTION_NODE_BINARY` 环境还是显式平台 skip；不删测试、不改断言 | PR #1 合并；B 模块 5 | Python 生成器 Windows 全绿或明确平台跳过；方案写清 |
| 3 | `feat/mod6-evidence-rules` | 证据目录规则增强：对齐 `skills/evidence-list/SKILL.md`，把 `routes/caseAnalysis.ts` 导出段内联逻辑接入 `evidenceListRules.ts`；纯 B 模块 6，无新表 | PR #1 合并；当前证据规则基线 | 与 skill 同规则；测试覆盖；不碰 A 路由 |
| 4 | `feat/mod6-extraction-core` | 抽取六段管线中不落表的纯逻辑/服务层：关键材料/关键页切窗、规则先行、`quoteVerify`、冲突分组、幂等/增量/降级（无文本页标 `needs_ocr`）先按纯函数+合成夹具实现；**接新表/API 部分放后续 PR** | PR #1 合并；按 PRO 4000 路线；B1 未就绪也能先做纯逻辑与测试 | 单测通过；不引入连越 OCR；预览/登记仍零 OCR/视觉 |
| 5 | `feat/mod6-profile-candidate-ui` | 画像候选「待确认」UI/组件（独立组件 + mock 数据 + 单元测试）；接入案件工作区与 API 等 B1 表就绪后再做 | PR #1 合并；前端公共入口改动先对齐 A | 独立组件测试通过；不整包覆盖远端前端结构 |
| 6 | `feat/mod6-criminal-review-pause`（可选） | 先确认远端是否仍需刑事阅卷暂停/恢复补全；需要则补 B 模块 6 路由/服务/测试 | PR #1 合并；先确认需求 | 需求确认后才做；不碰 A 文件 |
| 7 | `feat/mod5-c1-leftovers` | 模块 5/C1 收尾中不依赖 B1 的部分：真实浏览器验收（部署后）、模板缺口确认后的模板补制（等 P0-5 确认）、C1 说明文档；留痕迁表等 B1 | PR #1 合并；部署环境；P0-5 确认 | 字段级错误真机走查；旧调用点与 A 协同收口 |

模块 4/7 在 D-D3/D-D4/D-D6 决策/样板未定前不擅自做业务实现；拍板后按第四节接 B1 表模型推进。

## 四、必须等 A 接口 / B1 的 B 工作

- **模块 6 事实底座 M6.1–M6.4**：`case_facts` / `case_fact_extraction_runs` / `case_fact_audit` 建表与 API、抽取管线接表、事实底稿 UI、与庭前准备/证据目录衔接、真实样例回归（本机）——等 A 的 B1 规范化迁移基座与共享类型/路由 seam 对齐。
- **模块 6 画像候选入库/API**：`case_profile_candidates` 表/API 与案件工作区接入——等 B1；UI 可先独立做（第三节第 5 项）。
- **模块 4 合同审查**：`contract_reviews` / `temp_projects` 新表、与 `cases` 隔离、转正流程——等 D-D3/D-D4 拍板 + B1。
- **模块 7 文字起草**：`0005_drafting.sql` / 新表、基于已核验事实的起草流程——等 D-D6 样板 + 模块 6 事实底座 + B1。
- **共享类型/API seam**：`packages/shared`、`apps/web/src/api.ts` 等改动与 A 对齐后再合入。
- **A 路由的 C1 剩余调用点**：A 负责切换；B 提供 `documentAccess` 说明/测试样例，不代改。
- **Windows 门禁 A 侧部分**：A 负责 22 个测试文件与 `teamTodoStore.ts`；B 牵头做清单/验证/推动，不擅自代改。

## 五、必须等决定 / 律师 / owner 的

- **D-D3**（合同审查 MVP：审查意见表 + 清洁修订 DOCX，还是必须真修订痕迹）与 **D-D4**（临时项目转正规则）——用户/律师。
- **D-D6**（律师函、财产保全申请书、延期/异议/情况说明的格式样板）——律师。
- **P0-5 模板缺口**（风险告知书、电子送达地址确认书、常法配套材料等）——律师/用户确认后才制作。
- **Windows PDF 渲染器提供方式**：poppler（`runtime/poppler/bin` / `PDFTOPPM_BIN` / `PATH`）还是 Python PyMuPDF——owner/用户决定；在此之前 2 项 `evidence` 测试显式 skip，Windows 扫描 PDF 视觉解析不可用。
- **B1 迁移基座排期/接口**：A 提供；B 等接口后接新表。
- **PR #1 review 与合并**：A/owner。

## 六、推荐执行顺序

1. **现在**：按第二节做 NOW-1～NOW-7 的准备（盘点、契约草案、决策材料、样例、接口说明）；不碰 A 文件，不在 PR #1 分支堆新功能。
2. **PR #1 合并后**：B rebase `fix/win-test-compat` 并开 PR；处理 Python 生成器 5F+9E；开始 `feat/mod6-evidence-rules`、`feat/mod6-extraction-core` 等 B-only 分支。此时 A 可并行修 A 侧 45 项与提供 B1。
3. **Windows 门禁全绿后**：B 合入上述 PR；继续模块 6 旧能力剩余项。
4. **A 的 B1 就绪后**：B 做模块 6 事实底座（先 M6.0 契约 PR，再 M6.1–M6.4）与画像候选接表。
5. **决策/样板就绪后**：模块 4（`feat/mod4-contract-review`）、模块 7（`feat/mod7-drafting`）按决策推进。

## 七、每个 B 分支的对接动作

1. PR #1 合并后，从最新 `main` 开 `feat/*`/`fix/*`；不直接改 `main`、不 force push。
2. PR 描述写清：改动文件（B 侧/共享/A 侧）、接口与数据结构变化、涉及共享文件及确认人、前置依赖、Windows 测试结果与 macOS 兼容声明。
3. 只改模块 4/5/6/7；共享文件按最小增量并先对齐；`db.ts` 只末尾追加、`types.ts` 分区追加、`api.ts` 只聚合导出。
4. 测试 Windows 运行、保持 macOS 兼容；与基线失败逐项对比，不新增失败。
5. 合并回 `main` 时才顺延版本号、写 `HANDOVER_vX.Y.md`、更新 `CHANGELOG.md`/`README.md`/索引并打 annotated tag。
6. 与 A 的协调直接走微信/PR/共享接口清单，不向用户询问模块归属；A 侧文件由 A 改，共享底座先对齐。

## 七点五、2026-12-17 进展（NOW-1～NOW-7 准备已完成）

本轮已按第二节完成 B 侧可先行准备，交付物集中在 [`b-side-v0.131/`](b-side-v0.131/NOW-7_INTERFACE_LEDGER.md)：

- NOW-1 模块 6 迁移对照：[`NOW-1_MODULE6_MIGRATION_MAP.md`](b-side-v0.131/NOW-1_MODULE6_MIGRATION_MAP.md)
- NOW-2 事实底座 M6.0 契约草案：[`NOW-2_M6_FACTS_CONTRACT_DRAFT.md`](b-side-v0.131/NOW-2_M6_FACTS_CONTRACT_DRAFT.md)（附 `case_facts_0003.draft.sql`、`facts_types.draft.ts`）
- NOW-3 模块 4 决策材料：[`NOW-3_MODULE4_DECISION_MATERIAL.md`](b-side-v0.131/NOW-3_MODULE4_DECISION_MATERIAL.md)
- NOW-4 模块 7 需求单：[`NOW-4_MODULE7_TEMPLATE_REQUIREMENTS.md`](b-side-v0.131/NOW-4_MODULE7_TEMPLATE_REQUIREMENTS.md)
- NOW-5 模块 5/C1 收尾预备：[`NOW-5_MODULE5_C1_LEFTOVERS_PREP.md`](b-side-v0.131/NOW-5_MODULE5_C1_LEFTOVERS_PREP.md)
- NOW-6 合成夹具：[`NOW-6_SYNTHETIC_FIXTURES.md`](b-side-v0.131/NOW-6_SYNTHETIC_FIXTURES.md) + `fixtures/`
- NOW-7 接口台账/PR 模板：[`NOW-7_INTERFACE_LEDGER.md`](b-side-v0.131/NOW-7_INTERFACE_LEDGER.md)

上述均为文档/契约/合成夹具，无生产代码改动；PR #1 仍未合并，版本号/标签未动。待 A 确认 B1 编号与 seam、用户/律师拍板 D-D3/D-D4/D-D6 后按第三节开分支。

## 八、依赖与参考

- [HANDOVER_WIN_TEST_COMPAT_2026-12-17.md](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)：Windows 兼容修复现状、A 侧 45 项清单、环境坑。
- [HANDOVER_v0.131.md](HANDOVER_v0.131.md) / [REMAINING_WORK_v0.131.md](REMAINING_WORK_v0.131.md)：v0.131 迁移与完整待办总表。
- [docs/architecture/modules.md](../architecture/modules.md)：8+1 模块分工与跨模块数据契约。
- [docs/TEAM_COLLAB_GUIDE.md](../TEAM_COLLAB_GUIDE.md)：双人协作流程与防炸红线。
- 本机工作区对齐单（未入库）：`E:/ds workstation/station 1/B-A_interface_alignment_v0.131.md`。