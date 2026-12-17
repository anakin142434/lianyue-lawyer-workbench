# NOW-7 交接与接口台账（v0.131 · 2026-12-17）

- **用途**：B 侧 PR、A/B 接口对齐与新会话接手的一页总账；更新本目录任何文档时同步更新本表。
- **当前基线**：分支 `fix/win-test-compat`（基于 PR #1 `feat/b0-docchain-module5` @ `3ef0ce6`），`main` 未改（`3479e61`，v0.130）；PR #1 **open、尚无 review**；本分支已推送 `f938688`（生产端 Windows 兼容）、`e948789`（B 侧测试兼容）、`b35be4b`（交接与工作清单），本轮为文档/契约/夹具提交（不占版本号、不打 tag）。
- **分工**：B 模块 4/5/6/7；A 模块 1/2/3/8；Layer 0 共享底座「变更先对齐」；同一时间一个模块只一人改；A 提供 B1 迁移基座与 seam。
- **门禁口径**：Windows 运行、macOS 兼容；`pnpm build` + `pnpm test:all` 不绿不合并；B 侧当前 15 文件 100 tests / 98 pass / 0 fail / 2 skipped；全量服务端 535/488/45/2，剩余 45 项全在 A/共享的 22 个测试文件；Python 生成器 25 tests / 5F+9E（`@oai/artifact-tool` 环境，见 NOW-5）。

## 一、B 侧先行工作清单状态（NOW-1 ~ NOW-7）

| 编号 | 事项 | 交付物（本目录） | 状态 | 后续动作 |
| :--- | :--- | :--- | :--- | :--- |
| NOW-1 | 模块 6 旧能力迁移对照 | [`NOW-1_MODULE6_MIGRATION_MAP.md`](NOW-1_MODULE6_MIGRATION_MAP.md) | ✅ 完成盘点 | PR #1 合并后按拆分开工 |
| NOW-2 | 模块 6 事实底座 M6.0 契约草案 | [`NOW-2_M6_FACTS_CONTRACT_DRAFT.md`](NOW-2_M6_FACTS_CONTRACT_DRAFT.md)、[`case_facts_0003.draft.sql`](case_facts_0003.draft.sql)、[`facts_types.draft.ts`](facts_types.draft.ts) | ✅ 草案完成，待 A 确认编号/seam | A 回复后进契约 PR |
| NOW-3 | 模块 4 决策材料 | [`NOW-3_MODULE4_DECISION_MATERIAL.md`](NOW-3_MODULE4_DECISION_MATERIAL.md) | ✅ 待用户/律师拍板 | D-D3/D-D4 拍板后进 M4 |
| NOW-4 | 模块 7 格式样板需求单 | [`NOW-4_MODULE7_TEMPLATE_REQUIREMENTS.md`](NOW-4_MODULE7_TEMPLATE_REQUIREMENTS.md) | ✅ 待律师提供样板/确认字段 | D-D6 后进 M7 |
| NOW-5 | 模块 5/C1 收尾预备 | [`NOW-5_MODULE5_C1_LEFTOVERS_PREP.md`](NOW-5_MODULE5_C1_LEFTOVERS_PREP.md) | ✅ 方案与现状清单完成 | B1 后做留痕迁表；A 切 C1 调用点；owner 定 artifact-tool |
| NOW-6 | 合成夹具与回归样例 | [`NOW-6_SYNTHETIC_FIXTURES.md`](NOW-6_SYNTHETIC_FIXTURES.md) + `fixtures/` | ✅ 合成夹具完成 | 各功能 PR 引用/迁移到 tests/fixtures |
| NOW-7 | 交接与接口台账 | 本文档 | ✅ 本轮更新 | 每次 PR 后更新 |

## 二、共享底座文件台账（B 的计划改动与实际状态）

