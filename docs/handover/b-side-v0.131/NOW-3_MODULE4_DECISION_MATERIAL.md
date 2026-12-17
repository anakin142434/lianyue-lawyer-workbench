# NOW-3 模块 4 合同审查决策材料（D-D3 / D-D4）（v0.131）

- **日期**：2026-12-17
- **性质**：B 侧先行决策材料（不实现业务代码、不建表；等用户/律师拍板 + A 的 B1）。
- **依据**：`docs/architecture/modules.md` 模块 4 契约、v0.172 快照 `PLAN_MEMBER_B_CONSTRUCTION_v0.171.md` 4.4、`PLAN_GITHUB_COLLAB_AND_B0_REVIEW_v0.172.md` 2.4。
- **红线**：合同审查/审核/审阅/修订/修改一律归 `retainer`，不计入 `non_litigation`；临时项目绝不直接写入正式 `cases` 表；删除/覆盖/转正类动作必须二次确认；审查全程预览/登记不触发 OCR/视觉。

## 一、D-D3：MVP 交付形态（审查意见表 + 清洁修订版 DOCX vs 真修订痕迹）

### 方案 A：审查意见表 DOCX + 清洁修订版 DOCX（推荐先做）
- **交付物**：
  1. 《合同审查意见表》DOCX：逐条列出 序号 / 条款/页码 / 原文引句（逐字校验通过）/ 风险等级 / 风险说明 / 修改建议 / 规则或模型依据；未确认项不进入终稿；
  2. 清洁修订版合同 DOCX：按已确认意见直接改好的干净版本（保留原合同原件不变，输出唯一命名、不覆盖历史）；
  3. 右栏 SuperDoc 可继续微调并保存（C1 统一保存入口：`expectedSha` 409 + 备份 + 索引刷新）。
- **优点**：实现确定性高；Word/WPS/SuperDoc 兼容风险低；律师可直接用意见表与客户沟通；MVP 周期短。
- **缺点**：修订版不是带批注/修订痕迹的原稿，对手方看不到「改了哪里」；需要在意见表中靠条款/原文引用定位。
- **大致工作量**：M4.3 输出与 SuperDoc 约 3–4 人日（含测试）。

### 方案 B：真修订痕迹（OOXML `w:ins` / `w:del` / comments）
- **交付物**：原合同 DOCX 上带修订痕迹/批注的输出（`w:ins`、`w:del`、comments），律师可在 Word 中逐条接受/拒绝。
- **优点**：贴近律师与对手方谈判习惯；原稿与改动关系直观。
- **缺点/风险**：OOXML 生成与三方（Word/WPS/SuperDoc）回读兼容成本高；SuperDoc 编辑/保存后的修订保真需要专项验收；测试成本高；M4.3 周期明显变长。
- **建议**：作为 M4.3 后半段增强；在 Word/WPS/SuperDoc 三方回读验收通过前，不作为 MVP 合并前置条件。

### 方案 C：先 A 后 B（推荐）
- M4.1–M4.3 先按 A 交付；B 作为独立增强 PR/里程碑，不与 MVP 一起卡合并；
- 若律师明确「必须真修订痕迹才能用」，则需在 M4.3 前把 B 纳入范围并预留兼容性验收时间。

### 待拍板（请勾选）
- [ ] 采用方案 C：MVP 先「意见表 + 清洁修订版」，真修订痕迹后置（推荐）
- [ ] 采用方案 A：仅做意见表 + 清洁修订版，真修订痕迹不做
- [ ] 采用方案 B：MVP 必须包含真修订痕迹（请同时确认 Word/WPS/SuperDoc 兼容验收口径）

拍板影响：M4.1（域/入口）与 M4.2（审查问题单）不受影响可先做；D-D3 决定 M4.3 的实现范围与验收标准。

## 二、D-D4：临时项目转正规则

