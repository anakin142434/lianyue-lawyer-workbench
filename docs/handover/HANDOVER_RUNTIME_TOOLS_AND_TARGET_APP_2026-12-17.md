# HANDOVER — office/PDF 运行能力评估与目标软件内置运行时决定（2026-12-17，非发布版）

## 一、触发问题

`build-evidence-bundle` 的 `office_capabilities.py` 曾报告：`office_to_pdf` 不可用（无 LibreOffice）、`pdf_to_png` 不可用（无 pdftoppm/mutool）。用户要求评估如何使之可用，并明确：**Poppler 与 LibreOffice 要内置到目标软件自己的 `runtime\`，不装到 Windows 系统，也不写系统 PATH**。

## 二、检查与实测事实

### LibreOffice
- 本机已有用户级 LibreOffice **26.8.3.1**：`C:\Users\52913\AppData\Local\Programs\LibreOffice`（非本轮安装）；完整目录约 **1,530.5 MB / 19,465 文件**。
- 不在 PATH，所以技能按名称探测找不到；显式传 `--office-converter <路径>\soffice.com` 时能力探测为 available。
- **必须用 `soffice.com` 做版本/调用入口**：`soffice.exe --version` 无 stdout 会令探测判 failed；完整版 `soffice.com -env:UserInstallation=<file URI> --headless --convert-to pdf ...` 对合成 DOCX/XLSX/PPTX 实测成功，输入/输出路径含空格也可行。
- 曾做“激进精简”实验（删词典/扩展/多语言资源/Python/帮助/图库/字体等，约 656 MB）→ 转换报错/卡死，**不可发布**；用户已决定**不裁剪**，直接用完整版。试验临时目录已清理、无残留 soffice 进程。

### Poppler
- 系统无 `pdftoppm`/`mutool`；未安装 Poppler。
- winget 可查包：`oschwartz10612.Poppler` 版本 `26.09.0-0`，portable zip，SHA256 `7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0`，依赖 `Microsoft.VCRedist.2015+.x64`；MIT 为包装仓库许可，Poppler 主体为 GPL-2.0-or-later，分发需注意许可证/源码提供义务。

### 目标软件打包现状
- `lianyue-lawyer-workbench-main`（本地旧主工作副本，无 git）有 `scripts/build-portable.ps1`、`scripts/launcher/Program.cs` 和现有绿色包 `dist-portable\<版本>\连越工作台\`；现有 runtime 只有 `runtime\node`、`runtime\python`。
  - 打包脚本 4.4/4.4b 复制 node/python；4.6 编译 `启动工作台.exe`；4.7 冒烟 `/api/health`；第 5 节 `mustExist`/体积报告。需新增 Poppler/LibreOffice 资产与校验。
  - main 的 `config.ts` 的 `detectLibreOffice()` 支持 `LIBREOFFICE_BIN` 和 Windows 安装路径，但不查包内 `runtime\libreoffice`；`docParser.ts` 的 `detectPdftoppmBin()` 仍只查 POSIX 路径。
- `lianyue-lawyer-workbench-git`（当前 B 协作线）：无 `scripts/build-portable.ps1`；`docParser.ts` 已有 `PDFTOPPM_BIN`/包内 `runtime/poppler/bin`/`tools/poppler/bin` 探测与 PyMuPDF 探测，但 `config.ts` 的 `detectLibreOffice()` 只查 POSIX 路径、无 `LIBREOFFICE_BIN`/包内路径。
- 两线代码/版本/OCR 口径不同：git 线为 PR #1（v0.131，8+1，PRO 4000），main 旧线为本地快照（连越 OCR，v0.17x）；**发布线尚未确认**。建议以 git 线作为新软件发布线，并把 `build-portable.ps1`/启动器移植过去；若用 main 线则需反向同步探测能力。

## 三、已定方向与拟实施方案（未实施）

- 目标软件内布局：
  - `<目标软件>\runtime\poppler\bin\pdftoppm.exe`（+DLL/poppler-data/许可证）
  - `<目标软件>\runtime\libreoffice\program\soffice.com`（完整版，不裁剪）
- 部署不同电脑/盘符时不写死路径：由启动器按自身目录计算并设置 `LIANYUE_WORKBENCH_ROOT`、`LIBREOFFICE_BIN`、`PDFTOPPM_BIN`（供服务端及 DSH 子进程）；技能侧已支持 `--app-root` 与环境变量（见 `HANDOVER_EVIDENCE_BUNDLE_PATHS_2026-12-17.md`）。
- 打包脚本新增参数/复制/`mustExist`/体积报告/冒烟；启动器设置上述环境变量；服务端 `detectLibreOffice` 增加包内路径优先并修正 Windows `file://` profile URI；git 线如为发布线需移植打包脚本与启动器。
- 未执行：尚未下载 Poppler、未复制 LibreOffice 到目标软件、未修改任何目标软件源码/打包脚本/启动器、未安装系统 Poppler。

## 四、遗留 / 待确认

- **发布线**待用户确认（git 线 vs main 线），这是实施的前置；不要在未确认前同时改两条线。
- Poppler 下载与目标软件 runtime 组装、许可证随附方式；LibreOffice 完整版版本固定/来源与许可/体积。
- `build-evidence-bundle` 与目标软件内置工具的真实联调（当前仅用临时 app-root junction 验证 office_to_pdf bundled available；pdf_to_png 仍 unavailable）。
- 详见 `REMAINING_SKILLS_RUNTIME_WORK_2026-12-17.md` 的 P0–P5。
