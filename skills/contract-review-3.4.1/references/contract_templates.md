# 规则与修订来源

规则数据源为scripts/rules.py。下面按风险作用说明使用边界；评分仅反映命中规则，人工专项清单不纳入分数。标准条款全文来自references/standard_clauses.json，动态读取并记录文件、版本和哈希，外部库仅在明确配置时使用。

| 规则ID | 筛查内容 | 标准条款 |
|---|---|---|
| breach_vague | 违约责任约定需明确 | B1、B2 |
| jurisdiction_risk | 对方所在地管辖等安排待核 | A2 |
| unilateral_rights | 权利表述数量差异，人工判断是否失衡 | C1 |
| termination_imbalance | 解除权单向配置需核查 | C1 |
| unlimited_liability | 责任范围与限额 | B2 |
| excessive_exemption | 过宽免责和除外 | B3 |
| ip_ownership | 成果权属约定 | C3 |
| joint_liability | 连带责任基础、范围与追偿 | 不以无关条款自动替换，人工核查 |
| non_compete | 范围、期限与补偿 | 适用时D1 |
| payment_vague | 金额/计算方式与付款时间 | 适用时D5 |
| personal_data | 目的、范围、安全及事件通知 | 引擎草案并核验适用依据 |
| penalty_high | 违约金比例业务筛查 | B1；不自动修改 |
| confidentiality_missing | 保密约定需核对 | B5 |
| auto_renewal | 续约及退出条件 | A6 |
| duration_missing | 履行期限 | A6 |
| notice_delivery | 履约通知 | A1 |
| deposit_risk | 定金和押金性质及退还 | B4 |
| assignment_restriction | 转让/分包等要求 | C2 |
| dispute_cost | 合理维权费用 | A3 |
| modification_rule | 变更程序 | A5 |
| force_majeure | 不可抗力处理 | A4 |

## 匹配边界

风险检测按句段形成证据区间。guards/require_absent只在对应局部范围使用，不能由合同其他位置的关键词抵消该风险。付款条件需金额与时间；竞业限制需期限、补偿和范围线索。跨句形成的完整约定仍可能需要人工合并判断；不要用模板低分来反向证明条款正确。

权利数量、解除方式和违约金比例只是筛查线索。违约金与总价采用Decimal及统一人民币单位，0.30总价比例只是待核提示门槛。司法上的违约金调减需以依法认定损失等因素综合判断。依据与核验说明见knowledge_base/README.md。

## 类型档案

劳动用工、保密竞业→D1；租赁→D2；买卖担保→D3；借贷债权债务→D4；服务承揽、委托代理、合作、建设施工、法律服务→D5；争议解决→D6；婚姻家事、其他协议、其他文书无D项。共14类，由risk_engine._TYPE_PROFILE提供实际清单。混合关键词返回候选与命中位置，不隐去不同类型。

## 修订使用

标准条款是可适配的草案，填写占位并核对适用性后才能作为具体约定。不得仅因有标准编号就把综合模板替换进短关键词。缺失类可拟新增，已有条款需完整句段及指纹。模板中的占位、综合关系和法律适用未明确时列待核，不谎报已修复。

旧项目标准条款库有未核实的历史法律表述，本发行版使用技能内置草案，不隐式读取D盘旧库。外部库由用户主动配置时，其法律内容仍须另行核验。
