# 后续待办 v0.132（2026-12-17）— 技能迁移与目标软件内置运行时（新会话入口）

- **性质**：工作待办（非发布）。与常规交接 [`HANDOVER_v0.132.md`](HANDOVER_v0.132.md) 配套；分项交接见本目录 [`README.md`](README.md) 顶部 2026-12-17 分项列表。
- **前置阅读**：重点看 [`HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md`](HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md)、[`HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md`](HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md)、[`HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md`](HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md)；另见 `HANDOVER_WIN_TEST_COMPAT_2026-12-17.md`、`B_INDEPENDENT_WORKLIST_v0.131.md`。
- **目标软件**：连越律师工作台（`lianyue-lawyer-workbench-main` 有现有 `scripts/build-portable.ps1` 与 `dist-portable...连越工作台`；`lianyue-lawyer-workbench-git` 为当前 B/Git 协作线）。
- **发布线未定**：先确认改哪条线，再实施下面 P0–P3；**不要同时在两条线改**。

## P0：先决策 / 先确认

- [ ] **确认发布线**：
  - 建议：以 `lianyue-lawyer-workbench-git`（PR #1 合并后的统一基线）作为新软件发布线，把 `lianyue-lawyer-workbench-main` 的 `scripts/build-portable.ps1`、`scripts/launcher/Program.cs`（及所需 portable 资源）移植到 git 线；
  - 若确定继续用 `main` 线出绿色包：在 `main` 实现全部改动，随后把方法和必要代码同步回 git 线（注意 main 的 AGENTS 为本地快照、禁 git、连越 OCR；git 线为 PR/8+1/PRO 4000，两条线文档口径不同，需先核对再动）。
