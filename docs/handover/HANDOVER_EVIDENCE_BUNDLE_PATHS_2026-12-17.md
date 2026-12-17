# HANDOVER — build-evidence-bundle 目标软件内置路径适配（2026-12-17，非发布版）

## 一、改动目标

按用户要求：`build-evidence-bundle` 不写死盘符，直接使用目标软件内置的 LibreOffice/Poppler；部署在不同电脑/目录时由调用方传入软件根目录或环境变量即可。仅改 DSH 中的该技能副本，WorkBuddy 原副本未动；未改目标软件仓库。

## 二、修改文件（均在 `C:\Users\52913\.dsh\skills\build-evidence-bundle\`）

| 文件 | 改动 |
| :--- | :--- |
| `scripts/office_capabilities.py` | 新增 `import os`、`APP_ROOT_ENV = "LIANYUE_WORKBENCH_ROOT"`、`app_root_from()`、`bundled_tool_candidates()`、`resolve_tool()`；`tool_status`/`probe` 改用统一解析；CLI 新增 `--app-root` |
| `scripts/convert_office.py` | 引入 `app_root_from`/`bundled_tool_candidates`/`resolve_tool`；CLI 新增 `--app-root`；Office/LibreOffice 与 PDF 栅格化解析改走同一函数 |
| `scripts/test_office_capabilities.py` | 新增显式参数/环境变量/app-root/bundled 优先级测试 |
| `SKILL.md`、`references/portable-runtime.md` | 说明目标软件内置工具解析与 `--app-root`/环境变量 |

## 三、解析优先级与路径

1. 显式参数 `--office-converter` / `--pdf-rasterizer`；
2. 环境变量 `LIBREOFFICE_BIN` / `PDFTOPPM_BIN`；
3. 目标软件根目录（`--app-root` 或 `LIANYUE_WORKBENCH_ROOT`）内置路径：
   - Windows：`<root>\runtime\libreoffice\program\soffice.com`；`<root>\runtime\poppler\bin\pdftoppm.exe`（兼容 `<root>\tools\poppler\bin\pdftoppm.exe`）；
   - 非 Windows：`<root>/runtime/libreoffice/program/soffice`；`<root>/runtime/poppler/bin/pdftoppm`；
4. `PATH` 的 `soffice`/`libreoffice`、`pdftoppm`/`mutool`。

未设置 `--app-root`/环境变量时行为保持原样（仅 PATH）；没有硬编码任何盘符。

## 四、验证

- 修改后 8 个自带测试全部 PASS（含新增解析测试）；
- 用临时软件根目录（`runtime\libreoffice` junction 到本机已装 LibreOffice）执行 `office_capabilities.py --json --app-root <root>`：`office_to_pdf=available`、`discovery=bundled`、`tool=soffice.com`；`pdf_to_png=unavailable`（Poppler 尚未内置）；设置 `LIANYUE_WORKBENCH_ROOT` 同样为 bundled；`executable_paths_exposed=false`；临时目录/junction 已清理。
- 未进行真实目标软件联调（待 Poppler/LibreOffice 进入 runtime）。

## 五、使用注意 / 遗留

- 目标软件启动器或调用方需要按自身安装位置：传 `--app-root <软件根>`，或设 `LIANYUE_WORKBENCH_ROOT`，或直接设 `LIBREOFFICE_BIN`/`PDFTOPPM_BIN`（由启动器按实际路径计算，部署不同盘符无需改技能）。
- 若从 WorkBuddy 重新拷贝此技能会覆盖上述改动，需保留/合并这几处。
- 待目标软件 runtime 就绪后复跑 `office_capabilities.py --json --app-root <root>` 与真实转换，详见 `REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md`。
