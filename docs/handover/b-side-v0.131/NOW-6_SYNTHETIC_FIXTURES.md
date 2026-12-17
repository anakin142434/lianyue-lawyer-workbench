# NOW-6 合成测试夹具与回归样例（v0.131）

- **日期**：2026-12-17
- **性质**：B 侧先行合成夹具（全部虚构，不含真实案卷/真实当事人/真实案号/密钥）；供后续 PR 直接引用或复制到测试目录。
- **位置**：本目录 `fixtures/`（放在 docs 下，避免在 PR #1 未合并前改动测试 glob 或影响现有测试；功能分支开工后可原样迁入 `apps/server/src/tests/fixtures/`）。
- **隐私红线**：只用「示例/测试」命名；禁止把真实案卷、客户身份证号、银行账号、手机号、真实案号、密钥放入夹具或测试日志。

## 一、夹具清单

| 文件 | 用途 | 对应 NOW/PR |
| :--- | :--- | :--- |
| `fixtures/module6/extraction_windows.json` | 六段抽取管线：选页、切窗、逐字引文（命中/未命中）、无文本页 `needs_ocr`、冲突不成立示例 | NOW-1 / `feat/mod6-extraction-core` |
| `fixtures/module6/facts_candidates.json` | 事实底座：候选、冲突分组、未命中引文拒绝、原文变更 `stale`、`operationId` 幂等 | NOW-2 / `feat/mod6-facts-*` |
| `fixtures/module4/contract_review_sample.json` | 合同审查：条款定位、引文校验命中/未命中、风险示例、临时项目转正提示 | NOW-3 / `feat/mod4-contract-review` |
| `fixtures/module7/drafting_fields.json` | 文书起草：律师名册、confirmed 事实绑定、排除 candidate/stale、模板字段/拒绝场景 | NOW-4 / `feat/mod7-drafting` |
| `fixtures/module5/retainer_generation_record.json` | 模板留痕迁表：旧 JSON 记录结构与新表字段/幂等兼容 | NOW-5 / 模块 5 留痕迁移 |

## 二、使用方式（后续 PR）

1. 单测/路由测试读取 `JSON.parse(readFileSync(...))`，不要联网、不要读真实 `CASE_STORAGE_ROOT`；
2. 需要落盘时用系统临时目录创建隔离 `CASE_STORAGE_ROOT`，用例结束清理（Windows 用现有 `winCompat.removeTempDir`）；
3. 断言语义示例（非唯一实现）：
   - extraction：`selectKeyPages` 每份 ≤3 页；`verifyQuotes` 命中保留 offset、未命中入 rejected；无文本页不触发 OCR；
   - facts：未命中引文不入库；`confirm` 前再次校验；原文 sha/页文本变化 → `stale` + 409；同 `operationId` 重复 POST 只产生一条；冲突并排无预选；仅 confirmed 可导出/被模块 7 消费；
   - module4：每条 finding 的 quote 可定位；`quoteVerified=false` 不得采纳；临时项目流程 `cases` 零新增；转正需二次确认；
   - module7：只用 confirmed + 校验通过事实；candidate/stale 被拒绝；模板缺字段 400 带定位；
   - module5：旧 JSON 与 SQLite 新表返回同结构；重复 operationId 幂等；写失败不影响已生成文件。
4. 如需增加场景，复制现有结构并保持 `schema: b-now-synthetic-v1`，在本表登记。

## 三、回归样例（真实样例仅本机，不入库）

- D-D5 真实案卷回归（本机，M6.4）：选择 1 个已有 OCR/文本页的案卷，验证：无文本页标 `needs_ocr`；任选事实可回溯 `docId+page+quote`；原文改页/换文档后 `stale`；导出与页面一致；不调用 OCR/视觉。
- 记录方式：在后续交接/测试记录中只写脱敏结论（案卷代号、通过项/失败项），不写真实名称/证件号/原文。
- 本机真实样例不放进 `fixtures/` 或任何提交；测试失败信息也不得回显真实原文。

## 四、本轮未做（如实）

- 未新增任何自动化测试代码（等 PR #1 合并后随各功能 PR 落地）；
- 未对真实案卷做回归；
- 夹具中的业务表述均为占位示例，不构成模板/法律意见；模板以 D-D6 律师确认为准。
