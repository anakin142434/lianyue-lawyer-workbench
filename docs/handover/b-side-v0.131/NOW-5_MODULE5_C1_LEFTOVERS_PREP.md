# NOW-5 模块 5 / C1 收尾预备（v0.131）

- **日期**：2026-12-17
- **性质**：B 侧先行说明与草案；不代改 A 侧调用点、不提前迁移留痕表、不占版本号。
- **范围**：①模板生成留痕 JSON → SQLite 的 DDL/接口兼容草案（等 B1）；②C1 其余解析调用点的现状与切换建议（A 侧执行）；③Python 生成器 5F+9E 的环境/平台方案；④模板治理真机验收清单预备。

## 一、模板生成留痕迁 SQLite（等 A 的 B1）

### 1.1 现状
- 当前留痕写在本机案卷内：`<案卷根>/.litigation_index/template-generations/*.json`（`templateRegistry.ts` 的 `TEMPLATE_GENERATIONS_DIRNAME`、`listTemplateGenerationRecords`、写入函数 `fs.writeFileSync(..., { flag: 'wx' })`）。
- 共享类型 `RetainerTemplateGenerationRecord`（`packages/shared/src/types.ts` 957–972 行）字段：`id`、`caseId`、`registryVersion`、`templateSnapshot[]`、`inputsSnapshot`、`outputFiles[]`（fileName/kind/role/relPath/sha256?）、`batchDirRelPath`、`createdAt`。
- 接口：`GET /api/cases/:caseId/template-generations` 与生成响应中的 `recordId`/`templateRegistryVersion`/`templateSnapshot`；换表时这些字段结构必须保持兼容。
- 现状缺口（已在 v0.172 复核记录）：缺 `created_by`、`operation_id`；本机 JSON 随案卷目录存在，跨机不聚合；生成留痕写失败不回滚已生成文书（设计保留）。

### 1.2 目标表（DDL 草案，编号待 A 分配；计划为 0002_template_governance）

```sql
-- 仅新增表/索引；SQLite；幂等；执行前由 A 备份/副本预演。
CREATE TABLE IF NOT EXISTS template_generation_records (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  registry_version TEXT NOT NULL,
  template_snapshot_json TEXT NOT NULL,
  inputs_snapshot_json TEXT NOT NULL,
  output_files_json TEXT NOT NULL,
  batch_dir_rel_path TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  operation_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_template_generation_case_created
  ON template_generation_records(case_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_template_generation_operation
  ON template_generation_records(case_id, operation_id) WHERE operation_id IS NOT NULL;
```

### 1.3 迁移与兼容策略
1. **读兼容**：迁移启动/接口层先读 SQLite；如表中无记录，回退读取案卷内旧 JSON（`listTemplateGenerationRecords` 保持），返回同一 `RetainerTemplateGenerationRecord` 结构；
2. **写切换**：B1 就绪并完成一次备份后，新生成写 SQLite；写入失败仍不回滚已生成文书，响应省略 `recordId`（与现状一致）；
3. **旧数据**：不强制搬迁历史 JSON；需要时可提供幂等 `backfill` 脚本（按案卷目录逐案读 JSON → INSERT OR IGNORE；不删除旧文件），由 A 确认后执行；
4. **字段补齐**：`created_by` 取当前操作人标识；`operation_id` 由生成请求携带（可选）；缺省 NULL，不破坏唯一索引；
5. **角色/权限**：写记录走 B 模块 5 服务；新表只由既有生成流程写；不新增对真实库的手工 SQL。

### 1.4 验收
- 空库/重复执行迁移幂等；旧 JSON 读取与新表读取返回结构一致；
- 生成一次写入一条记录，字段与旧 JSON 全量等价（含 `templateSnapshot`/`inputsSnapshot`/`outputFiles`/`batchDirRelPath`）；
- 重复 `operationId` 不重复写；两案同 `operationId` 互不影响；
- 写记录失败不影响已生成文件，`recordId` 缺失时前端不报错；
- 现有 `templateGovernance.test.ts`、`retainerGeneration.test.ts` 继续通过。

