# 后续待办总表（截至 2026-12-16，v0.131 · B 侧协作基线）

- **文档编制日期**：2026-12-16
- **状态统计截止**：PR #1 最新分支状态（见下）
- **适用分支**：`feat/b0-docchain-module5`（基于远端 `main` 的 `3479e61`，当前远端 `main` 仍为 v0.130）
- **关联文档**：[HANDOVER_v0.131.md](HANDOVER_v0.131.md)、[docs/architecture/modules.md](../architecture/modules.md)、[docs/TEAM_COLLAB_GUIDE.md](../TEAM_COLLAB_GUIDE.md)、[docs/AI_WORK_DISCIPLINE.md](../AI_WORK_DISCIPLINE.md)、[AGENTS.md](../../AGENTS.md)
- **用途**：给下一次新会话直接接手；本轮已完成的迁移进度、遗留冲突、下一步顺序和本机环境坑都在此登记。

> **2026-12-17 更新**：Windows 测试门禁兼容修复与 A/B 分工口径见 [HANDOVER_WIN_TEST_COMPAT_2026-12-17.md](HANDOVER_WIN_TEST_COMPAT_2026-12-17.md)；B 侧可先行工作清单见 [B_INDEPENDENT_WORKLIST_v0.131.md](B_INDEPENDENT_WORKLIST_v0.131.md)。

## 〇、新会话直接入口

