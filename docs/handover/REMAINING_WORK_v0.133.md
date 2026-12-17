# 后续待办 v0.133（2026-12-17）— 绿色包、内置运行时与技能随包分发

- **性质**：工作待办（非发布）。配套常规交接：[`HANDOVER_v0.133.md`](HANDOVER_v0.133.md)。
- **当前分支**：`fix/win-test-compat`；本地提交 `b11bd0b`、`a4ddb53`（未推送）。PR #1（v0.131）仍未合并。
- **可用验收包**：`E:\lianyue-build\0.133\连越工作台`（工作区外，已通过启动与运行时冒烟）。

## 已完成（上一轮 P1–P4）

- [x] 确认发布线为 git 线，并移植 `scripts\build-portable.ps1`、`scripts\launcher\Program.cs`、`scripts\portable\启动说明.txt`。
- [x] Poppler 26.09.0-0 portable 内置：`%LOCALAPPDATA%\lianyue-portable-cache\poppler` 缓存，包内 `runtime\poppler\bin\pdftoppm.exe` + `share\poppler`。
- [x] 完整 LibreOffice 26.8.3.1（不裁剪）内置：包内 `runtime\libreoffice\program\soffice.com` 及许可文件。
- [x] 启动器注入 `LIANYUE_WORKBENCH_ROOT`/`LIBREOFFICE_BIN`/`PDFTOPPM_BIN`/`CONTRACT_REVIEW_PYTHON` 与子进程 PATH；`.env` 可显式覆盖。
- [x] 服务端 `detectLibreOffice` 支持环境变量、包内路径、Windows 安装路径；profile URL 修正；DSH Windows 启动修复；绿色包补 `apps\server\assets`。
- [x] `contract-review` 3.4.1 与 `build-evidence-bundle` 19.0.1 复制进仓库 `skills\`，随包分发；技能 8 个测试与合同审查 68 tests 在包内 Python 下通过。

## P1：下一步需用户/协作方决定

- [ ] `fix/win-test-compat` 本轮本地提交是否推送 `/ 开 PR`；PR #1 是否先 review/合并。
- [ ] 绿色包是否需要压缩/复制到交付目录、正式发布流程与版本号（本轮只做工作交接，未打 tag）；对外分发前确认 Poppler/LibreOffice 许可与源码提供责任方。
- [ ] 是否清理工作区内失败产物 `dist-portable\0.133`（受 DSH 工作区 ACL 影响，不要作为可用交付物；清理前需用户二次确认）。
- [ ] 若需要，评估把 ffmpeg/ffprobe 也内置（`build-evidence-bundle` 视频能力目前 unavailable）。

## P2：后续工程

- [ ] 继续处理 Windows 既有 44 项 A/共享层测试失败（本轮未新增 B 侧失败；服务端 546/500 pass/44 fail/2 skipped，Web 108/108，MCP 4/4，Python 生成器 139/5 failures/9 errors 同基线）。
- [ ] `LOCAL_SKILL_DIRS` 仍按 `split(':')` 解析，Windows 绝对路径不可靠；后续需要时应改为跨平台分隔符解析，并补测试。
- [ ] 把 `scripts\build-portable.ps1` 的静态规则（UTF-8 BOM、工作区外 OutDir、assets 校验）写入发布 runbook/CI（如有）。
- [ ] 技能双副本维护：仓库 `skills\` 与 `C:\Users\52913\.dsh\skills\`（WorkBuddy 副本未改）；后续技能升级需同步并保留路径适配。

## P3：产品/律师侧遗留（与上一轮相同）

- [ ] 模块 4：D-D3（真修订痕迹 vs 意见表+清洁版）、D-D4（临时项目转正规则）。
- [ ] 模块 7：D-D6 律师格式样板；模块 5：P0-5 模板缺口。
- [ ] PR #1 的 A 侧 review/合并、B1 迁移基座与接口 seam（见 `B_INDEPENDENT_WORKLIST_v0.131.md`、`b-side-v0.131/NOW-7_INTERFACE_LEDGER.md`）。

## 常用路径 / 命令（2026-12-17 更新）

- Git 仓库：`E:\ds workstation\station 1\lianyue-lawyer-workbench\lianyue-lawyer-workbench-git`（分支 `fix/win-test-compat`）。
- 旧 main 副本（仅参考）：`E:\ds workstation\station 1\lianyue-lawyer-workbench-main`。
- 验收绿色包：`E:\lianyue-build\0.133\连越工作台`。
- 构建（必须在工作区外输出）：`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-portable.ps1 -Version 0.133 -OutDir E:\lianyue-build`（可加 `-SkipBuild` 复用已构建 dist）。
- 本机 LibreOffice：`C:\Users\52913\AppData\Local\Programs\LibreOffice`（必须用 `program\soffice.com`）。
- Poppler 缓存：`C:\Users\52913\AppData\Local\lianyue-portable-cache\poppler`。
- 包内 Python：`<app>\runtime\python\python.exe`；包内 Node：`<app>\runtime\node\bin\node.exe`。
- 技能副本：仓库 `skills\contract-review-3.4.1`、`skills\build-evidence-bundle`；DSH 用户库 `C:\Users\52913\.dsh\skills\` 同名目录。