| 文件 | 归属/确认人 | B 计划/已有改动 | 状态 |
| :--- | :--- | :--- | :--- |
| `apps/server/src/db.ts` | A（B1 基座）；B 不改旧表 | 模块 6/4/7 新表走编号 SQL；B 不直接改此文件 | 等待 B1 |
| `apps/server/migrations/` | A（基座）；B 新增编号 SQL | 0002 模板留痕（NOW-5）、0003 case_facts（NOW-2）、0004 contract_review（NOW-3）、0005 drafting（NOW-4）提案；编号待 A 确认 | 草案/待确认 |
| `apps/server/src/routes/system.ts` | A / 共享 | 本轮无改动；C1 已由 B0 接 `reparsePreview` | 保持 |
| `apps/server/src/docParser.ts` | 共享（A 复核） | 窗口兼容修复 `f938688` 已在本分支（PDF 渲染器探测/策略/观察钩子）；需 A 在 Windows PR 复核 | 待 A 复核 |
| `apps/server/src/documentAccess.ts` | 共享（A 复核） | B0 已建四策略；模块 6 抽取复用 `parseDocumentForUse('preview')` | 保持 |
| `packages/shared/src/types.ts` | 共享（分区追加） | 新增事实/合同审查/起草类型待接 A 的域拆分/seam（NOW-2 草案） | 等待 A seam |
| `packages/shared/src/extraction.ts`、`docKind.ts` | 共享（模块 6 用） | NOW-1 计划新增；需 A 确认导出位置 | 待 PR |
| `packages/shared/src/caseNumber.ts` | 共享 | B0 已合入；与快照一致 | 已就绪 |
| `apps/web/src/api.ts` / `apps/web/src/api/*` | 共享（A 聚合，B 域文件） | 新增 `api/facts.ts`（待 seam）；`api/caseAnalysis.ts` 可加候选/事实方法 | 等待/按 PR |
| `apps/web/src/App.tsx`、`TopBar.tsx` 等公共入口 | A / 共享 | 模块 4 顶栏入口、事实底稿入口需对齐（新增 `viewMode` 等最小接线） | 待对齐 |
| `apps/server/src/routes/caseAnalysis.ts` | B（模块 6） | 模块 6 路由统一在此；候选/证据规则/暂停改动落此文件 | B 写域 |
| `apps/server/src/routes/facts.ts`、`contractReview.ts`、`drafting.ts` | B（模块 6/4/7） | `facts.ts` 待 A 预建 seam；`contractReview.ts`/`drafting.ts` 现有空壳由 B 填 | 待 B1/seam/决策 |
| `apps/server/src/index.ts` | A / 共享 | 路由注册；B 不直接改，按 A seam | 等待 seam |
| `apps/server/src/localCaseScanner.ts`（及排除规则） | A（模块 2） | 需排除 `_contract_review_drafts`（NOW-3） | 待 A 确认 |
| `apps/server/src/evidenceListRules.ts`（新） | B（模块 6） | NOW-1 证据规则迁移 | 待 PR |
| `apps/server/src/profileCandidates.ts`（新） | B（模块 6） | NOW-1 候选服务 | 等 B1 |
| `apps/server/src/extraction/*`（新） | B（模块 6） | NOW-1 纯逻辑 | PR #1 合并后 |

## 三、表 / 接口 / 共享类型台账

| 对象 | 类型 | 模块/归属 | 文档 | 前置 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `template_generation_records` | 新表 | 5 / B | NOW-5 | B1；A 确认编号(0002?) | 草案 |
| `case_profile_candidates` | 新表 | 6 / B | NOW-1 | B1；A 确认编号 | 等 B1（快照 DDL 已列） |
| `case_facts`、`case_fact_extraction_runs`、`case_fact_audit` | 新表 | 6 / B | NOW-2 | B1；A 确认编号(0003?) | 草案 |
| `temp_projects`、`contract_reviews` 及子表/事件表 | 新表 | 4 / B | NOW-3 | D-D3/D-D4 + B1 | 草案 |
| `drafting_documents`、`drafting_events` | 新表 | 7 / B | v0.172 方案 / NOW-4 | D-D6 + 模块 6 + B1 | 草案 |
| `GET/POST /api/cases/:caseId/profile-candidates*` | API | 6 / B | NOW-1 | B1 | 待 PR |
| `GET/POST/PATCH /api/cases/:caseId/facts*`、`/api/facts/:id/*` | API | 6 / B | NOW-2 | 路由 seam + B1 | 契约草案 |
| `POST /api/cases/:caseId/export/evidence-list` | 改造 | 6 / B | NOW-1 | 无 | 待 PR |
| `POST /api/cases/:caseId/criminal-review/pause` | 新增（可选） | 6 / B | NOW-1 | 需求确认 | 待定 |
| `GET /api/retainer-templates`、`GET /api/cases/:caseId/template-generations`、`POST /api/cases/:caseId/retainer/validate` | 已有 | 5 / B | v0.131 交接 | — | 已实现；留痕换表兼容见 NOW-5 |
| `packages/shared` 事实/合同审查/起草类型 | 共享类型 | 6/4/7 | NOW-2/NOW-3/NOW-4 | A seam | 草案 |