## 二、C1 其余解析调用点现状与切换建议（A 侧模块 1/2 执行）

> 结论来自 2026-12-17 对当前分支 `apps/server/src` 的 grep（排除测试）。B 不直接改以下文件，只提供策略说明与测试样例建议。

| 调用点（当前行号） | 现状参数 | 建议策略 | 备注 |
| :--- | :--- | :--- | :--- |
| `caseNumberIndex.ts:98–118`（`readFileCaseNumbers`） | `parseDocumentFile({ skipVision: true })`，注释「read-only native-text only (no OCR, no models)」，缓存目录在系统临时目录 | 改为 `parseDocumentForUse('preview', ...)`（或新增等价的只读本地场景名） | 模块 2；保持只读、零外呼、临时目录清理；`preview` 已语义匹配 |
| `intakeEngine.ts:244–251` | `parseDocumentFile({ forceMineru: Boolean(forceMineru), onProgress })`（收件入库解析） | 显式区分：`forceMineru=true` 时走显式 `ocr` 策略；否则走本地 `preview`/`register` 策略；不接受隐式默认 OCR | 模块 1；需 A 确认收件是否允许/何时允许 OCR；传 `onProgress` 的调用需保持 |
| `routes/intake.ts:242–258`（上传登记后解析） | `parseDocumentFile({ forceMineru, onProgress })` | 同上：把 `forceMineru` 收敛为显式策略；默认本地不 OCR | 模块 1；路由层同样传 `onProgress` |
| `wechatChannel/documentIntake.ts:175–183` | 本地文本提取 `parseDocumentFile({ skipVision: true, preferRawText: true })`；其后的 OCR 兜底单独判断（该文件 190 行之后） | 本地步骤改用 `parseDocumentForUse('preview', ...)`；若保留 OCR 兜底，必须走显式 `ocr` 场景并在调用点可审计 | 模块 1；不要把 OCR 兜底藏进同一策略 |
| `wechatChannel/fileSummary.ts:42–51` | 本地摘要 `parseDocumentFile({ skipVision: true, preferRawText: true })` | 改为 `parseDocumentForUse('preview', ...)` | 模块 1；仅为本地正文摘要，零外呼 |
| `routes/system.ts:260` | 已用 `parseDocumentForUse('reparsePreview', ...)` | 保持 | 已收口（B0 迁移） |
| `wordEditor.ts`、`docxEdit.ts`、`textEditor.ts`、`caseProfileExtractor.ts`、`criminalReviewService.ts` | 已用 `parseDocumentForUse('preview'/'register')` | 保持 | 已收口 |

建议测试样例（A 可在自己的测试里复用）：
- 对上述每个调用点，在测试内替换 OCR/视觉客户端并计数，断言本地场景调用次数为 0；
- `forceMineru=true` 的显式路径仍可触发（若 A 确认保留），且调用可观察到；
- 无文本页/扫描 PDF 在本地场景返回空页/失败原因，但不发起外呼；
- 临时目录（`case-number-verify-*`、`wechat-*`）在 `finally` 清理（Windows 下用现有 `winCompat` 清理 helper 如需）。

以上改动属 A 侧模块 1/2；B 在 PR 中只引用本清单作为接口说明，不代改。

## 三、Python 生成器 5F+9E 环境方案

### 3.1 复现与诊断（2026-12-17 本机 Windows）
- 命令：`python -B -m unittest apps.server.vendor.litigation-retainer-generator.tests.test_execution_application -v`（`PYTHONIOENCODING=utf-8`、`PYTHONUTF8=1`）。
- 结果：**25 tests / 5 failures / 9 errors**。失败与错误均指向 `execution_calculation.py:generate_calculation`：
  - 环境未配置 `EXECUTION_NODE_BINARY` 时找不到 Codex bundled runtime 的 Node，且 `shutil.which('node')` 为空 → 抛出 `同步计算表需要Node.js及@oai/artifact-tool；请配置EXECUTION_NODE_BINARY和ARTIFACT_TOOL_NODE_MODULES`；
  - 或 Node 存在但找不到 `@oai/artifact-tool`（`scripts/execution_calculation.mjs` 的 `import('@oai/artifact-tool')` 抛出同样错误）。
