# HANDOVER — B 侧先行准备 NOW-1～NOW-7（2026-12-17，非发布版）

> 工作交接（非版本发布）。新会话先读本目录其他分项交接与 `REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md`。

## 一、背景与目标

- 依据用户 2026-12-17 工作交接：PR #1（`feat/b0-docchain-module5`，v0.131）open 无 review；`fix/win-test-compat` 为当前 Windows 兼容工作分支；按 `B_INDEPENDENT_WORKLIST_v0.131.md` 的 NOW-1～NOW-7 在 PR #1 合并前先做 B 侧可先行准备。
- 边界：只读对照/文档/合成夹具；不改生产代码、不占版本号、不打 tag、不碰 A 侧模块 1/2/3/8 文件、不迁连越 OCR。

## 二、完成内容与文件

交付目录：`docs/handover/b-side-v0.131/`

| 项 | 文件 | 摘要 |
| :--- | :--- | :--- |
| NOW-1 | `NOW-1_MODULE6_MIGRATION_MAP.md` | 对照 v0.172 快照：模块 6 缺口（抽取六段管线、`profileCandidates`/`case_profile_candidates`、`evidenceListRules`、刑事阅卷 pause、共享 `extraction.ts`/`docKind.ts`）；远端已有 `document_pages.locator_type/start_line/end_line`，无候选表；给出 6 阶段迁移/PR 切分 |
| NOW-2 | `NOW-2_M6_FACTS_CONTRACT_DRAFT.md`、`case_facts_0003.draft.sql`、`facts_types.draft.ts` | 事实底座 M6.0 契约：`case_facts`/`case_fact_extraction_runs`/`case_fact_audit`、共享类型、API、状态机、引用校验/冲突/审计/幂等设计 |
| NOW-3 | `NOW-3_MODULE4_DECISION_MATERIAL.md` | D-D3（意见表+清洁修订 DOCX vs 真修订痕迹）、D-D4（临时项目转正规则）方案与待拍板项；`contract_reviews`/`temp_projects` 数据模型草案 |
| NOW-4 | `NOW-4_MODULE7_TEMPLATE_REQUIREMENTS.md` | D-D6 律师格式样板需求单（律师函/财产保全/延期/异议情况说明）；不编造模板/业务字段 |
| NOW-5 | `NOW-5_MODULE5_C1_LEFTOVERS_PREP.md` | 模板留痕 JSON→SQLite DDL/兼容方案；C1 其余解析调用点清单（A 侧切换建议）；Python 生成器 5F+9E 复现（缺 `@oai/artifact-tool`）与补环境/能力跳过方案 |
| NOW-6 | `NOW-6_SYNTHETIC_FIXTURES.md` + `fixtures/module4,5,6,7/*.json` | 5 个合成夹具（虚构数据），覆盖抽取、事实候选/冲突/幂等/过期、合同审查、文书起草、模板留痕兼容 |
| NOW-7 | `NOW-7_INTERFACE_LEDGER.md` | 共享文件/表/API 接口台账、待 A 确认项、待决定项、PR 描述模板、PR 路线图 |

同步更新：`B_INDEPENDENT_WORKLIST_v0.131.md`（新增 NOW 进展与链接）、`docs/handover/README.md`（入口链接）。

## 三、接口 / 数据 / 配置变化

- 无生产代码/数据库/API 改动；仅有文档与 `fixtures/` 合成 JSON（位于 docs 下，不影响测试 glob）。
- 本项给出的模块 6/4/7 表结构、API、共享类型均为**草案**，落地需 A 的 B1 迁移基座与 seam 确认；未直接改 `db.ts`。

## 四、验证记录

- 仅文档/合成夹具：未跑 `pnpm build`/`pnpm test:all`（无代码改动）。
- 5 个夹具 JSON 已用 bundled Node 校验 JSON 合法；无真实案卷/姓名/案号/密钥。
- 关键代码事实经当前分支 grep/读取核对（详见 NOW-1/2/5）。

## 五、遗留 / 下一步

- A：PR #1 review/合并；B1 迁移基座与编号（0002/0003/0004/0005）；类型/路由/API seam；A 侧 22 个 Windows 测试文件与 `teamTodoStore.ts`。
- 用户/律师：D-D3、D-D4、D-D6、P0-5 模板缺口；Windows PDF 渲染器方案；`@oai/artifact-tool` 测试环境。
- 本项提交：`22fe022`（NOW 文档/夹具）、`616de86`（清单/索引）；后续作业见本目录其他分项交接。
