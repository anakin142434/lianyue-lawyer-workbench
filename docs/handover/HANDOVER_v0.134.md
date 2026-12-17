# HANDOVER v0.134（2026-12-17）— 模块 5 执行计算表 Windows 默认 Node 路径修复

> **性质**：工作交接（非发布）；分支 `fix/win-test-compat`，PR #1 仍未合并。本地提交后按既有流程推送。
> **背景**：v0.133 测试门禁中 Python 生成器为 `139 tests / 5 failures / 9 errors`。本轮按用户要求先查清 5F+9E 根因，再实施修复。

## 一、根因与改动目标

- 失败集中在 `tests/test_execution_application.py`：生成执行金额计算表需要 Node.js 与 `@oai/artifact-tool`，但 `execution_calculation.py` 的默认 Node 路径写死为 POSIX 形式：
  `~/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`。
- Windows 上实际可执行文件是 `node.exe`；默认路径判断失败后回退 `shutil.which('node')`，测试进程 PATH 中没有 `node`，于是抛出“同步计算表需要Node.js及@oai/artifact-tool”。
- 实测本机 Node 与 `@oai/artifact-tool`（2.8.158）都在 `C:\Users\52913\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\` 下；**不是依赖缺失，也不是测试断言问题**。
- 目标：按平台选择 `node` / `node.exe`，不改断言、不删测试、不降低执行表校验。

## 二、变更文件

- `apps\server\vendor\litigation-retainer-generator\execution_calculation.py`：新增 `bundled_node_binary(home=None, windows=None)`，Windows 返回 `node.exe`、其他平台返回 `node`；`generate_calculation()` 改用该函数。`EXECUTION_NODE_BINARY` 显式配置优先级保持不变。
- `apps\server\vendor\litigation-retainer-generator\tests\test_execution_calculation.py`：新增 `test_default_node_binary_uses_windows_exe_suffix`（覆盖 Windows/POSIX 路径选择）。

## 三、配置 / 接口变化

- 无新增环境变量或接口。既有 `EXECUTION_NODE_BINARY`（显式 Node）与 `ARTIFACT_TOOL_NODE_MODULES`（显式 `@oai/artifact-tool` 所在 node_modules）仍可用。
- 绿色包内尚未内置 `@oai/artifact-tool`；`--execution` 在无 Codex 运行时的干净机器上仍需另行提供该包（是否内置由产品/许可决策，见遗留）。

## 四、验证记录（2026-12-17）

- 未设置 `EXECUTION_NODE_BINARY` / `ARTIFACT_TOOL_NODE_MODULES`，用 DSH 自带 Python 运行：
  `python -B -m unittest discover -s tests -p 'test*.py'` → **140 tests OK**（原有 139 项 + 新增 1 项）。
- 修复前对照：设置 `EXECUTION_NODE_BINARY` 指向 `...\node\bin\node.exe` 时，原全量 139 tests 也可全过；证明问题仅在默认路径解析。
- 未运行 macOS 实机；路径选择逻辑以 `windows=True/False` 单元测试覆盖，非 Windows 默认仍为 `node`。

## 五、遗留与下一步

- GitHub：v0.133 的 `1366a6a` 已成功推到 `origin/fix/win-test-compat`；本轮修复随后推送。PR #1（`feat/b0-docchain-module5` → `main`）仍待 review/合并，之后再开 `fix/win-test-compat` → `main` 的 PR。
- 5F+9E 已解决；如无 Codex 运行时的其他 CI 机器需要跑执行表测试，需提供 `EXECUTION_NODE_BINARY` + 含 `@oai/artifact-tool` 的 node_modules，或另行决定平台跳过方案。
- 剩余仍为既有 A/共享层 Windows 测试失败、D-D3/D-D4/D-D6/P0-5 产品决策、B1 迁移基座，以及是否将 `@oai/artifact-tool` 内置进绿色包。
- 详见 [`REMAINING_WORK_v0.134.md`](REMAINING_WORK_v0.134.md)。

## 六、提交入口

- 代码提交：`v0.134 fix: 修复 Windows 下执行计算表默认 Node 路径`。
- 文档提交紧随其后；`docs/handover/README.md`、根目录 `README.md`/`CHANGELOG.md`/`AGENTS.md` 已同步。
