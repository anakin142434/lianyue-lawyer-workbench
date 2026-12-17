# HANDOVER — WorkBuddy 技能评估与 B 模块对应筛选（2026-12-17，非发布版）

> 本文件记录“哪些 WorkBuddy 技能可迁移、哪些不对应 B 模块”的评估结论；不包含实际安装（安装见 `HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md`）。

## 一、背景与范围

- 用户要求评估 WorkBuddy 侧技能，并强调**只迁移与 B 方向具体模块对应的技能，不要全部复制**。
- 评估范围：`C:\Users\52913\.workbuddy\skills` 下 34 个用户技能目录（33 个有 `SKILL.md`），与 `C:\Users\52913\.dsh\skills` 现有技能逐一对比；另检索已安装插件缓存 328 个 `SKILL.md` 的模块 5/7 关键词。
- B 模块口径：模块 4 合同审查、模块 5 程序性材料生成、模块 6 案卷梳理、模块 7 部分法律文书起草（另有 B 方 C1 文档链边界）。

## 二、评估结论

| B 模块 | WorkBuddy 对口技能 | 结论 |
| :--- | :--- | :--- |
| 模块 4 合同审查 | `contract-review-3.4.1`（name `contract-review`） | **直接对口，建议并已迁移**；21 类规则、14 类合同档案、风险报告、修订计划、`docx_redliner` 修订/批注、WPS 兼容、版本比较、标准条款库 |
| 模块 5 程序性材料生成 | 未发现 | 用户技能与已安装插件缓存中均无委托手续/委托合同/授权委托书/所函/会见信/风险告知/律师名册生成类对口技能；内置 `generate-fillable-contract-html` 为平台绑定 HTML→DOCX 待填模板，不适用 |
| 模块 6 案卷梳理 | `build-evidence-bundle` 19.0.1（证据清单/证据卷） | **对口证据目录/证据卷方向，已迁移**；另有 `susonggongfang-1.0.1`（庭前攻防六步）仅与模块 6 庭前准备长期方向部分相关，列入观察、未迁；`legal-case-fact-suite` 已在 DSH 同版本（1.30.0），无需搬 |
| 模块 7 部分法律文书起草 | 未发现 | 未发现覆盖律师函/财产保全申请书/延期审理申请书/异议/情况说明的技能；`legal-writing` 已在 DSH（3.4.4，更新于 WorkBuddy 3.4.3），只提供通用版式基线；`ershengaipan`/`zaishengaipan`/`jianchajiandu` 产出上诉状/再审申请书/监督申请书，不属当前模块 7 清单 |

### 未迁移的其他技能（及原因）

- `ershengaipan-1.49.0`（二审）、`zaishengaipan-1.4.9`（再审）、`jianchajiandu-1.8.4`（检察监督）：独立程序分析/文书技能，不对应 B 当前模块；未迁。
- `susonggongfang-1.0.1`：与模块 6 庭前准备仅部分相关，且不在 NOW-1/M6.1–M6.4 首批范围；观察。
- `law-firm-bid`、`lexos-project`、`sigma-legal-bid-workflow`：投标/知识管理，不对应 B 模块；未迁。
- `delivery-no-pseudoblock`、`director`、`agency-agents`、`darwin-skill`、`claude-runner`：通用行为/路由/优化或 WorkBuddy 平台绑定，未迁。
- `legal-book-ocr-team`（内嵌 `mineru-ocr`）：无根 `SKILL.md`、CodeBuddy 插件结构，且 OCR 路线已有既定口径；未迁。
- `invoice-ledger-db`：个人发票工作流，不属 B 模块；WorkBuddy 版本 3.41.33 比 DSH 3.32.1 新，若个人需用只可单独同步**代码**，严禁拷 `imap-credential.json`、`license.json`、`_原票` 等运行数据。
- 同名/同源技能（case-analysis、civil-judgment-writing、paddle-ocr、legal-case-fact-suite、full-cycle-labor-dispute、legal-writing、gzh-studio、housing-leasing-case-suite-competition、mqc-litigation-visual-redraw、skill-crafting、enterprise-legal-risk-advisor）DSH 已同版或更新，无需覆盖。

## 三、决策与遗留

- 用户同意：只按模块 4/6 迁移 `contract-review-3.4.1` 与 `build-evidence-bundle` 两个技能；其余不迁。
- `contract-review` 的 D-D3 注意：可生成审查修订版（批注+真实修订痕迹）和审查清洁版（去批注但保留修订痕迹）；**未发现接受全部修订后的无痕迹终稿**，D-D3 仍待律师拍板。
- 下一步：实际安装与自检见 `HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md`。
