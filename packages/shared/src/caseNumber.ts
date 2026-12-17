/**
 * 案号解析与校验（v0.145 抽取改造 · 共享层，纯函数、无 IO）。
 *
 * 设计约束：
 * 1. 只做「确定等价」的规范化：NFKC + 全角转半角 + 去空白；
 * 2. 易混字（O/o→0、l/I→1）**只在同一字母数字片段内出现数字时**替换，
 *    绝不全局替换——中文代字（粤/沪/最高法）与非数字语境下的字母必须原样保留；
 * 3. 解析失败不抛异常，返回全空字段的对象；校验只给出结论与原因，
 *    由调用方把可疑案号降级为「待确认」交律师人工确认；
 * 4. 法院代字一致性只做「省级代字」比对，宁可不判也不错判：
 *    无法从法院名称推断代字时返回 ok=true 并给出说明。
 */

/**
 * 案号案件类型白名单（v0.145 覆盖民事一审/二审/再审/申请再审、执行、
 * 执行异议/复议、刑事一审/二审、行政一审/二审与财产保全）。
 * 数组顺序即扫描优先级：两字类型必须排在一字类型之前。
 */
export const CASE_TYPES = [
  '民初',
  '民终',
  '民再',
  '民申',
  '执异',
  '执复',
  '执',
  '刑初',
  '刑终',
  '行初',
  '行终',
  '财保'
] as const;

export type CaseType = (typeof CASE_TYPES)[number];

/** 案件类型白名单集合，供快速判断（不认识的类型一律按「待确认」处理）。 */
export const CASE_TYPE_SET: ReadonlySet<string> = new Set<string>(CASE_TYPES);

/** 按长度倒序的案件类型扫描表：保证「执异/执复」先于「执」命中。 */
const CASE_TYPE_SCAN: readonly string[] = [...CASE_TYPES].sort((a, b) => b.length - a.length);

/**
 * 省级法院代字（案号中法院代字的第一个汉字片段）。
 * 「最高法」必须排在「最」之前，因此按长度倒序使用。
 */
const KNOWN_COURT_PREFIXES: readonly string[] = [
  '最高法',
  '京',
  '津',
  '冀',
  '晋',
  '蒙',
  '辽',
  '吉',
  '黑',
  '沪',
  '苏',
  '浙',
  '皖',
  '闽',
  '赣',
  '鲁',
  '豫',
  '鄂',
  '湘',
  '粤',
  '桂',
  '琼',
  '渝',
  '川',
  '贵',
  '云',
  '藏',
  '陕',
  '甘',
  '青',
  '宁',
  '新',
  '兵'
].sort((a, b) => b.length - a.length);

/** 代字 → 省级行政区（用于生成 suggestedCourt 提示）。 */
const REGION_BY_COURT_CODE: Record<string, string> = {
  最高法: '最高人民法院',
  京: '北京市',
  津: '天津市',
  冀: '河北省',
  晋: '山西省',
  蒙: '内蒙古自治区',
  辽: '辽宁省',
  吉: '吉林省',
  黑: '黑龙江省',
  沪: '上海市',
  苏: '江苏省',
  浙: '浙江省',
  皖: '安徽省',
  闽: '福建省',
  赣: '江西省',
  鲁: '山东省',
  豫: '河南省',
  鄂: '湖北省',
  湘: '湖南省',
  粤: '广东省',
  桂: '广西壮族自治区',
  琼: '海南省',
  渝: '重庆市',
  川: '四川省',
  贵: '贵州省',
  云: '云南省',
  藏: '西藏自治区',
  陕: '陕西省',
  甘: '甘肃省',
  青: '青海省',
  宁: '宁夏回族自治区',
  新: '新疆维吾尔自治区',
  兵: '新疆生产建设兵团'
};

/**
 * 法院名称 → 代字 的关键词表。只收「省名 + 地级市名」，不收区县名：
 * 地级市名全国唯一，区县名（如「朝阳」）会跨省重名，宁可判不出也不误判。
 */
