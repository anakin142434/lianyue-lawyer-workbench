# HANDOVER v0.136（2026-12-18）— B 侧暂停、B1 接口契约/决策简报/A 侧待实现清单与远端同步

> **性质**：工作交接（非发布）；本轮为文档与协作状态交接，**无生产代码、数据库、配置或构建产物变更**；未打 tag、未建 Release。
> **基线**：`main` @ `672b908`（含 `b675c31`、`672b908` 两笔文档提交），远端 `origin/main` 已同步；本轮 v0.136 文档提交随后进入 `main`。

## 一、背景与当前决定

- 用户决定：**B 侧开发暂停**，先由 A 侧完成阻塞 B 恢复的工程项，A 完成后 B 再开始模块 6 画像候选等开发。
- 暂停期间 B 不改代码；A 侧待实现项独立成文，作为交接给 A 的工作单。
- 本轮把已完成的 B 侧准备文档（B1 契约、决策简报、A 侧清单）整理为版本交接，并同步到远端，便于换窗口后继续。

## 二、本轮完成内容（全部为文档/协作状态）

1. **B1 接口契约与评审清单**：`docs/handover/b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md` + `case_profile_candidates.draft.sql`
   - 模块 6 画像候选的表结构、服务层接口、六段抽取管线接入、4 个候选路由、`CaseInfoPanel` 工作区接线、测试矩阵与 A/共享 seam 评审清单；
   - 关键发现：`db.ts:saveCaseRow` 当前不保留 `profile_json.fieldManualEdits`，且手填登记需 A 的 `PATCH /api/cases/:caseId/profile` 路由配合；否则 409 手填保护无法闭环。
2. **待拍板事项决策简报**：`docs/handover/b-side-v0.135/DECISION_BRIEF_v0.135.md`
   - 汇总 D-D3、D-D4、D-D6、P0-5、`@oai/artifact-tool` 是否内置、`v0.131–v0.135` 是否打 tag/Release 的选项、推荐与回填模板；
   - 重点发现：`@oai/artifact-tool` 2.8.158 的 `LICENSE.md` 为 OpenAI 专有保密许可（仅限内部评估与测试，未经书面许可不得复制/分发/生产商用），**不建议内置进绿色包**；推荐先不内置并另评估自研替换；
   - tag/Release 建议：只给 v0.135 打 annotated tag（`v0.131–v0.134` 文档标明非发布），仍待用户批准，未执行。
3. **A 侧待实现清单**：`docs/handover/b-side-v0.135/A_SIDE_TODO_v0.135.md`
   - A-1 B1 迁移基座 + `case_profile_candidates` 建表（硬阻塞）；
   - A-2 `db.ts` 保存 `profile_json` 时保留 `fieldManualEdits`（硬阻塞）；
   - A-3 `PATCH /api/cases/:caseId/profile` 登记手填字段（硬阻塞 409 保护，A 可直接实现）；
   - A-4 共享 seam 书面确认（`CaseInfoPanel` 写域、`syncLedgerFiles` 调用）；
   - A-5 修复 A/共享层 45 项 Windows 既有失败；A-6 C1 剩余解析调用点切换；A-7 可选确认；附 A 侧回填确认单与 B 恢复条件。
4. **交接与版本文档**：新增本文件、`REMAINING_WORK_v0.136.md`、`VERSION_NOTES_v0.136.md`；同步更新 `docs/handover/README.md`、根 `README.md`、`CHANGELOG.md`、`AGENTS.md`。
5. **远端同步**：文档提交 `672b908` 已推送至 `origin/main`；`docs/b1-contract-decision-brief` 分支亦已推送并指向同一提交；已用 `git ls-remote` 核对。

## 三、Git 与远端状态