## 四、A 侧待办 / 待确认（B 不代改）

1. PR #1 review 与合并（A/owner）；
2. A 侧 22 个测试文件 + `teamTodoStore.ts` 的 Windows 兼容修复（按 GitHub 分工归 A；如授权 B 代改由 A/B 直接约定）；
3. `docParser.ts` 在 Windows 修复 PR 中复核；
4. B1 迁移基座（编号/执行器/目录/回滚/dry-run）及预留编号确认；
5. seam：`routes/facts.ts`、`types/facts.ts`（及 contractReview/drafting）、`web/src/api/{facts,contractReview,drafting}.ts`、`index.ts` 注册；
6. C1 其余调用点切换：`caseNumberIndex.ts`、`intakeEngine.ts`、`routes/intake.ts`、`wechatChannel/{documentIntake,fileSummary}.ts`（NOW-5 第二节，A 侧）；
7. `localCaseScanner`/排除规则排除 `_contract_review_drafts`；
8. 共享文件改动复核：`docxExporter.ts`（证据清单类型扩展）、`documentAccess.ts`、`packages/shared` 新增导出等。

## 五、待用户 / 律师 / owner 决定

| 编号 | 事项 | 材料 | 状态 |
| :--- | :--- | :--- | :--- |
| PR #1 | review/合并 | HANDOVER_WIN_TEST_COMPAT_2026-12-17.md | open、无 review |
| D-D3 | 合同审查 MVP 是否要真修订痕迹 | NOW-3 第一节 | 待拍板 |
| D-D4 | 临时项目转正规则 | NOW-3 第二节 | 待拍板 |
| D-D6 | 模块 7 格式样板/字段清单 | NOW-4 | 待律师 |
| P0-5 | 模板缺口是否补制 | REMAINING_WORK_v0.131.md | 待确认；本轮未制作 |
| Windows PDF 渲染器 | poppler 还是 PyMuPDF | HANDOVER_WIN_TEST_COMPAT | 待决定；2 项 evidence 渲染测试显式 skip |
| `@oai/artifact-tool` | 补测试环境还是能力跳过 | NOW-5 第三节 | 待 owner/律师确认包许可与获取方式 |
| 刑事阅卷 pause | 远端是否仍需要 | NOW-1 2.4 | 待确认 |

## 六、PR 描述模板（每次 B 分支复制使用）

```markdown
### 变更范围（只勾 B 侧模块 4/5/6/7）
- 模块：___；分支：___；基于：___
- 改动文件：B 侧：__；共享：__（确认人：__）；A 侧：无（如必须，先对齐）
### 接口 / 数据结构变化
- 新表/迁移：__（编号：__；已获 A 确认：是/否）
- 新增/变更 API：__
- 共享类型/前端 API seam：__
### 前置依赖
- PR #1 合并：是/否；B1 基座：是/否；seam：__；决策：D-D3/D-D4/D-D6（是/否/不涉及）
### 测试与门禁
- `pnpm build`：__；`pnpm test:all`：__；新增/修改测试：__
- Windows：__ pass / __ fail / __ skipped；macOS 兼容声明：__
- 与基线失败对比（不新增失败）：__
### 真实数据与安全
- 是否动真实库/真实案卷：否（默认）；是否含密钥/大文件：否；
- 删除/覆盖/转正类动作二次确认：__；超级用户审批：__
### 风险与回滚
- 风险：__；回滚：回退代码/仅新增表不影响旧代码
### 待发布摘要（给 A）
- 变更要点、接口/表变化、测试结果、风险与回滚
```

## 七、维护约定

1. 每完成一个 NOW/PR/交接，更新本台账对应状态与本目录文档链接；
2. 版本号、tag、`CHANGELOG.md`/`README.md` 版本记录与 `HANDOVER_vX.Y.md` 仅在合并回 `main` 时由集成负责人收口；本分支不提前顺延；
3. 文档改动同样按 AGENTS 纪律及时提交并推送；不写入真实案卷/密钥；
4. 本目录与 `B_INDEPENDENT_WORKLIST_v0.131.md`、`HANDOVER_WIN_TEST_COMPAT_2026-12-17.md` 互为入口。