const COURT_NAME_KEYWORDS: ReadonlyArray<readonly [string, string]> = ([
  ['内蒙古', '蒙'],
  ['黑龙江', '黑'],
  ['广西', '桂'],
  ['新疆', '新'],
  ['宁夏', '宁'],
  ['西藏', '藏'],
  ['北京', '京'],
  ['天津', '津'],
  ['上海', '沪'],
  ['重庆', '渝'],
  ['河北', '冀'],
  ['石家庄', '冀'],
  ['唐山', '冀'],
  ['秦皇岛', '冀'],
  ['邯郸', '冀'],
  ['保定', '冀'],
  ['山西', '晋'],
  ['太原', '晋'],
  ['大同', '晋'],
  ['长治', '晋'],
  ['辽宁', '辽'],
  ['沈阳', '辽'],
  ['大连', '辽'],
  ['鞍山', '辽'],
  ['吉林', '吉'],
  ['长春', '吉'],
  ['延边', '吉'],
  ['江苏', '苏'],
  ['南京', '苏'],
  ['苏州', '苏'],
  ['无锡', '苏'],
  ['常州', '苏'],
  ['南通', '苏'],
  ['徐州', '苏'],
  ['扬州', '苏'],
  ['浙江', '浙'],
  ['杭州', '浙'],
  ['宁波', '浙'],
  ['温州', '浙'],
  ['嘉兴', '浙'],
  ['绍兴', '浙'],
  ['金华', '浙'],
  ['安徽', '皖'],
  ['合肥', '皖'],
  ['芜湖', '皖'],
  ['蚌埠', '皖'],
  ['福建', '闽'],
  ['福州', '闽'],
  ['厦门', '闽'],
  ['泉州', '闽'],
  ['漳州', '闽'],
  ['江西', '赣'],
  ['南昌', '赣'],
  ['赣州', '赣'],
  ['九江', '赣'],
  ['山东', '鲁'],
  ['济南', '鲁'],
  ['青岛', '鲁'],
  ['烟台', '鲁'],
  ['潍坊', '鲁'],
  ['临沂', '鲁'],
  ['河南', '豫'],
  ['郑州', '豫'],
  ['洛阳', '豫'],
  ['开封', '豫'],
  ['湖北', '鄂'],
  ['武汉', '鄂'],
  ['宜昌', '鄂'],
  ['襄阳', '鄂'],
  ['湖南', '湘'],
  ['长沙', '湘'],
  ['株洲', '湘'],
  ['湘潭', '湘'],
  ['广东', '粤'],
  ['广州', '粤'],
  ['深圳', '粤'],
  ['珠海', '粤'],
  ['汕头', '粤'],
  ['佛山', '粤'],
  ['韶关', '粤'],
  ['湛江', '粤'],
  ['肇庆', '粤'],
  ['江门', '粤'],
  ['茂名', '粤'],
  ['惠州', '粤'],
  ['梅州', '粤'],
  ['汕尾', '粤'],
  ['河源', '粤'],
  ['阳江', '粤'],
  ['清远', '粤'],
  ['东莞', '粤'],
  ['中山', '粤'],
  ['潮州', '粤'],
  ['揭阳', '粤'],
  ['云浮', '粤'],
  ['海南', '琼'],
  ['海口', '琼'],
  ['三亚', '琼'],
  ['四川', '川'],
  ['成都', '川'],
  ['绵阳', '川'],
  ['贵州', '贵'],
  ['贵阳', '贵'],
  ['遵义', '贵'],
  ['云南', '云'],
  ['昆明', '云'],
  ['大理', '云'],
  ['陕西', '陕'],
  ['西安', '陕'],
  ['宝鸡', '陕'],
  ['甘肃', '甘'],
  ['兰州', '甘'],
  ['青海', '青'],
  ['西宁', '青'],
  ['兵团', '兵']
] as Array<[string, string]>).sort((a, b) => b[0].length - a[0].length);

/** 归一化后的案号（用于 parseCaseNumber 返回结构化字段）。 */
export interface ParsedCaseNumber {
  /** 年份，如 "2025"；解析失败为空串。 */
  year: string;
  /** 法院代字（含法院层级数字），如 "粤0307"、"最高法"；解析失败为空串。 */
  courtCode: string;
  /** 案件类型代字，如 "民初"、"执异"、"财保"；解析失败为空串。 */
  caseType: string;
  /** 流水号，如 "50070"；解析失败为空串。 */
  serial: string;
  /** 规范化后的案号原文（去空白、半角括号、易混字已纠正），用于回显；解析失败时为整段规范化文本。 */
  raw: string;
}

/** 案号校验结论。ok=false 表示该案号必须降级为「待确认」。 */
export interface CaseNumberValidation {
  ok: boolean;
  /** 不通过或跳过校验的原因，可直接展示给律师。 */
  reason?: string;
  /** 案号代字指向另一辖区时，建议核对的法院名称。 */
  suggestedCourt?: string;
}

