/**
 * 文书类型判型与当事人角色词（v0.145 抽取改造 · 共享层，纯函数、无 IO）。
 *
 * 用途：抽取管线只读关键页，需先判定「这是哪一类文书」再决定按哪个字段窗切页；
 * 前端确认 UI 也用同一套角色词渲染「我方 / 对方 / 第三人」候选分组。
 *
 * 判型优先级固定为：docType（模型给的文书类型，宽松匹配）> fileName > firstPageText。
 * 只在上一级判不出时才降级到下一级，避免正文里顺带提到的词反客为主。
 */

/** 文书类型（共享层唯一口径，服务端与前端共用）。 */
export type DocKind = 'complaint' | 'notice' | 'judgment' | 'summons' | 'contract' | 'other';

/** 全部文书类型，顺序即 UI 展示顺序。 */
export const DOC_KINDS: readonly DocKind[] = [
  'complaint',
  'notice',
  'judgment',
  'summons',
  'contract',
  'other'
];

/** 文书类型中文标签（用于确认表与提示文案）。 */
export const DOC_KIND_LABELS: Record<DocKind, string> = {
  complaint: '起诉/上诉状',
  notice: '法院通知',
  judgment: '裁判文书',
  summons: '传票',
  contract: '合同协议',
  other: '其他材料'
};

/** classifyDocumentKind 的输入。三个字段都可缺省。 */
export interface DocKindInput {
  /** 模型/归档给出的文书类型，如「开庭传票与举证通知书」，允许不带格式的宽松写法。 */
  docType?: string;
  /** 原始文件名（含或不含扩展名均可）。 */
  fileName?: string;
  /** 首页正文（关键页定位阶段读到的第一页文本）。 */
  firstPageText?: string;
}

export interface DocKindRule {
  kind: DocKind;
  /** docType 宽松匹配：允许模型给出组合名称（「传票与举证通知书」）。 */
  docType: RegExp;
  /** 文件名匹配：比 docType 严格，只认文书名本身。 */
  fileName: RegExp;
  /** 首页特征词：最严格，只认文书抬头/固定表述，避免正文引用造成误判。 */
  pageText: RegExp;
}

/**
 * 规则表顺序即判定优先级：
 * 传票 > 裁判文书 > 起诉类 > 法院通知 > 合同。
 * 「判决/裁定」必须排在「通知/起诉」之前，因为裁判文书正文会引用「诉讼请求」「开庭通知」。
 */
const DOC_KIND_RULES: readonly DocKindRule[] = [
  {
    kind: 'summons',
    docType: /传票|传唤|应到时间|应到处所|开庭时间通知/,
    fileName: /传票|传唤/,
    pageText: /传票|应到时间|应到处所|传唤事由|被传唤人/
  },
  {
    kind: 'judgment',
    docType: /判决书|裁定书|调解书|决定书|裁判文书|判决|裁定/,
    fileName: /判决书|裁定书|调解书|决定书|裁判文书/,
    pageText: /判决书|裁定书|调解书|判决如下|裁定如下|本院认为|本院查明|本院经审理/
  },
  {
    kind: 'complaint',
    docType: /起诉状|诉状|反诉状|上诉状|再审申请|答辩状|代理词|申请书/,
    fileName: /起诉状|诉状|反诉状|上诉状|再审申请书|答辩状|代理词/,
    pageText: /起诉状|反诉状|上诉状|再审申请/
  },
  {
    kind: 'notice',
    docType: /通知书|告知书|回证|送达|受理案件|受理通知|应诉|举证通知|合议庭|开庭通知|立案通知|缴费通知|执行通知|限制消费|失信/,
    fileName: /通知书|告知书|回证|受理案件|应诉|举证|开庭通知|立案通知|缴费/,
    pageText: /通知书|告知书|应诉通知|举证通知|受理案件通知|送达回证|合议庭组成/
  },
  {
    kind: 'contract',
    docType: /合同|协议|协议书|条款|委托书|授权委托|章程/,
    fileName: /合同|协议|委托书|章程/,
    pageText: /合同|协议|甲方|乙方|丙方/
  }
];

/** 判定时逐级尝试：docType → fileName → firstPageText → other。 */
export function classifyDocumentKind(input: DocKindInput): DocKind {
  const docType = String(input?.docType || '');
  const fileName = String(input?.fileName || '');
  const firstPageText = String(input?.firstPageText || '');

  if (docType.trim()) {
    for (const rule of DOC_KIND_RULES) {
      if (rule.docType.test(docType)) return rule.kind;
    }
    // 宽松匹配：模型有时把类型写成「扫描件：民事判决书扫描」，用去空白后的文本再试一次。
    const compact = docType.replace(/[\s\u3000]+/g, '');
    for (const rule of DOC_KIND_RULES) {
      if (rule.docType.test(compact)) return rule.kind;
    }
  }
  if (fileName.trim()) {
    for (const rule of DOC_KIND_RULES) {
      if (rule.fileName.test(fileName)) return rule.kind;
    }
  }
  if (firstPageText.trim()) {
    const head = firstPageText.slice(0, 800);
    for (const rule of DOC_KIND_RULES) {
      if (rule.pageText.test(head)) return rule.kind;
    }
  }
  return 'other';
}

/** 某一文书类型下的当事人角色词分组。 */
export interface DocRoleHints {
  /** 「我方」在该类文书中可能出现的角色词（按优先级，供角色判定打分）。 */
  ours: string[];
  /** 「对方」可能出现的角色词。 */
  opponent: string[];
  /** 第三人与其他当事人角色词，不参与我方/对方判定。 */
  thirdParty: string[];
}