- 当前分支：`main`（工作区干净）；
- 文档基线提交：`b675c31`（B1 契约/决策简报）、`672b908`（A 侧清单 + 暂停记录）；
- 远端 `origin/main` = `672b908`；远端分支 `docs/b1-contract-decision-brief` = `672b908`；
- 远端仍**没有** A 的 B1 迁移基座分支/PR，无未关闭 PR；
- 标签：最新仍为 `v0.130`，`v0.131`–`v0.136` 均未打 tag；未建 GitHub Release；
- 网络：本机直连 `github.com:443` 超时，使用本机代理 `http://127.0.0.1:7890` 后推送成功（命令级 `-c http.proxy=...`，未改全局配置）；本机 `%TEMP%\lianyue-git-askpass.cmd` 存在，`GIT_ASKPASS` 可用于认证。

## 四、接口 / 配置 / 数据变更

- 无生产代码改动；无新表实际创建（`case_profile_candidates.draft.sql` 仅为草案）；
- 无新增/变更 API；无共享文件（`config.ts`/`db.ts`/`packages/shared` 等）改动；
- 无数据库迁移执行、无真实案卷访问、无 OCR/视觉调用；
- 未重启 3090、未重建绿色包；
- 未删除 `dist-portable\0.133`（用户已明确「先不删除」，保持原样）；
- 未打 tag、未建 Release。

## 五、验证汇总

| 项目 | 结果 |
| :--- | :--- |
| 本轮改动类型 | 仅文档（6 个新增/更新文档路径） |
| 构建/测试 | 本轮未重跑（无代码改动）；沿用接手时基线：`pnpm build` exit 0、Web 115/115、服务端 572 tests / 525 pass / 45 fail / 2 skipped、抽取定向 17/17、LOCAL_SKILL_DIRS 4/4、Python 生成器 140 tests OK |
| 文档编码/完整性 | 新文档 UTF-8 检查无替换字符；相对链接与入口已更新 |
| 远端同步 | `git push` exit 0；`git ls-remote` 核对 `main` 与分支均为 `672b908` |
| 绿色包 | `E:\lianyue-build\0.135\连越工作台`（3208.9 MiB，构建/冒烟通过）未变；仓库内 `dist-portable\0.133` 失败半成品保留 |

## 六、遗留 / 下一步（新窗口先读）

1. **B 侧保持暂停**，等待 A 侧完成 [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md) 的 A-1 + A-2 + A-3 + A-4（最小恢复条件），A-5/A-6 为 A 侧门禁收尾；
2. A 完成后，B 拉最新 `main` 核对 A 的迁移编号/建表/手填登记格式是否符合 [B1 契约](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md)，再按契约实现模块 6 画像候选（服务 → 抽取管线 → 路由 → 工作区接线 → 测试）；
3. 待产品/律师/owner 拍板：D-D3、D-D4、D-D6、P0-5、`@oai/artifact-tool` 是否内置、是否对 v0.131–v0.135/v0.136 打 tag/Release（详见 [决策简报](b-side-v0.135/DECISION_BRIEF_v0.135.md)）；
4. Windows PDF 测试渲染器配置、刑事阅卷 pause 需求待确认；
5. `dist-portable\0.133` 清理、`%LOCALAPPDATA%\lianyue-portable-cache` 临时目录清理：均需用户二次确认，本轮未执行；
6. 换窗口接手入口见 [REMAINING_WORK_v0.136.md](REMAINING_WORK_v0.136.md)；版本定位/范围见 [VERSION_NOTES_v0.136.md](VERSION_NOTES_v0.136.md)。

## 七、提交与入口

- 前置文档提交：`b675c31`、`672b908`（已推送）；
- 本版本文档提交信息计划：`v0.136 docs: 形成 v0.136 handover 与版本说明书`（并入 `main` 后推送）；
- 入口：[docs/handover/README.md](README.md) · [REMAINING_WORK_v0.136.md](REMAINING_WORK_v0.136.md) · [VERSION_NOTES_v0.136.md](VERSION_NOTES_v0.136.md) · [A_SIDE_TODO_v0.135.md](b-side-v0.135/A_SIDE_TODO_v0.135.md) · [B1 契约](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) · [决策简报](b-side-v0.135/DECISION_BRIEF_v0.135.md)。