/** 只含 ASCII 字母数字的片段（中文与其他标点天然分片，保证替换不越界）。 */
const ASCII_ALNUM_RUN = /[0-9A-Za-z]+/g;

/**
 * 案号规范化：NFKC → 全角转半角 → 去空白 → 数字语境易混字纠正。
 * 注意：O/o→0、l/I→1 只在「同一字母数字片段内出现过数字」时生效。
 */
export function normalizeCaseNumber(raw: string): string {
  if (raw === null || raw === undefined) return '';
  let text = String(raw).normalize('NFKC');
  // NFKC 已把全角数字/字母/（）折成半角；CJK 方括号/六角括号需显式折叠。
  text = text.replace(/[【〔]/g, '(').replace(/[】〕]/g, ')');
  // 全角空格（\u3000）与各种空白一律去除：案号内部不允许空白。
  text = text.replace(/[\u3000\s]+/g, '');
  // 易混字只在数字上下文替换：纯字母片段（如 OCR 把它写成的 "AI"）保持原样。
  text = text.replace(ASCII_ALNUM_RUN, (token) => {
    if (!/[0-9]/.test(token)) return token;
    return token.replace(/[Oo]/g, '0').replace(/[lI]/g, '1');
  });
  return text;
}

/** 提取法院代字中的省级代字（"粤0307" → "粤"，"最高法" → "最高法"）。 */
export function courtCodePrefix(courtCode: string): string {
  const match = String(courtCode || '').match(/^[\u4e00-\u9fa5]+/);
  return match ? match[0] : '';
}

/** 从法院名称推断省级代字；推断不出返回 null（此时跳过一致性校验）。 */
export function inferCourtCodePrefix(courtName: string): string | null {
  const text = String(courtName || '')
    .normalize('NFKC')
    .replace(/[\u3000\s]+/g, '');
  if (!text) return null;
  if (/最高人民法院|最高法/.test(text)) return '最高法';
  for (const [keyword, code] of COURT_NAME_KEYWORDS) {
    if (text.includes(keyword)) return code;
  }
  return null;
}

/** 代字 → 建议核对的法院名称。 */
function suggestCourtByPrefix(prefix: string): string | undefined {
  const region = REGION_BY_COURT_CODE[prefix];
  if (!region) return undefined;
  if (prefix === '最高法') return '最高人民法院';
  return `${region}辖区人民法院`;
}

/**
 * 案号核心模式：年（可带括号）+ 法院代字（中文+0~4 位数字）+ 案件类型 + 流水号。
 * 尾部「号」优先要求命中：避免把「2025年3月10日」这类日期误判成案号。
 */
const CASE_NUMBER_STRICT =
  /[（(]?(\d{4})[)）]\s*([\u4e00-\u9fa5]{1,6}\d{0,4}[\u4e00-\u9fa5]{1,4}\d{1,6})\s*号/;
const CASE_NUMBER_LOOSE = /(\d{4})[)）]?\s*([\u4e00-\u9fa5]{1,6}\d{0,4}[\u4e00-\u9fa5]{1,4}\d{1,6})\s*号/;
/** OCR 截断时可能丢「号」：最后兜底，但只在整段文本以流水号结尾时使用。 */
const CASE_NUMBER_TRUNCATED =
  /[（(]?(\d{4})[)）]?\s*([\u4e00-\u9fa5]{1,6}\d{0,4}[\u4e00-\u9fa5]{1,4}\d{1,6})$/;

