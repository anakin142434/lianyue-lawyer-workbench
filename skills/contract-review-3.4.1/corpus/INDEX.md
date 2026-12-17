# 只读结构语料基线

contract_corpus.json保留原项目文书的匿名结构类别，已移除名称、文件路径、原文前缀及旧引擎分数。仅用于结构参考，不代表当前合同无风险，也不作为新版引擎评分黄金样本。原始历史资产保存在此次维护的技能外备份中。

项目语料刷新使用明确纳入清单（JSON相对文件/目录数组），仅对选定目录递归；允许纳入的目录仍排除工程目录与已生成审查报告。当前正在审查的合同用--exclude-current明确排除，不因为完成一份审查就自动写入共享语料。

示例manifest.json： ["历史范本", "标准模板.docx"]

python scripts/corpus_refresh.py 项目目录 --manifest manifest.json --exclude-current 当前合同.docx

默认输出项目.contract-review/corpus_时间戳.json，也可--out指定技能外新文件。已有文件不覆盖，禁止写技能目录。记录仅含source_id摘要、源文件指纹、类型、字符数、固定类别标题、规则评分与ID；来源路径由用户持有的manifest核对，不导出姓名金额或任意正文前缀。每份JSON自带引擎版本与生成时间，不修改本索引。