### 现状与约束
- 未委托客户的合同审查以「临时项目」存在，**不得写入 `cases` 表**；
- 转正必须用户主动触发 + 二次确认 + 留痕；
- 合同审查分类始终是 `retainer`（转正后如建常顾容器也是 `retainer`，不计入非诉专项）。

### 方案选项
| 选项 | 转正目标 | 说明 |
| :--- | :--- | :--- |
| 1 | 关联已有常顾/正式案件 | 仅建立逻辑关联，不新建案件、不移动原件；适合客户已有容器 |
| 2 | 新建常顾容器 | 走标准建案流程创建 `businessCategory='retainer'` 的常顾容器（需二次确认） |
| 3 | 二选一（推荐） | 转正确认弹窗让律师选择「关联已有常顾/案件」或「新建常顾容器」；默认选中「新建常顾容器」 |

### 推荐规则（选项 3）
1. 触发：仅在法规要求的「一键转正」按钮或同等明确用户操作下进入，禁止自动转正；
2. 二次确认：弹窗明确展示目标容器、将复制的文件清单、会新建/关联什么；用户确认后才执行；
3. 文件处理：原件留存在临时项目（不删除、不移动）；需要入卷的文件**原子复制**到目标允许目录，唯一命名不覆盖；
4. 审计：写 `contract_review_events`（及/或 `temp_projects` 审计字段）记录转正人/时间/目标容器/复制清单/operationId；
5. 幂等：同一临时项目重复提交转正返回已有结果；已转正项目保留可查，不重复建案；
6. 分类：新建容器必须是 `businessCategory='retainer'`；不得建独立诉讼案件；不得计入 `non_litigation`；
7. 权限/失败：目标不存在、路径不安全、复制失败时整体回滚并明确报错，不留半截记录。

### 待拍板（请勾选）
- [ ] 采用选项 3：关联已有或新建常顾容器，二选一 + 二次确认（推荐）
- [ ] 仅允许「新建常顾容器」（转正即新建）
- [ ] 仅允许「关联已有常顾/案件」（不新建）
- [ ] 其他：__________

### 需律师/owner 确认的细节
- [ ] 是否允许转正为正式诉讼/仲裁案件（默认否，仅常顾容器）
- [ ] 转正后临时项目状态（`converted` 保留可查）与原合同审查记录是否继续可编辑（建议只读/保留历史）
- [ ] 默认目标：新建常顾容器还是优先关联已有（建议默认新建）

## 三、数据模型草案（`contract_reviews` / `temp_projects`）

> 说明：`docs/architecture/modules.md` 明确模块 4 建表 `contract_reviews`、`temp_projects`；快照施工方案 4.4 曾用 `contract_reviews.project_type='temporary'` 单表表达。本稿采用**两表并存 + 关联**，同时满足架构文档与隔离要求：临时项目容器独立，审查记录可挂在任一项目类型上。最终以 A 的 B1 迁移编号与 owner 确认为准。

### 3.1 `temp_projects`（临时项目容器，不写 `cases`）
| 字段 | 类型/约束 | 说明 |
| :--- | :--- | :--- |
| `id` | TEXT PK | |
| `title` | TEXT NOT NULL | 项目名/客户名 |
| `client_name` | TEXT NOT NULL DEFAULT '' | 客户名称 |
| `our_side` | TEXT | 我方立场（甲方/乙方/中立等） |
| `status` | TEXT NOT NULL DEFAULT 'active' | `active`/`converted`/`archived` |
| `converted_case_id` | TEXT | 转正后关联的常顾/案件 id（逻辑关联，不设级联删除） |
| `converted_at` | TEXT | |
| `created_by` / `created_at` / `updated_at` | TEXT | |
| `operation_id` | TEXT | 幂等 |

