# HANDOVER v0.132（2026-12-17）— WorkBuddy 技能迁移（模块 4/6）与目标软件内置运行时评估

> **性质**：工作交接（非发布）；PR #1 仍未合并，本轮未改 `main`、未打 tag。已按本目录规范新增本 `HANDOVER_v0.132.md` 并登记于 `docs/handover/README.md`、根目录 `README.md`/`CHANGELOG.md`/`AGENTS.md`；发布收口由集成负责人在 PR 合并时确认。
> **配套分项交接**：本目录 `HANDOVER_B_SIDE_NOW_PREP_2026-12-17.md`、`HANDOVER_WORKBUDDY_SKILL_EVAL_2026-12-17.md`、`HANDOVER_SKILL_MIGRATION_MOD4_MOD6_2026-12-17.md`、`HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md`、`HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md`；**后续待办**：[`REMAINING_WORK_v0.132.md`](REMAINING_WORK_v0.132.md)。

## 一、本轮改动目标与设计思路

- 用户要求评估 WorkBuddy 侧技能，**只迁移与 B 方向具体模块对口的技能**，不要全部复制；随后按模块 4（合同审查）迁移 `contract-review`、按模块 6（案卷梳理/证据）迁移 `build-evidence-bundle`。
- 用户要求处理 `office_to_pdf`/`pdf_to_png` 能力不可用问题；明确不装到 Windows 系统，而是把所有运行时内置到目标软件自己的 `runtime\`；不裁剪 LibreOffice，Poppler 也内置；部署到不同电脑不写死盘符。
- `build-evidence-bundle` 改为按目标软件根目录/环境变量动态解析内置工具，不硬编码路径；所有文档按处理部分各自生成 handover，并在本轮补常规 `HANDOVER_v0.132.md`。

## 二、变更模块与文件清单

### 2.1 DSH 用户技能库（仓库外，本机环境）

- `C:\Users\52913\.dsh\skills\contract-review-3.4.1`：从 WorkBuddy 原样复制（44 文件，3.4.1，`_craft_meta.json`/rust+go，禁止手改）。
- `C:\Users\52913\.dsh\skills\build-evidence-bundle`：从 WorkBuddy 原样复制后再做路径适配（19.0.1，33 文件）；修改：`scripts/office_capabilities.py`、`scripts/convert_office.py`、`scripts/test_office_capabilities.py`、`SKILL.md`、`references/portable-runtime.md`。
- 其余 WorkBuddy 技能未迁移（见 `HANDOVER_WORKBUDDY_SKILL_EVAL_2026-12-17.md`）；WorkBuddy 原目录未改。

### 2.2 仓库文档（本分支）

- 新增/更新：本目录 5 份分项交接、`HANDOVER_v0.132.md`、`REMAINING_WORK_v0.132.md`（由 `REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md` 重命名）、`docs/handover/README.md` 入口/版本表。
- 无生产代码、数据库、API 或 Windows 系统安装改动；未改目标软件仓库；未构建/重启服务。

## 三、接口 / 数据结构 / 配置变更

- `build-evidence-bundle` 工具解析（`office_capabilities.py` / `convert_office.py`）：
  - 新增 `--app-root <软件根目录>`；
  - 解析优先级：显式参数 > `LIBREOFFICE_BIN`/`PDFTOPPM_BIN` > 目标软件根目录（`--app-root` 或 `LIANYUE_WORKBENCH_ROOT`）内置 `runtime/libreoffice/program/soffice.com`（Windows）与 `runtime/poppler/bin/pdftoppm.exe`（兼容 `tools/poppler/bin`）> PATH；
  - 非 Windows 对应 `runtime/libreoffice/program/soffice`、`runtime/poppler/bin/pdftoppm`；
  - 输出仍不暴露可执行文件绝对路径；未设参数/环境变量时行为保持原样。
- 目标软件拟实施（未实施）：`<目标软件>\runtime\poppler\bin\pdftoppm.exe`、`<目标软件>\runtime\libreoffice\program\soffice.com`；启动器按自身目录注入 `LIANYUE_WORKBENCH_ROOT`、`LIBREOFFICE_BIN`、`PDFTOPPM_BIN`。

## 四、验证记录

- `contract-review`：runtime_check exit 0（python-docx 1.2.0、lxml 6.1.3、pypdf 6.21.4、Pillow 12.3.0）；test_lint exit 0；skill_selftest success/errors 0；全量 68 tests OK；craft verify 6 项 OK。
- `build-evidence-bundle`：修改后 8 个自带测试全部 PASS；用临时 app-root（junction 到本机 LibreOffice）实测 `office_to_pdf=available, discovery=bundled`，`pdf_to_png=unavailable`（Poppler 未内置）；`LIANYUE_WORKBENCH_ROOT` 同样 bundled；临时目录已清理。
- 既有环境验证：完整 LibreOffice 26.8.3.1 对合成 DOCX/XLSX/PPTX headless 转 PDF 成功；激进精简版（约 656MB）失败/卡死（已弃用）；系统未安装 Poppler、未改 PATH。
- 文档/夹具：本轮无仓库生产代码改动，未跑 `pnpm build`/`pnpm test:all`；前序 NOW 夹具 JSON 已校验合法。

## 五、新发现的坑与约束

- Windows 下 `soffice.exe --version` 无 stdout，能力探测/技能入口必须用 `soffice.com`；`run.ps1` 的 PATH python 可能是 Store 占位符，需 `CONTRACT_REVIEW_PYTHON` 指向可用 Python。
- `contract-review` 的 `ocr=false` 不是缺陷：扫描件先走工作台内置 OCR（按发布线），技能本身不自动 OCR；`_craft_meta.json` 锁住，不能手改。
- 不裁剪 LibreOffice 是用户决策；完整版约 1,530.5MB/19,465 文件，内置会显著增大绿色包，但完整转换已验证。
- 两条发布线代码差异大：`lianyue-lawyer-workbench-main` 有 `scripts/build-portable.ps1`/`启动器`，但旧代码无 git；`lianyue-lawyer-workbench-git` 有 Windows/poppler 新代码但无打包脚本。**发布线未确认前不要同时改两条线**（建议 git 线，移植打包脚本）。
- `build-evidence-bundle` DSH 副本已改；若从 WorkBuddy 重新拷贝会覆盖修改，需保留/合并。

## 六、遗留待办与下一轮优先级

1. **待用户确认发布线**（git 线建议 vs main 线）；确认后按 [`REMAINING_WORK_v0.132.md`](REMAINING_WORK_v0.132.md) P1–P4 实施：Poppler portable 内置、完整 LibreOffice 内置、build-portable.ps1/启动器/服务端探测、`build-evidence-bundle` 联调。
2. 模块 4：D-D3（真修订痕迹 vs 意见表+清洁版）与 D-D4 仍待用户/律师；模块 7：D-D6 样板；模块 5：P0-5 模板缺口。
3. 前序事项：PR #1 review/合并；A 侧 Windows 修复/B1 迁移基座/接口 seam；`fix/win-test-compat` 本地提交尚未推送到远端（此前推送因网络/凭据失败）。

## 七、提交与文件入口

- 本轮相关本地提交：`22fe022`、`616de86`、`90a1511`、`c736660`（均为本地，远端未同步）；本交接文档提交紧随其后。
- 分项交接与后续待办均在本目录；详细评估/操作事实见各分项交接。
