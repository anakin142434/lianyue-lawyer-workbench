# 后续待办 v0.136（2026-12-18）— B 侧暂停、等待 A 侧实现的新窗口入口

- **性质**：工作待办（非发布）。配套交接：[HANDOVER_v0.136.md](HANDOVER_v0.136.md)、[版本说明书 v0.136](VERSION_NOTES_v0.136.md)。
- **当前状态**：`main` = v0.136 文档提交（基线 `672b908` + 本轮 v0.136 交接文档提交），已与 `origin/main` 同步；B 侧开发**暂停**；未打 tag；无未关闭 PR。
- **一句话**：等 A 侧完成 [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md)，B 再恢复模块 6 画像候选；期间 B 不改代码。

## 一、新窗口首次接手必读（按顺序）

1. `AGENTS.md`、`docs/AI_WORK_DISCIPLINE.md`、`docs/architecture/modules.md`；
2. 本文件与 [HANDOVER_v0.136.md](HANDOVER_v0.136.md)；
3. [A 侧待实现清单](b-side-v0.135/A_SIDE_TODO_v0.135.md)（B 恢复的前置条件）；
4. [B1 接口契约与评审清单](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) + [case_profile_candidates.draft.sql](b-side-v0.135/case_profile_candidates.draft.sql)；
5. [待拍板事项决策简报](b-side-v0.135/DECISION_BRIEF_v0.135.md)；
6. 背景：[HANDOVER_v0.135.md](HANDOVER_v0.135.md)、[REMAINING_WORK_v0.135.md](REMAINING_WORK_v0.135.md)、[NOW-1 模块 6 迁移对照](b-side-v0.131/NOW-1_MODULE6_MIGRATION_MAP.md)。

## 二、当前阻塞与恢复条件（P0）

- [ ] **A-1**：A 提供 B1 迁移基座（编号 SQL/执行器/备份/dry-run/回滚/测试库自动建表）并创建 `case_profile_candidates` 表；
- [ ] **A-2**：A 修改 `apps/server/src/db.ts:saveCaseRow`，保存 `profile_json` 时保留 `fieldManualEdits`；
- [ ] **A-3**：A 的 `PATCH /api/cases/:caseId/profile` 路由登记六字段手填变化到 `fieldManualEdits`；
- [ ] **A-4**：A 书面确认共享 seam（`CaseInfoPanel.tsx` 归 B 写域；B 可调用 `syncLedgerFiles()` 等）；
- [ ] A 完成后核对实际代码/迁移编号/格式与 B1 契约一致；
- [ ] B 恢复：从最新 `main` 开分支（建议 `feat/mod6-profile-candidates-b1`），实现模块 6 画像候选（服务 → 六段抽取管线 → 4 个候选路由 → `CaseInfoPanel` 工作区接线 → 服务端/Web 测试），完成后按流程提交/推送/交接。

> 最小恢复条件：**A-1 + A-2 + A-3 + A-4**。当前远端仍无 A 的 B1 分支或 PR（2026-12-18 核实）。

## 三、A 侧门禁收尾（P1，A 负责）

- [ ] **A-5**：修复 A/共享层 45 项 Windows 既有测试失败（22 个测试文件 + `teamTodoStore.ts`；明细见 [HANDOVER_WIN_TEST_COMPAT_2026-12-17.md](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md) §3.4）；
- [ ] **A-6**：C1 剩余 5 个解析调用点切换显式策略（`caseNumberIndex.ts`、`intakeEngine.ts`、`routes/intake.ts`、`wechatChannel/documentIntake.ts`、`wechatChannel/fileSummary.ts`）；
- [ ] **A-7**（可选/确认）：`dshBridge.ts` Agent 写概况是否登记手填（默认不算）；Windows 测试环境 PDF 渲染器配置；后续 B 表编号规则。

## 四、待拍板（产品/律师/owner，未拍板前 B 不实施）

- [ ] **D-D3**：合同审查 MVP 交付形态（推荐方案 C：先意见表 + 清洁修订版，真修订痕迹后置）；
- [ ] **D-D4**：临时项目转正规则（推荐选项 3：关联已有/新建常顾容器二选一 + 二次确认）；
- [ ] **D-D6**：模块 7 条例文格式样板/字段清单（首批建议律师函 + 财产保全申请书）；
- [ ] **P0-5**：模块 5 模板缺口是否补制（风险告知书、电子送达地址确认书、常法配套材料、公司委托补充文件、刑事被害人代理手续等）；
- [ ] **决策 X**：`@oai/artifact-tool` 是否内置绿色包（`LICENSE.md` 仅限内部评估测试，推荐暂不内置；另评估自研替换）；
- [ ] **决策 Y**：tag/Release（推荐仅 v0.135 或当前累积版本打 annotated tag；`v0.131–v0.136` 目前均未打 tag）；
- [ ] 其他：刑事阅卷 pause 是否仍需要；Windows PDF 测试渲染器方案。

## 五、当前交付物与清理状态

- [x] 绿色包（外部）：`E:\lianyue-build\0.135\连越工作台`，3208.9 MiB，构建与冒烟通过；本轮未重建；
- [ ] 仓库内 `dist-portable\0.133` 失败半成品（约 3209.4 MiB，git 忽略）：用户已指示「先不删除」，保持原样；后续删除前需二次确认；
- [ ] `%LOCALAPPDATA%\lianyue-portable-cache` 外临时测试目录（可选清理，需确认）；
- [x] 远端同步：`main` 与 `docs/b1-contract-decision-brief` 均指向 `672b908`（本轮 v0.136 文档提交随后推送）；
- [ ] 未打 tag/Release；绿色包未随 Release 上传（超过 GitHub 单附件 2 GiB 限制）。

## 六、常用命令与环境注意

- 构建：`pnpm build`；服务端：`pnpm --filter @litigation/server test`；Web：`pnpm --filter @litigation/web test`；
- Python 生成器：`apps\server\vendor\litigation-retainer-generator` 下 `python -B -m unittest discover -s tests -p 'test*.py'`；
- 绿色包（必须输出到工作区外）：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1 -Version <x.y> -OutDir E:\lianyue-build`；`scripts\build-portable.ps1` 必须保持 UTF-8 BOM；不要在仓库内 `dist-portable` 运行包内 LibreOffice；
- Git 直连失败时（本机实测 `github.com:443` 超时、`api.github.com` 可通）：使用本机 IE 代理 `http://127.0.0.1:7890`，命令加 `-c http.proxy=http://127.0.0.1:7890`（仅命令级，不改全局配置）；认证可用 `GIT_ASKPASS=%TEMP%\lianyue-git-askpass.cmd` + `GIT_TERMINAL_PROMPT=0`；禁止 `--force`；
- Git 可执行文件：`C:\Program Files\Git\cmd\git.exe`（不在默认 PATH 时用全路径）；
- 换窗口/换会话只需把仓库留在 `main` 且干净；`docs/handover/README.md` 为总入口。

## 七、B 恢复后的建议顺序

1. 模块 6 画像候选闭环：`profileCandidates.ts` 服务 → `caseProfileExtractor.ts` 六段管线 → `routes/caseAnalysis.ts` 候选路由 → `CaseInfoPanel.tsx` 接线 → 服务端/Web 测试；
2. 验证通过后模块 6 事实底座（M6.0 契约 → M6.1–M6.4）；
3. D-D3/D-D4 拍板后模块 4；D-D6 拍板后模块 7；P0-5 确认后模块 5 模板补制；
4. 所有功能分支不提前改版本号/CHANGELOG；合并回 `main` 时统一收口 version/handover/tag。