/** 把「粤0307民初50070」切成 courtCode / caseType / serial；切不开返回 null。 */
function splitCaseNumberBody(body: string): { courtCode: string; caseType: string; serial: string } | null {
  const tail = String(body || '').trim();
  if (!tail) return null;

  // 1) 已知省级代字优先，彻底消解「最高法民申1234」这类无数字代字的中文歧义。
  const knownPrefix = KNOWN_COURT_PREFIXES.find((prefix) => tail.startsWith(prefix));
  if (knownPrefix) {
    const afterPrefix = tail.slice(knownPrefix.length);
    const digitPart = (afterPrefix.match(/^\d{0,4}/) || [''])[0];
    const remainder = afterPrefix.slice(digitPart.length);
    const rest = remainder.match(/^([\u4e00-\u9fa5]{1,4})(\d{1,6})$/);
    if (rest) {
      return { courtCode: knownPrefix + digitPart, caseType: rest[1], serial: rest[2] };
    }
    return null;
  }

  // 2) 未知代字：按已知案件类型在正文中首次出现的位置切分。
  for (const type of CASE_TYPE_SCAN) {
    const index = tail.indexOf(type);
    if (index <= 0) continue;
    const head = tail.slice(0, index);
    const after = tail.slice(index + type.length);
    if (!/^[\u4e00-\u9fa5]{1,6}\d{0,4}$/.test(head)) continue;
    if (!/^\d{1,6}$/.test(after)) continue;
    return { courtCode: head, caseType: type, serial: after };
  }

  // 3) 完全未知的类型也照结构切：交给白名单在校验阶段判「不支持的案件类型」。
  const generic = tail.match(/^([\u4e00-\u9fa5]{1,6}\d{0,4})([\u4e00-\u9fa5]{2,4})(\d{1,6})$/);
  if (generic) {
    return { courtCode: generic[1], caseType: generic[2], serial: generic[3] };
  }
  return null;
}

const EMPTY_PARSED: ParsedCaseNumber = { year: '', courtCode: '', caseType: '', serial: '', raw: '' };

/**
 * 解析案号。永远返回对象（解析失败时字段为空串，raw 为规范化文本），调用方无需判空。
 * 支持：句中出现、括号/无括号、OCR 截断丢「号」、全角字符。
 */
export function parseCaseNumber(raw: string): ParsedCaseNumber {
  const normalized = normalizeCaseNumber(raw);
  if (!normalized) return { ...EMPTY_PARSED };
  const match =
    normalized.match(CASE_NUMBER_STRICT) ||
    normalized.match(CASE_NUMBER_LOOSE) ||
    normalized.match(CASE_NUMBER_TRUNCATED);
  if (!match) return { ...EMPTY_PARSED, raw: normalized };
  const split = splitCaseNumberBody(match[2]);
  if (!split) return { ...EMPTY_PARSED, raw: normalized };
  return {
    year: match[1],
    courtCode: split.courtCode,
    caseType: split.caseType,
    serial: split.serial,
    raw: normalized
  };
}

/**
 * 校验案号结构 + 案件类型白名单 + 法院代字与法院名称的一致性。
 * 只有「结构明确不合法」或「代字与法院分属不同辖区」才返回 ok=false；
 * 法院名称缺失/无法判断时返回 ok=true 并在 reason 里说明未校验。
 */
export function validateCaseNumberWithCourt(
  parts: ParsedCaseNumber | null | undefined,
  courtName: string
): CaseNumberValidation {
  if (!parts || !parts.raw) {
    return { ok: false, reason: '未识别到案号，无法校验' };
  }
  if (!/^\d{4}$/.test(parts.year || '')) {
    return { ok: false, reason: '案号缺少四位年份' };
  }
  if (!parts.courtCode) {
    return { ok: false, reason: '案号缺少法院代字' };
  }
  if (!parts.caseType) {
    return { ok: false, reason: '无法识别案件类型代字（如 民初 / 执 / 财保）' };
  }
  if (!CASE_TYPE_SET.has(parts.caseType)) {
    return {
      ok: false,
      reason: `案件类型「${parts.caseType}」不在白名单内（支持：${CASE_TYPES.join('、')}）`
    };
  }
  if (!/^\d{1,6}$/.test(parts.serial || '')) {
    return { ok: false, reason: '案号缺少流水号' };
  }

  const prefix = courtCodePrefix(parts.courtCode);
  if (!prefix) {
    return { ok: false, reason: '案号法院代字不含中文代字，结构异常' };
  }
  const expected = inferCourtCodePrefix(courtName);
  if (!expected) {
    return {
      ok: true,
      reason: String(courtName || '').trim()
        ? `无法从法院名称「${String(courtName).trim()}」判断代字，本次跳过代字一致性校验`
        : '法院名称为空，本次跳过代字一致性校验'
    };
  }
  if (prefix !== expected) {
    const suggestion = suggestCourtByPrefix(prefix);
    return {
      ok: false,
      reason: `案号法院代字「${prefix}」与法院「${String(courtName).trim()}」不一致（该法院应为「${expected}」）`,
      suggestedCourt: suggestion
    };
  }
  return { ok: true };
}