- 环境事实：本机 bundled Node 存在（`C:/Users/52913/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe`）；`@oai/artifact-tool` 在仓库 `node_modules`、`apps/server/node_modules`、本机 DSH 依赖目录均**不存在**。
- 定性：这是**测试执行环境缺少同步计算表工具链**，不是 Windows 专属缺陷；macOS/CI 未配置同样会失败。`execution_application.py` 本身存在且可导入。

### 3.2 可选方案
| 方案 | 做法 | 优点 | 风险/成本 |
| :--- | :--- | :--- | :--- |
| A. 补测试环境 | 在隔离测试环境安装 `@oai/artifact-tool`，提供含该包的 `node_modules` 并配置 `ARTIFACT_TOOL_NODE_MODULES` + `EXECUTION_NODE_BINARY`（bundled node） | 保持全部断言真实执行，覆盖同步计算表 | 包可用性/许可/版本需确认；需在测试说明与脚本中固定配置；离线环境需预置 |
| B. 显式能力跳过 | 在 `tests/test_execution_application.py` 用 `unittest.skipUnless`/`skipIf` 检测 Node + `@oai/artifact-tool` 可解析；缺失时只跳过依赖同步计算表的用例并写明原因 | 其他用例照常运行；不删测试、不改断言；Windows/离线环境稳定 | 覆盖减少；须保证跳过是「能力缺失」而非掩盖真实 bug |
| C. A+B 混合（推荐） | 默认能力检测跳过；额外保留一个由环境变量开启的集成用例（配置好工具链时运行全部）；CI/发布机按方案 A 配齐 | 日常门禁稳定 + 有环境时全量验证 | 需同时维护跳过判定与集成运行说明 |

### 3.3 建议落地（PR #1 合并后，B 模块 5 分支 `fix/mod5-vendor-tests-win`）
1. 先确认 `@oai/artifact-tool` 的获取/许可与版本；可获得则优先把测试环境补齐（方案 A/C）；
2. 不可获得时在测试模块用能力检测跳过（方案 B/C）：检测 `EXECUTION_NODE_BINARY`/`node` 与 `ARTIFACT_TOOL_NODE_MODULES`/import 解析，只跳过确实依赖同步计算表的用例；不删除测试、不改业务断言；
3. 测试运行说明补充环境变量与 UTF-8 设置（Windows 控制台需 `PYTHONIOENCODING=utf-8`、`PYTHONUTF8=1`）；
4. 验收：报告前后计数（预期 25 tests，受影响用例显式 skipped，其余 pass；补齐环境后应为全 pass）；不得以删除/放宽断言变绿。

## 四、模板治理真机验收清单（部署后执行，B）
- [ ] 向导预检：多字段缺失/格式错误一次列出，字段级定位可见（现有仅列表高亮，待加输入框定位）；
- [ ] 400 响应：`fieldPaths` 与文本列表一致，后端 `message`/`code`/`missing`/`template` 兼容；
- [ ] 模板缺槽：缺必填槽位时明确提示（不静默生成）；
- [ ] 生成留痕：生成后响应含 `templateRegistryVersion`/`templateSnapshot`/`recordId`；列表可查；
- [ ] 同案重复生成：输出唯一命名不覆盖；原文件 sha 不变；
- [ ] 删除/移出类按钮有页面内二次确认（不使用原生 confirm）；
- [ ] 真机走查记录写回本目录/交接（部署环境就绪后）。

## 五、依赖与下一步

- 依赖 A：B1 迁移基座（留痕表）、`routes/facts.ts` 等 seam；C1 监听点切换由 A 执行；
- 依赖 owner：是否补齐 `@oai/artifact-tool` 测试环境（或同意能力跳过）；
- 本轮不修改任何生产代码；PR #1 合并后按 `B_INDEPENDENT_WORKLIST_v0.131.md` 第三节顺序开分支。