/**
 * 按文书类型给出我方/对方候选角色词。
 * 说明：起诉状由我方起草时「原告=我方」；传票/应诉通知通常「被告=我方」，
 * 但律师也可能是原告代理人，故这里只给候选，最终仍由现有案件定位（ourPosition）裁决。
 */
export const ROLE_MAP: Record<DocKind, DocRoleHints> = {
  complaint: {
    ours: ['原告', '上诉人', '申请人', '再审申请人'],
    opponent: ['被告', '被上诉人', '被申请人', '被起诉人'],
    thirdParty: ['第三人', '原审第三人']
  },
  notice: {
    ours: ['被告', '被上诉人', '被申请人', '被执行人', '受送达人'],
    opponent: ['原告', '上诉人', '申请人', '申请执行人'],
    thirdParty: ['第三人']
  },
  judgment: {
    ours: ['原告', '上诉人', '申请人', '再审申请人'],
    opponent: ['被告', '被上诉人', '被申请人', '原审被告'],
    thirdParty: ['第三人', '原审第三人']
  },
  summons: {
    ours: ['被告', '被上诉人', '被申请人', '被执行人', '被传唤人'],
    opponent: ['原告', '上诉人', '申请人', '申请执行人'],
    thirdParty: ['第三人']
  },
  contract: {
    ours: ['甲方', '乙方', '丙方', '委托方', '受托方'],
    opponent: ['甲方', '乙方', '丙方', '相对方'],
    thirdParty: ['担保人', '保证人']
  },
  other: {
    ours: ['原告', '上诉人', '申请人'],
    opponent: ['被告', '被上诉人', '被申请人'],
    thirdParty: ['第三人']
  }
};

/** 当事人角色词（用于从「上述被告」这类代称里剥出真实名称）。 */
const PARTY_ROLE_WORDS: readonly string[] = [
  '再审申请人',
  '申请执行人',
  '被上诉人',
  '被申请人',
  '被执行人',
  '原审被告',
  '原审原告',
  '被传唤人',
  '受送达人',
  '上诉人',
  '被起诉人',
  '申请人',
  '被告人',
  '自诉人',
  '第三人',
  '当事人',
  '原告',
  '被告',
  '本院',
  '双方',
  '各方',
  '案外人',
  '代理人',
  '法定代表人'
].sort((a, b) => b.length - a.length);

/** 代称限定词：与角色词组合后仍是代称，不能作为当事人候选。 */
const PARTY_ALIAS_QUALIFIERS: readonly string[] = [
  '上述',
  '前述',
  '该',
  '本',
  '此',
  '涉案',
  '相关',
  '其他',
  '其余',
  '全体'
];

/**
 * 代称黑名单（精确命中）：这些写法指向「前文已出现的人」，本身不是可用当事人名称。
 * 既覆盖合同要求点名的「上述被告 / 第三人 / 前述当事人」，也覆盖常见变体。
 */
export const PARTY_ALIAS_BLACKLIST: ReadonlySet<string> = new Set<string>([
  '上述被告',
  '上述原告',
  '上述第三人',
  '上述当事人',
  '上述人员',
  '前述被告',
  '前述原告',
  '前述第三人',
  '前述当事人',
  '第三人',
  '原告',
  '被告',
  '上诉人',
  '被上诉人',
  '申请人',
  '被申请人',
  '再审申请人',
  '被执行人',
  '申请执行人',
  '被告人',
  '自诉人',
  '当事人',
  '原、被告',
  '原被告',
  '双方',
  '各方',
  '双方当事人',
  '本院',
  '案外人',
  '受送达人',
  '该被告',
  '该原告',
  '该公司',
  '该单位',
  '该个人',
  '其代理人',
  '代理人',
  '法定代表人',
  '委托代理人',
  '诉讼代理人'
]);

/** 代称句式（正则兜底）：限定词/角色词任意组合且不含真实名称时判为代称。 */
const PARTY_ALIAS_PATTERNS: readonly RegExp[] = [
  /^(上述|前述|该|本|此|涉案|相关|其他|其余|全体)+/,
  /(上述|前述|该|本|此)(被告|原告|第三人|当事人|申请人|被申请人|上诉人|被上诉人|被执行人|公司|单位|个人)/,
  /^(原|被)(告|人)$/
];

/** 去掉标点空白，供黑名单比对。 */
function normalizePartyToken(raw: string): string {
  return String(raw || '')
    .normalize('NFKC')
    .replace(/[\u3000\s]+/g, '')
    .replace(/[，,。.、；;：:（）()「」『』《》<>【】\[\]"'“”‘’]/g, '');
}

/**
 * 该 token 是否是「代称」而非真实当事人名称。
 * 判定：精确命中黑名单，或去掉限定词与角色词后不剩真实名称（长度 < 2）。
 * 「上述被告张三」→ 剩余「张三」≥2，不是代称（真实名称可被抽出）。
 */
export function isPartyAliasBlacklisted(name: string): boolean {
  const token = normalizePartyToken(name);
  if (!token) return true;
  if (PARTY_ALIAS_BLACKLIST.has(token)) return true;

  let rest = token;
  for (const qualifier of PARTY_ALIAS_QUALIFIERS) {
    if (rest.startsWith(qualifier)) {
      rest = rest.slice(qualifier.length);
      break;
    }
  }
  for (const role of PARTY_ROLE_WORDS) {
    if (rest === role) return true;
    if (rest.startsWith(role)) {
      rest = rest.slice(role.length);
      break;
    }
    if (rest.endsWith(role)) {
      rest = rest.slice(0, rest.length - role.length);
      break;
    }
  }
  if (rest.length < 2) return true;
  // 只对残余部分套句式，避免「上述被告张三」「被告李四」这类真实名称被误判为代称。
  return PARTY_ALIAS_PATTERNS.some((pattern) => pattern.test(rest));
}
