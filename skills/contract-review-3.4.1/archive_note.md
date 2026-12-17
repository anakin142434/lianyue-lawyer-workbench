# 整合来源记录

本技能由以下三个 2026-09-04 安装的技能整合而成（原件已移至 `~/.zcode/skills_archive/`）：

| 来源技能 | 取用内容 | 弃用内容 |
|---|---|---|
| `contract-risk-review`（hetongfengxianshencha） | 审查内核 risk_engine.py、21 类风险规则、角色视角、安全规范、references 模板 | WorkBuddy 平台路径残留；个别不精确法条引用（已修正） |
| `contract-review-assistant` | file_parser（txt/docx/pdf 解析）、多格式报告输出思路 | 邮件发送、SQLite 历史、在线法条查询（违反本地无网络原则）、PDF 生成（reportlab）、旧数据模型的 output_generator/word_generator（已由 report_writer 重写替代）、知识库中的宪法/刑法/已废止合同法（已剔除，见 knowledge_base/README.md） |
| `contract-review`（audit-new） | 四维审查框架（合法性/公平性/完整性/可操作性），并入报告与 SKILL 工作流 | 其余全部（纯文档壳，无可执行代码，含营销信息，引用已废止《合同法》） |

## 整合时的关键修复

1. 规则语义重构：原引擎"提及即命中"导致正常合同误报 8 条高风险、评分全部 100；重构为「风险特征 + guards/require_absent 守卫 + 缺失类 + 专项校验」三层语义，实测 12 份项目合同评分分布 0–100 有梯度。
2. 评分权重 25/10/4 → 18/8/3，消除 4 条命中即饱和的问题。
3. 环境依赖修复：cryptography 包损坏（缺 hazmat.backends）→ 重装；python-docx 包丢失 `__init__.py` → 重装。
4. 旧版 .doc（OLE 二进制）明确报错提示转换，不再当纯文本读出乱码。
5. Markdown 渲染统一收口 report_writer（引擎内 render_report 仅委托），避免双渲染器漂移。

## 整合后新增

- `scripts/compare.py`：合同版本差异对比（两份旧技能均未真正实现对比功能）。
- `corpus/`：项目历史合同脱敏语料库（类型分布、条款结构、常见风险基线）。