### 3.2 `contract_reviews`（审查记录）
| 字段 | 类型/约束 | 说明 |
| :--- | :--- | :--- |
| `id` | TEXT PK | |
| `title` | TEXT NOT NULL | 审查标题 |
| `project_type` | TEXT NOT NULL | `retainer`/`case`/`temporary`（关联已有常顾/正式案/临时项目） |
| `linked_case_id` | TEXT | 关联常顾/案件 id（仅逻辑关联，不级联删） |
| `temp_project_id` | TEXT | 关联 `temp_projects.id`（temporary 时必填） |
| `status` | TEXT NOT NULL DEFAULT 'draft' | `draft`/`reviewing`/`reviewed`/`exported`/`converted` |
| `client_name`、`our_side` | TEXT | |
| `created_by`/`created_at`/`updated_at`/`operation_id` | TEXT | |

### 3.3 子表（与快照施工方案一致）
- `contract_review_files`：`review_id`、`original_name`、`stored_path`（本机草稿根相对路径）、`sha256`、`byte_size`、`doc_type`、`page_count`、`parse_status`、`parse_method`、`parse_error`、`created_at`；
- `contract_review_findings`：`review_id`、`file_id`、`clause_ref`、`page`、`original_quote`、`quote_verified`、`issue_type`、`risk_level`、`suggestion`、`revised_text`、`basis`、`status`（candidate/confirmed/ignored）、`created_by`/`created_at`/`updated_at`/`operation_id`；
- `contract_review_outputs`：`review_id`、`kind`（`opinion_table`/`redline_clean`/`redline_tracked`）、`version`、`rel_path`、`sha256`、`template_version`、`rule_version`、`is_final`、`created_at`；
- `contract_review_events`（审计）：`review_id`、`action`、`actor`、`payload_json`、`created_at`（创建/关联/确认/忽略/生成输出/转正/删除等）。

### 3.4 存储边界
- 上传件与草稿放本机非同步目录 `<CASE_STORAGE_ROOT>/_contract_review_drafts/<reviewId>/`；不进入案件扫描、不进坚果云；
- 需 A 在 `localCaseScanner`/排除规则侧排除 `_contract_review_drafts`（B 不直接改 A 扫描器，列入 NOW-7 接口台账）；
- 最终交付 Word 仅在律师确认后写入关联常顾/案件允许目录（原子复制、唯一命名、不覆盖、登记走 C1 `register`）；
- 原文件只读保存并记录 sha256；历史输出保留版本，不覆盖。

## 四、实现分期与决策依赖（简述）

| 阶段 | 内容 | 依赖 |
| :--- | :--- | :--- |
| M4.1 | 域与入口、临时项目/审查记录 CRUD、上传与文件去重、预览（C1 不 OCR） | D-D4 影响转正细节；D-D3 不影响；B1 表 |
| M4.2 | 审查规则 + 模型辅助 + 逐字引文校验 + 问题单确认状态机 | 无 D-D3 依赖；模型依赖现有隐私开关 |
| M4.3 | 意见表 + 清洁修订 DOCX（+ 可选真修订痕迹）+ SuperDoc | **D-D3 拍板**；C1 保存入口 |
| M4.4 | 临时项目转正、审计、幂等、验收 `cases` 零新增 | **D-D4 拍板** |

## 五、验收要点（拍板后直接转测试）

- 临时项目创建/审查/输出全流程 `cases` 表零新增；转正显式确认后才新增/关联；
- 每条 finding 有可定位 `clause_ref/page/original_quote`；引文未通过逐字校验不得采纳，未确认项不进入终稿；
- 原文件 sha256 不变；输出唯一命名不覆盖历史；SuperDoc 保存有 409 与备份；
- 转正二次确认、复制不移动、审计与幂等；分类始终 `retainer`；
- 预览/上传/审查零 OCR/零视觉外呼（复用 C1 守卫测试模式）。

## 六、请拍板后回填

- D-D3：☐ C（推荐） ☐ A ☐ B；其他：__________
- D-D4：☐ 选项 3（推荐） ☐ 仅新建 ☐ 仅关联；其他：__________
- 审查规则初始清单：☐ 先用通用清单（缺失条款/付款/违约/解除/争议解决/保密/知识产权等）再由律师增补 ☐ 由律师直接提供清单
- 拍板人与日期：__________