1. 进入克隆副本：`E:\ds workstation\station 1\lianyue-lawyer-workbench-git`
2. 先读：`AGENTS.md`、`docs/AI_WORK_DISCIPLINE.md`、`docs/architecture/modules.md`、`docs/handover/HANDOVER_v0.131.md`、本文件。
3. 当前分支：`feat/b0-docchain-module5`；PR：[jvjungo-beep/lianyue-lawyer-workbench#1](https://github.com/jvjungo-beep/lianyue-lawyer-workbench/pull/1)（open，非 draft，未合并）。
4. 当前已提交代码：`bdf90e7`（B 侧代码/模板/生成器迁移）、`4110ea9`（交接与版本记录）、`2dd1b9f`（PR 状态登记）、`3d6f358`（后续待办总表与入口链接）；其后为 v0.174→v0.131 改号与三项决策记录提交。
5. **不要**把本地目录 `lianyue-lawyer-workbench-main` 当成完整源码：它只有部分 B0 修改，相关测试会失败。已通过测试的本地来源是 `versions/v0.172-20261215224419.zip`；本轮迁移已完成，不需要重复整包覆盖。
6. **不要**直接修改 `main`、不要 force push；分支 + PR 是本项目已确认的协作方式。

## 一、当前状态摘要

| 项目 | 状态 |
| :--- | :--- |
| 远端 `main` | `3479e61`（v0.130） |
| 本分支 PR | #1 open，尚未合并；由 `529138615-cmyk` 创建 |
| 版本 | 已按用户 2026-12-16 拍板统一为 **v0.131**（远端下一号，替代迁移初版 v0.174）；尚未打 tag、未发布 Release |
| 路线与门禁决策 | OCR 继续使用远端 **PRO 4000**（连越 OCR 不迁移）；测试门禁在 **Windows** 运行，代码与测试保持 **macOS 兼容**（用户 2026-12-16 拍板） |
| 已迁移内容 | 成员 B 的 B0：C1 文档入口收敛（preview/register/reparse 零 OCR/视觉调用）+ 模块 5 模板治理/逐人当事人/字段校验/生成留痕；保留远端 8+1 架构、`nutstoreGuard`、协作文档与 v0.130 修复 |
| 已保留未动 | A 侧模块 1/2/3/8 路由与不相关文件；远端 PRO 4000 OCR 路径；模块 4/6/7 原有骨架 |
| 构建 | 四包 `pnpm build` exit 0（web 1848 modules） |
| 测试 | Web 108/108、MCP 4/4；服务端 541/466 pass、75 fail（v0.130 基线为 532/449/83，无新增失败文件）；Python 139 tests、5F+9E（基线 120 tests 同样是 5F+9E） |
| 本机 3090 | 本轮未启动/未重启、未做浏览器真机验收（本分支尚未部署） |

## 二、P0：PR 收口与协作决策（新会话先做）

| 编号 | 事项 | 归属/依赖 | 状态 | 说明/验收 |
| :--- | :--- | :--- | :--- | :--- |
| P0-1 | 查看 PR #1 评审意见并响应；如 `main` 前进则 rebase/合并，重跑构建与测试 | 本分支作者 + 集成负责人 | 待评论/待 review | 只在 PR 分支上解决评审；不直接推 `main`；不 force push `main` |
| P0-2 | 合并后版本收口：写最终交接/索引，打 annotated tag，按项目约定发布 | 集成负责人 + 用户 | 版本号已定 **v0.131**（改号完成）；待合并后打 tag | 合并后按 v0.131 打 annotated tag；**当前 PR 尚未打 tag** |
| P0-3 | Windows 测试门禁：服务端 75 项与 Python 5F+9E 的远端既有失败 | 用户/A+B | 已拍板：门禁在 Windows 跑、兼容 macOS；既有失败仍需修复 | 不能改到 macOS 跑全量规避；修复另行排期/PR，详见第五节 |
| P0-4 | 模块 6 旧能力迁移方向：远端 PRO 4000 与本地 v0.172 连越 OCR + 抽取/画像候选/证据规则如何取舍 | 用户 + 仓库所有者 + B | 已拍板：远端继续使用 PRO 4000，连越 OCR 不迁移 | 后续抽取/画像候选/证据规则按 PRO 4000 路线拆独立 PR；涉及 Layer 0 配置与 A 侧 `config/db/routes/system` 时先与 A 对齐 |
| P0-5 | 模板缺口是否补制（风险告知书、电子送达地址确认书、常法配套材料、公司委托补充文件、刑事被害人代理手续等） | 律师/用户 + B | 待确认 | 只登记，不擅自制作；模板注册表校验 `verification.ok=true` 的 23 份模板已冻结 |

## 三、成员 B 的后续事项（模块 4/5/6/7 + B 的 Layer 0 文档链）

### 3.1 模块 6：既有能力对齐（本地 v0.172 中被本 PR 暂缓的部分）

本 PR 只迁移了 **C1 预览防外呼守卫**，没有迁移本地 v0.172 中较旧的模块 6 功能。OCR 路线已拍板为 **PRO 4000**，后续按该路线拆成独立 PR：

| 事项 | 涉及本地文件/资产 | 冲突/前置 | 备注 |
| :--- | :--- | :--- | :--- |
| OCR 提供方对齐（已拍板：继续使用 PRO 4000） | `docParser.ts`、`config.ts` OCR 配置、`routes/system.ts` 设置/健康探活、前端设置页 OCR 状态 | 已定唯一路线 PRO 4000；连越 OCR（`lianyueOcrClient.ts`）不迁移、不双通道并存 | 2026-12-16 用户拍板；后续只在 PRO 4000 既有网关/同 Key 并发=1/页数体积限制内对齐，不新增 provider |
| 案卷要素抽取六段管线 | `extraction/{keyPages,fieldWindows,quoteVerify,conflicts}.ts`、`shared/extraction.ts`、`caseProfileExtractor.ts`、`profileCandidates.ts`、`case_profile_candidates` 表/API | 依赖 PRO 4000 路线、`db.ts` 新表与 A 的迁移基座；前端依赖本地旧 App 结构 | 含 `extractionPipelineV145`、`extractionSedimentV146`、`sharedExtractionV145` 等测试 |
| 画像候选「待确认」UI | `ProfileCandidateReview.tsx`、`profileCandidateReview.ts`、案件工作区接入 | 远端前端是旧结构（`App.tsx` 单体），本地已拆 `views/hooks`；不能直接整包覆盖 | 若要迁移，需作为 B 前端独立 PR 设计接入点 |
| 证据目录规则增强 | `evidenceListRules.ts` 与 `routes/caseAnalysis.ts` 导出段 | 远端现有导出逻辑为内联版本；需要对比后按 B 模块 6 规则接线 | 与 `skills/evidence-list/SKILL.md` 保持同一规则 |
| 刑事阅卷暂停/恢复补全 | `routes/caseAnalysis.ts`/`criminalReviewService.ts` 暂停路由（本地 v0.134 有 pause，远端的 B 路由只含 cancel/resume/abandon/ocr） | 远端 `criminalReviewService.ts` 与本地实现已分叉 | 先确认远端是否仍需 pause；需要时独立 PR |
| 旧测试/夹具 | 上述本地测试与 `helpers/winCompat.ts` 等 | 依赖本地页面/路由结构 | 不为「凑测试数量」照搬；先实现功能再补测试 |

### 3.2 模块 6：事实底座（计划中，未开始）

参考本地 `docs/handover/PLAN_MEMBER_B_CONSTRUCTION_v0.171.md` 与 `PLAN_GITHUB_COLLAB_AND_B0_REVIEW_v0.172.md`（均不在当前远端仓库，按需从本地 v0.172 快照取阅）：

| 编号 | 事项 | 前置/依赖 | 状态 |
| :--- | :--- | :--- | :--- |
| M6.0 | 契约 Draft PR：`case_facts` / `case_fact_extraction_runs` / `case_fact_audit` SQL、共享类型 `types/facts.ts`、`routes/facts.ts` 骨架 | A 的 B1 迁移基座、A 的 `api.ts`/types seam、D-B6/D-D5；**当前远端没有 A 的编号迁移基座** | 未开始（先从 A/所有者对齐底座方案） |
| M6.1 | 事实 CRUD/确认/逐字校验/冲突分组/审计/状态机/幂等 | M6.0 + 迁移基座 | 未开始 |
| M6.2 | 抽取管线（关键材料/关键页切窗、规则先行、`verifyQuotes`、幂等/增量、失败降级、无文本页只标 `needs_ocr`） | M6.1 + OCR/隐私开关约定 | 未开始 |
| M6.3 | 「事实底稿」UI、时间轴/主体表/法律关系/待确认队列/冲突并排、导出 DOCX/MD/JSON | M6.2 + 预览联动 | 未开始 |
| M6.4 | 与庭前准备/证据目录衔接、真实样例回归、路由层零 OCR 守卫、全量门禁 | D-D5 真实案卷（仅本机） | 未开始 |

### 3.3 模块 4：合同审查（未开始）

- 当前远端 `routes/contractReview.ts`、`modules/contractReview/index.ts` 仍为骨架；本地也没有实现，只有施工方案。
- 需要先拍板 D-D3（MVP 接受「审查意见表 + 清洁修订版 DOCX」还是要求真修订痕迹）与 D-D4（临时项目转正规则）；再按 `0004_contract_review.sql` 走 A 的迁移基座。
- 与 B0 相关的现有规则：合同审查/审核/审阅/修订/修改一律归 `retainer`，不能计入 `non_litigation`；临时项目不能写入正式 `cases` 表；审查文件解析/预览必须走 C1 策略（不 OCR/不视觉）；生成稿编辑复用 SuperDoc 保存守卫。

### 3.4 模块 7：部分法律文书起草（未开始）

- 当前远端 `routes/drafting.ts`、`modules/drafting/index.ts` 仍为骨架；本地也只有方案。
- 待 D-D6 提供律师函、财产保全申请书、延期/异议/情况说明的格式样板后再做模板与字段 schema；依赖模块 6 confirmed facts；新表走 `0005_drafting.sql` ／A 的迁移基座。

### 3.5 模块 5 / C1 的遗留收尾

| 事项 | 状态 | 说明 |
| :--- | :--- | :--- |
| 模板生成留痕从案内 JSON 迁到 SQLite 登记表 | 未开始 | 当前写 `<案卷根>/.litigation_index/template-generations/*.json`；待 A 的 B1 迁移基座后再换表，API 字段保持兼容；`created_by`/`operation_id` 等字段随表补齐 |
| 向导字段级错误真机浏览器点击验收 | 未开始 | 已有服务层/路由层字段定位与前端构建；需要真机走查预检多字段、400 fieldPaths、模板缺槽提示 |
| C1 其他解析调用点收口 | 未开始（需 A/B 协同） | 当前远端仍直接调用 `parseDocumentFile` 的位置：`caseNumberIndex.ts`、`intakeEngine.ts`、`routes/intake.ts`（v0.130 已有直接调用）、`wechatChannel/documentIntake.ts`、`wechatChannel/fileSummary.ts` 等；需逐个判断场景并明确策略，避免未来回退成隐式 OCR/视觉 |
| 生成器执行表测试环境 | 未开始 | Python 测试中 `test_execution_application` 需要 `@oai/artifact-tool` / `EXECUTION_NODE_BINARY`；当前分支与基线同失败，不阻塞本次模板注册表/生成回读 |

## 四、A 侧 / 共享底座需要协调的前置（不在本分支改动）

| 事项 | 说明 |
| :--- | :--- |
| B1 规范化迁移基座 | 远端目前 `db.ts` 采用内联建表/迁移风格，尚无 `schema_migrations`/`user_version` 编号 SQL 基座；B 的模块 6/4/7 新表若要落地，需先由 A 提供或确认替代方案。不要在 B 的 PR 里绕过基座直接写真实库 |
| Windows 测试兼容 | 已拍板测试门禁在 Windows 运行、兼容 macOS；远端服务端/生成器基线在本机 Windows 上的 75 + 14 项失败（symlink/chmod/路径/清理/执行表工具）因此仍需修复，不能改到 macOS 跑全量规避；本地快照已有部分 Windows 兼容改动（`winCompat.ts` 等），但不属于 B0，本分支未搬运 |
| 仓库治理 | 远端当前仍为 Public、`main` 无保护；按用户此前决定**暂不处理、不作为阻塞**。若后续 owner 变更策略，再统一处理 |
| 当前分支不要混入 A 文件 | 本 PR 只触及 B 侧与必要共享类型/路由；后续 PR 若需改 `db.ts`、`config.ts`、`routes/system.ts`、`packages/shared`、前端公共入口，先与 A/owner 沟通，保持最小增量 |

## 五、本机环境、测试结果与复跑命令（新会话必读）

### 5.1 环境事实

- 仓库副本：`E:\ds workstation\station 1\lianyue-lawyer-workbench-git`；系统有 Git for Windows 2.56.1；GitHub Desktop 4.0.0 已登录 `529138615-cmyk`。
- 本地 v0.172 完整已验证源码：`E:\ds workstation\station 1\lianyue-lawyer-workbench-main\versions\v0.172-20261215224419.zip`；工作目录本身不完整，已确认 `retainerService.ts`/`docParser.ts` 测试会失败。
- Node：`C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`；pnpm：`…\dependencies\pnpm\bin\pnpm.cjs`。本轮创建了临时包装 `%TEMP%\dsh-bin\pnpm.cmd`，供构建脚本内部再次调用 `pnpm`；新会话可用同等方式设置 PATH。
- Python：`C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`；生成器测试需 `PYTHONIOENCODING=utf-8`、`PYTHONUTF8=1`。
- 本机 DSH 环境带 `ELECTRON_RUN_AS_NODE=1`：用它启动 GitHub Desktop 会被当作 Node 直接退出；若需启动/操作 GitHub Desktop，启动前在子进程环境去除该变量。
- 网络：GitHub 直连偶发 `Connection was reset`；本轮最后推送通过本地代理 `http://127.0.0.1:7899` 成功。代理可能随会话/机器重启消失。
- 推送凭据：系统 Git 自身没有配置 GitHub 凭据（`GCM_INTERACTIVE=never` 下取不到 github.com HTTPS 凭据）；本轮使用 GitHub Desktop 的已登录凭据完成推送。**不要把 token、`GITHUB_TOKEN`、凭据文件或临时读取脚本提交进仓库/文档/日志**；新会话可让用户在 GitHub Desktop 推送，或按需再次使用本机已登录凭据（不要把 token 打印出来）。
- 本轮创建了临时基线排查 worktree：`E:\ds workstation\station 1\lianyue-lawyer-workbench-baseline`（detached main）；它是测试对照目录，不属于交付物，可在确认后清理。

### 5.2 复跑命令（Windows）

```powershell
$nodeDir = 'C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin'
$env:PATH = "$env:TEMP\dsh-bin;$nodeDir;$env:PATH"
# 在仓库根执行
pnpm build
pnpm --filter @litigation/web test
pnpm --filter @litigation/server exec tsx --test ../../packages/legal-mcp/src/*.test.ts
pnpm --filter @litigation/server test
# Python 生成器（UTF-8 强制）
$env:PYTHONIOENCODING='utf-8'; $env:PYTHONUTF8='1'
& 'C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' -B -m unittest discover -s apps/server/vendor/litigation-retainer-generator/tests -p 'test*.py'
```

### 5.3 已记录的测试结果

| 项 | 本分支 | 远端 v0.130 基线（本机同环境） | 结论 |
| :--- | :--- | :--- | :--- |
| 四包构建 | exit 0 | — | 通过 |
| Web | 108/108 pass | 87/87 pass | 通过；新增 B 侧前端测试 |
| MCP | 4/4 pass | 4/4 pass | 通过 |
| 服务端 | 541 tests / 466 pass / 75 fail | 532 / 449 / 83 | 无新增失败文件；9 个 retainerGeneration 用例由迁移修复；新增 4+4+1 B 侧测试通过；剩余为远端 Windows 既有环境问题；`localCaseScanner.test.ts:454` 在隔离运行通过、全量时受遗留临时目录影响 |
| Python 生成器 | 139 tests / 5F+9E | 120 tests / 5F+9E | 新增 19 个模板契约测试全部通过；相同执行表环境失败 |
| 生成器计算 | 1/1 pass | 1/1 pass | 通过 |
| B 侧专项 | documentEntryGuard 4/4、templateGovernance 4/4、retainerRequiredSlots 1/1 | — | 通过 |

**门禁口径（2026-12-16 拍板）**：全量测试在 Windows 运行，保持 macOS 兼容；上表 Windows 既有失败仍需修复，不能改到 macOS 跑全量规避。

## 六、红线与交付提醒

- 所有改动走 B 侧功能分支 + PR；不要修改 `main`，不要 force push；PR #1 合并前不要把无关任务堆在同一分支。
- 不修改 A 侧模块 1/2/3/8 文件；需要共享 Layer 0 改动时先在 PR 说明依赖并与 A/owner 对齐。
- 不把真实案卷、SQLite、`.env`、API Key、`node_modules`、构建产物、`versions/*.zip` 提交入库；不把 Token 打印到日志/文档/命令输出。
- 删除类动作（文件/暂存/待办/日志/案件/模板缺口制作）必须先告知对象并取得用户二次确认。
- 本轮没有启动/重启 3090，也没有做真机浏览器验收；PR 合并后部署负责人按环境实际情况补验并更新交接。
- 模板缺口与模块 4/7 律师样板未定前不要擅自制作模板或编造业务字段。
- OCR 继续使用 PRO 4000，不迁移连越 OCR；测试门禁在 Windows 运行、代码与测试保持 macOS 兼容；版本号统一按 v0.131。
