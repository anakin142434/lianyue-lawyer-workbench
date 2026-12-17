# HANDOVER — 模块 4/6 对应 WorkBuddy 技能迁移与自检（2026-12-17，非发布版）

## 一、完成内容

把评估选出的两个 WorkBuddy 技能原样复制到 DSH 用户技能库（`C:\Users\52913\.dsh\skills\`），未修改目标软件、未装系统级依赖：

| 模块 | 技能 | 版本 | 源（WorkBuddy） | DSH 目标路径 | 文件数 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 4 合同审查 | `contract-review` | 3.4.1 | `C:\Users\52913\.workbuddy\skills\contract-review-3.4.1` | `C:\Users\52913\.dsh\skills\contract-review-3.4.1` | 44 |
| 6 案卷梳理/证据卷 | `build-evidence-bundle` | 19.0.1 | `C:\Users\52913\.workbuddy\skills\build-evidence-bundle` | `C:\Users\52913\.dsh\skills\build-evidence-bundle` | 33 |

- 原样复制，`SKILL.md` SHA256 与源一致；未复制 `.git`、`__pycache__`、`*.pyc`；未复制任何运行数据/凭据。
- 复制后 DSH 技能目录热更新，两技能均已在 `skill` 工具中可加载。
- WorkBuddy 原目录保持不变；后续只修改了 DSH 侧 `build-evidence-bundle`（见 `HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md`）；若从 WorkBuddy 重新拷贝会覆盖该修改。

## 二、自检（bundled Python）

Python：`C:\Users\52913\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`（3.12.14）。

**contract-review 3.4.1**：
- `runtime_check.py --require docx` exit 0：python-docx 1.2.0、lxml 6.1.3、pypdf 6.21.4、Pillow 12.3.0；PDF 文本 true；OCR false（按约定使用工作台内置 OCR，不另配 tesseract）。
- `scripts/test_lint.py` exit 0；`scripts/skill_selftest.py` success=true / errors=0。
- `python -m unittest discover -s tests -p 'test_*.py'`：**68 tests OK**。
- `bin/skill-craft-verify.exe verify . --file SKILL.md`：6 项校验全部通过。
- 注意：技能带 `_craft_meta.json`、`craft-toolchain: rust+go`，**只能原样使用，不能手改**；需修改须按 `skill-crafting` 的 Rust+Go 流程。`metadata os: win32`；`run.ps1` 需设 `CONTRACT_REVIEW_PYTHON` 指向可用 Python（本机 PATH 的 `python` 是 Store 占位符）。

**build-evidence-bundle 19.0.1（迁移时基线）**：
- `scripts/office_capabilities.py --json` exit 0；python-docx 1.2.0、Pillow 12.3.0 可用；当时 `office_to_pdf`/`pdf_to_png`/`video` 不可用（后续评估见 `HANDOVER_RUNTIME_TOOLS_AND_TARGET_APP_2026-12-17.md`）。
- 8 个自带测试脚本全部 PASS：`test_office_capabilities.py`、`test_office_preflight.py`、`test_v18_legal_gates.py`、`test_v18_portability.py`、`test_v18_provenance.py`、`test_v19_intake_interaction.py`、`test_v19_portability.py`、`test_v19_proof_model.py`。

## 三、OCR 处理口径（用户确认）

- `contract-review` 的 `ocr=false` 不是缺陷；**不**为技能配置 tesseract/本地 OCR。
- 扫描件/无文本层 PDF：先使用**工作台内置 OCR 设置**（按目标软件发布线的 OCR 实现）生成文本/可读文件，再交给合同审查；技能自身保持本地、不调用 OCR/视觉。
- 预览、登记、重解析不自动 OCR；OCR 仅在显式入口触发。

## 四、遗留

- 模块 4 的 D-D3 仍需律师/用户决定（真修订痕迹 vs 意见表+清洁版）；`contract-review` 的输出语义见技能评估交接。
- 模块 6 仅完成技能安装；未把其逻辑移植进目标软件后端。
- 后续动态路径适配与目标软件内置运行时见相应分项交接。
