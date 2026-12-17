# 运行与部署

受测平台Windows；业务脚本使用Python3.11以上。依赖requirements.txt锁定python-docx1.2.0、lxml6.1.1；PDF可选依赖requirements-pdf.txt。使用独立环境安装，避免修改系统或其他技能依赖。

```text
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python scripts/runtime_check.py --require docx
```

脚本run.ps1优先使用显式CONTRACT_REVIEW_PYTHON，否则检查Codex当前用户缓存运行时和PATH中的python。其Word能力探测失败时退出，不把依赖缺失标成健康。纯文本用户可用任意符合版本要求的Python直接调用risk_engine.py；可用runtime_check.py --require text验证。

PDF需安装可选包；扫描PDF未做自动OCR转换，明确报解析失败。图片OCR另需pytesseract、Pillow、tesseract及chi_sim/eng语言包。runtime_check的ocr状态只证明程序及模块可发现，语言包仍需核实。

默认标准条款库在技能references/standard_clauses.json。可用--clause-library或CONTRACT_REVIEW_CLAUSE_LIBRARY配置JSON/Markdown库；明确指定但缺失、损坏的库会报错。引用来源记录文件、版本与SHA256；不再隐式依赖D盘旧项目库。

旧版schema未带源指纹或模式的结果不能直接写回，需重跑分析。这是修复原文定位与模式漏洞所需的接口变更。所有命令失败返回非零；输出存在时换新文件名；JSON的--out不会被忽略。

项目语料写项目.contract-review目录下带时间戳JSON，不修改技能内发布基线。Windows EXE仅用于发布门禁；当前不宣称已验证macOS/Linux发行支持。
