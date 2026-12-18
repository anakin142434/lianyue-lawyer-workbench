# 版本说明书 v0.136（2026-12-18）

## 一、版本定位

- **版本号**：`v0.136`
- **类型**：工作交接版本 / 文档与协作状态版本（**非发布、非功能版本**）
- **日期**：2026-12-18
- **状态**：未打 tag、未创建 GitHub Release；`v0.131`–`v0.136` 均未打 tag（待发布负责人确认）
- **一句话说明**：本版不包含新功能或生产代码改动；将 B 侧暂停、B1 接口契约、A 侧待实现清单与待拍板决策正式形成文档并同步到远端，作为 A 侧实施与下一窗口接手的依据。

## 二、本版包含内容

| 文档 | 作用 |
| :--- | :--- |
| [HANDOVER_v0.136.md](HANDOVER_v0.136.md) | 本轮交接总览：背景、完成内容、Git/远端状态、接口变更、验证、遗留与入口 |
| [REMAINING_WORK_v0.136.md](REMAINING_WORK_v0.136.md) | 新窗口入口与待办：必读顺序、A 侧阻塞、决策待办、清理状态、常用命令 |
| [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md) | **A 侧待实现清单**：A-1 迁移基座/候选表、A-2 `fieldManualEdits` 保留、A-3 手填登记、A-4 seam 确认、A-5 Windows 45 项失败、A-6 C1 调用点、A-7 可选项与回填确认单 |
| [B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) | 模块 6 画像候选接口契约与评审清单：表、服务、抽取管线、路由、前端接线、测试与 A 侧 seam |
| [case_profile_candidates.draft.sql](b-side-v0.135/case_profile_candidates.draft.sql) | `case_profile_candidates` 建表草案（待 A 的 B1 分配编号与执行） |
| [DECISION_BRIEF_v0.135.md](b-side-v0.135/DECISION_BRIEF_v0.135.md) | 待拍板决策简报：D-D3/D-D4/D-D6/P0-5、`@oai/artifact-tool` 内置、tag/Release |

同时更新了 `docs/handover/README.md` 入口与版本历史表、根 `README.md` 发布记录、`CHANGELOG.md`、`AGENTS.md` 最新交接入口。

## 三、本版不包含 / 未变更

- 无生产代码、测试代码、配置、依赖、数据库迁移或构建产物改动；
- 无新表实际创建（DDL 仅为草案）；无接口变更；
- 未运行构建/测试（沿用接手基线：`pnpm build` exit 0、Web 115/115、服务端 572 tests / 525 pass / 45 fail / 2 skipped、抽取定向 17/17、LOCAL_SKILL_DIRS 4/4、Python 生成器 140 tests OK）；
- 未重启 3090 服务；未重建绿色包；未删除 `dist-portable\0.133`（用户明确暂不删除）；未打 tag / Release。

## 四、当前状态与环境

- **仓库**：`E:\ds workstation\station 1\lianyue-lawyer-workbench\lianyue-lawyer-workbench-git`；
- **分支/提交**：`main`；v0.136 文档提交位于 `672b908` 之上；远端 `origin/main` 与本轮提交同步；
- **远端事实**：无 A 的 B1 分支/PR；无未关闭 PR；最新 tag 仍为 `v0.130`；
- **绿色包**：`E:\lianyue-build\0.135\连越工作台`（3208.9 MiB，构建与冒烟通过）；仓库内 `dist-portable\0.133` 为失败半成品（约 3209.4 MiB，git 忽略，保留未删）；
- **B 侧状态**：开发暂停，等待 A 侧完成 A-1 + A-2 + A-3 + A-4；
- **测试门禁**：A/共享层 45 项 Windows 既有失败仍待 A 修复（A-5）。

## 五、升级 / 使用说明

- 本版无需部署/重启或重新打包；只需 `git pull` 获取文档；
- 新窗口接手按 [REMAINING_WORK_v0.136.md](REMAINING_WORK_v0.136.md) 第一节顺序阅读；
- A 侧按 [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md) 实施并回填确认单；A 完成后 B 再恢复开发；
- 若需推送而直连 GitHub 失败，可用本机代理 `127.0.0.1:7890`（命令级 `-c http.proxy=http://127.0.0.1:7890`）；认证可用 `%TEMP%\lianyue-git-askpass.cmd`；禁止 force push。

## 六、待拍板事项（摘要，详见决策简报）

| 编号 | 事项 | 推荐 |
| :--- | :--- | :--- |
| D-D3 | 合同审查 MVP 是否必须真修订痕迹 | 方案 C：先意见表 + 清洁修订版，真修订痕迹后置 |
| D-D4 | 临时项目转正规则 | 选项 3：关联已有/新建常顾容器二选一 + 二次确认 |
| D-D6 | 模块 7 格式样板/字段清单 | 首批律师函 + 财产保全申请书，律师提供样板或确认字段 |
| P0-5 | 模块 5 模板缺口是否补制 | 先确认缺口清单与首批，律师给样板/确认文本后再做 |
| 决策 X | `@oai/artifact-tool` 是否内置绿色包 | 暂不内置（许可仅限 OpenAI 内部评估测试，不得分发）；保留环境变量方案并评估自研替换 |
| 决策 Y | 是否打 tag / Release | 仅对累计版本打 annotated tag（建议 v0.135 或当前版本）；`v0.131–v0.134` 保持非发布 |

## 七、已知限制与风险

- B 侧模块 6 画像候选（表/服务/管线/路由/工作区接线）尚未实现，依赖 A 的 B1 基座与共享 seam；
- 模块 4/7 仅骨架与决策材料，依赖 D-D3/D-D4/D-D6 拍板与 B1；
- A/共享层 45 项 Windows 测试失败未清；
- `@oai/artifact-tool` 在无 Codex 运行时的干净机器上不可用（`--execution` 执行金额计算表）；
- 绿色包体积约 3.2 GiB，不随 GitHub Release 附件分发；
- 本机 Git 直连 GitHub 不稳定，需要代理；
- `dist-portable\0.133` 与可选缓存目录尚未清理。

## 八、下一步（简版）

1. A 完成 A-1～A-4（最小恢复条件），并回复确认单；
2. A 推进 A-5/A-6 门禁收尾；
3. B 恢复后实现模块 6 画像候选闭环并验证；
4. 按拍板结果进入模块 4/5/7；
5. 发布负责人决定 tag/Release。
