# 后续待办 v0.135（2026-12-18）— 模块 6 纯逻辑/证据规则/候选 UI 已合并后的新会话入口

- **性质**：工作待办（非发布）。配套交接：[`HANDOVER_v0.135.md`](HANDOVER_v0.135.md)。
- **当前状态**：PR #1–#6 已合并；`main` = `6b8bc6c`（文档提交随后）；未打 tag。
- **2026-12-18 补充（仅文档，待确认）**：B 侧已产出 [B1 接口契约与评审清单](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md)（`case_profile_candidates` 表/服务/路由/抽取管线/UI 接线与 A/共享 seam）、[待拍板事项决策简报](b-side-v0.135/DECISION_BRIEF_v0.135.md)（D-D3/D-D4/D-D6/P0-5、`@oai/artifact-tool` 内置、tag/Release）；B1 仍等 A 回复，决策项待律师/owner 勾选。
- **B 侧开发暂停（2026-12-18）**：等待 A 侧完成 [A 侧待实现清单](b-side-v0.135/A_SIDE_TODO_v0.135.md)（A-1 迁移基座 + 候选表、A-2 `fieldManualEdits` 保留、A-3 PATCH 手填登记、A-4 seam 确认；A-5/A-6 为 A 侧门禁收尾）。A 完成后 B 再恢复模块 6 画像候选；D-D3/D-D4/D-D6/P0-5 仍未拍板。

## 已完成（本轮）

- [x] 证据目录规则服务端化并对齐 `skills/evidence-list`（PR #3）。
- [x] 模块 6 抽取纯逻辑（关键页/切窗/引文校验/冲突聚类）与共享类型（PR #4）。
- [x] 画像候选确认区独立组件、纯逻辑与 7 项前端测试（PR #5）。
- [x] Windows `LOCAL_SKILL_DIRS` 分隔符修复与测试（PR #6）。

## 下一步（P0：工程接力）

- [ ] **等 B1 迁移基座**（A）：候选表 `case_profile_candidates`、候选路由、`caseProfileExtractor.ts` 接入新抽取管线与候选落库、`CaseInfoPanel` 工作区接线。
- [ ] 模块 6 下一步工程：抽取管线接入 `caseProfileExtractor.ts`（保留 C1 preview 策略与既有导出兼容）、画像候选 API/表、独立 UI 接入案件工作区。
- [ ] 模块 5 收尾：P0-5 模板缺口补制（需律师确认缺哪些模板）；Python 生成器 5F+9E 已修复，如需在无 Codex 运行时的 CI 跑执行表测试，提供 `EXECUTION_NODE_BINARY` + 含 `@oai/artifact-tool` 的 node_modules。
- [ ] 是否将 `@oai/artifact-tool`（约 116 MB）内置进绿色包，并在启动器注入 `EXECUTION_NODE_BINARY`/`ARTIFACT_TOOL_NODE_MODULES`。

## 仍需 A 侧/产品/律师决定

- [ ] A 侧 44–45 项 Windows 既有测试失败（含 `teamTodo` 17 项、`localCaseScanner` 抖动等）与 A 侧文件 Windows 测试修复。
- [ ] A 的 B1 迁移基座、共享类型/路由 seam 复核（本轮共享文件改动：`config.ts`、`docxExporter.ts`、`packages/shared/src/index.ts`）。
- [ ] D-D3、D-D4、D-D6、P0-5。
- [ ] 是否对 v0.131–v0.135 正式打 annotated tag / GitHub Release；对外分发许可合规（Poppler/LibreOffice）。

## 交付物与清理

- [x] 用最新 main 重新构建绿色包（工作区外）：`scripts\build-portable.ps1 -Version 0.135 -OutDir E:\lianyue-build` → `E:\lianyue-build\0.135\连越工作台`（exit 0，3208.9 MB，冒烟通过）。
- [ ] 工作区内 `dist-portable\0.133` 半成品待用户确认后清理。
- [ ] 可选：清理 `%LOCALAPPDATA%\lianyue-portable-cache` 外临时测试目录（需确认）。

## 常用命令

- 构建：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1 -Version 0.135 -OutDir E:\lianyue-build`。
- 测试：`pnpm build`；`pnpm --filter @litigation/server test`；`pnpm --filter @litigation/web test`；Python 生成器在 `apps\server\vendor\litigation-retainer-generator` 下 `python -B -m unittest discover -s tests -p 'test*.py'`。
