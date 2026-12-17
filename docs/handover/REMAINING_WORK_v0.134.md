# 后续待办 v0.134（2026-12-17）— 执行计算表 5F+9E 修复后的新会话入口

- **性质**：工作待办（非发布）。与 [`HANDOVER_v0.134.md`](HANDOVER_v0.134.md) 配套；上一轮 [`HANDOVER_v0.133.md`](HANDOVER_v0.133.md)。

## 已完成

- [x] 查清 Python 生成器 5F+9E 根因（Windows 默认 Node 路径缺少 `.exe`），并修复 `execution_calculation.py`。
- [x] 新增跨平台 Node 路径单元测试；无环境变量下全量 Python 生成器 **140 tests OK**。
- [x] v0.133 的 9 个本地提交已推送至 `origin/fix/win-test-compat`（远端 `1366a6a`）。

## 下一步（P0）

- [ ] 处理 GitHub **PR #1**（`feat/b0-docchain-module5` → `main`，v0.131）：先 review/合并；之后开 `fix/win-test-compat` → `main` 的 PR，包含 v0.131–v0.134。
- [ ] 若 PR #1 无法单独 review，按用户决定再评估合并为一个 PR 到 `main`。
- [ ] 合并后同步 `main`，从最新 `main` 开后续 B 分支；正式合并后再决定 tag。

## 后续工程

- [ ] 既有 A/共享层 44 项 Windows 测试失败（由 A 负责；B 侧本轮无新增失败）。
- [ ] A 的 B1 迁移基座与共享类型/路由 seam。
- [ ] B 侧模块 6：证据规则增强、抽取核心纯逻辑、画像候选 UI；模块 5 C1 收尾。
- [ ] 决定是否把 `@oai/artifact-tool`（约 116 MB）内置进绿色包并让启动器注入 `EXECUTION_NODE_BINARY`/`ARTIFACT_TOOL_NODE_MODULES`；当前服务端主流程不调用 `--execution`。
- [ ] `LOCAL_SKILL_DIRS` 的 Windows 分隔符兼容。
- [ ] 清理工作区内失败的 `dist-portable\0.133` 产物（需用户确认）；对外交付许可合规（Poppler/LibreOffice）。

## 待决定 / 律师

- [ ] 模块 4：D-D3、D-D4；模块 7：D-D6；模块 5：P0-5 模板缺口。

## 常用命令

- Python 生成器测试（DSH Python，需 `PYTHONIOENCODING=utf-8`/`PYTHONUTF8=1`）：在 `apps\server\vendor\litigation-retainer-generator` 执行 `python -B -m unittest discover -s tests -p 'test*.py'`。
- 若机器无 Codex 运行时：设置 `EXECUTION_NODE_BINARY=<node.exe>` 与 `ARTIFACT_TOOL_NODE_MODULES=<含 @oai/artifact-tool 的 node_modules>`。
- 绿色包仍按 `HANDOVER_v0.133.md` 的命令在工作区外 `-OutDir E:\lianyue-build` 构建。
