/**
 * 一审判决法定上诉期提醒计算器。
 *
 * 业务口径：
 * - 民事 / 行政（及未标明刑事的）一审判决：默认按收到/送达日起 **15 日**计算上诉期届满提醒（《民诉法》第 171 条、《行诉法》第 85 条）；
 * - 刑事一审判决（正文含「刑事判决书」或「十日内」）：法定上诉期为 **10 日**（《刑诉法》第 230 条），避免错误给出 15 日误导律师；
 * - 二审/终审/再审判决不生成上诉期待办；
 * - 红线隔离：本模块**仅**适用于一审判决法定上诉期，严禁用于推算任何财产保全到期日。
 */

export const FIRST_INSTANCE_APPEAL_DAYS = 15;
export const CRIMINAL_FIRST_INSTANCE_APPEAL_DAYS = 10;

export interface AppealDeadlineCandidate {
  eventType: '上诉';
  title: string;
  /** 收到/送达基准日（YYYY-MM-DD） */
  baseDate: string;
  /** 是否取自正文/原话明确的签收或送达日期 */
  baseDateExplicit: boolean;
  /** 法定上诉期天数（民事/行政 15，刑事 10） */
  days: number;
  /** 届满日期（YYYY-MM-DD） */
  eventDate: string;
  remindBeforeDays: number[];
  isCriminal: boolean;
  notes: string;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function todayLocalIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** 按日历日加减天数（使用 UTC 避免夏令时偏移）。 */
export function computeAppealDeadlineDate(baseIsoDate: string, days = FIRST_INSTANCE_APPEAL_DAYS): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseIsoDate || '').trim());
  if (!m) throw new Error(`无效的基准日期：${baseIsoDate}`);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function resolveCalendarIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** 识别「收到 / 送达 / 签收」等明确基准日期。 */
export function extractExplicitReceiptDate(text: string): string | null {
  const patterns = [
    /(20\d{2})\s*[-年/.]\s*(\d{1,2})\s*[-月/.]\s*(\d{1,2})\s*日?\s*(?:收到|送达|签收|宣判)/,
    /(?:收到|送达|签收|宣判)(?:日期|时间)?[：:为于在]?\s*(20\d{2})\s*[-年/.]\s*(\d{1,2})\s*[-月/.]\s*(\d{1,2})\s*日?/
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (!match) continue;
    const iso = resolveCalendarIso(Number(match[1]), Number(match[2]), Number(match[3]));
    if (iso) return iso;
  }
  return null;
}

const FINAL_OR_APPEAL_JUDGMENT_RE =
  /(?:二审|终审|再审)(?:民事|行政|刑事)?判决|本判决为终审判决|[\(（]\d{4}[\)）][\u4e00-\u9fa5]{1,8}(?:民终|行终|刑终|民再|行再|刑再|民申)/;

const FIRST_INSTANCE_JUDGMENT_RE =
  /一审(?:民事|行政|刑事)?判决|(?:民事|行政|刑事)判决书|如不服本判决/;

const CRIMINAL_JUDGMENT_RE = /刑事判决书|刑事一审判决|十日内.*上诉/;

export function isFirstInstanceJudgmentDoc(
  text: string,
  docType?: string | null,
  fileName?: string | null
): boolean {
  const combined = `${docType || ''}\n${fileName || ''}\n${text || ''}`;
  if (!/判决/.test(combined)) return false;
  if (FINAL_OR_APPEAL_JUDGMENT_RE.test(combined)) return false;
  if (/如不服本判决.{0,60}上诉/.test(combined)) return true;
  return FIRST_INSTANCE_JUDGMENT_RE.test(combined);
}

/**
 * 从文书正文或自然语言指令提取一审判决上诉期待办候选。
 * 非一审判决返回 null；二审/终审/再审判决返回 null。
 */
export function extractFirstInstanceAppealDeadline(
  text: string,
  options: {
    docType?: string | null;
    fileName?: string | null;
    /** 缺少明确送达/签收日时的回退基准日（通常取今天或收件日 YYYY-MM-DD） */
    fallbackBaseDate?: string;
    caseLabel?: string;
    now?: Date;
  } = {}
): AppealDeadlineCandidate | null {
  if (!isFirstInstanceJudgmentDoc(text, options.docType, options.fileName)) return null;
  const combined = `${options.docType || ''}\n${options.fileName || ''}\n${text || ''}`;
  const isCriminal = CRIMINAL_JUDGMENT_RE.test(combined) && !/十五日|15\s*日/.test(combined);
  const days = isCriminal ? CRIMINAL_FIRST_INSTANCE_APPEAL_DAYS : FIRST_INSTANCE_APPEAL_DAYS;
  const explicitBase = extractExplicitReceiptDate(text);
  const baseDate = explicitBase || options.fallbackBaseDate || todayLocalIso(options.now);
  const eventDate = computeAppealDeadlineDate(baseDate, days);
  const suffix = options.caseLabel ? `：${options.caseLabel}` : '';
  const baseNote = explicitBase
    ? `依据明确收到/送达日 ${baseDate} + ${days} 日计算`
    : `按收件/登记日 ${baseDate} + ${days} 日暂算（如实际送达回证/电子送达日不同，请立即改期核准）`;
  const lawNote = isCriminal
    ? '刑事一审判决法定上诉期为 10 日（《刑事诉讼法》第 230 条）'
    : '一审判决法定上诉期 15 日（《民事诉讼法》第 171 条 / 《行政诉讼法》第 85 条）';
  return {
    eventType: '上诉',
    title: `一审判决上诉期届满${suffix}`,
    baseDate,
    baseDateExplicit: Boolean(explicitBase),
    days,
    eventDate,
    remindBeforeDays: isCriminal ? [7, 3, 1] : [10, 5, 3, 1],
    isCriminal,
    notes: `${lawNote}；${baseNote}`
  };
}
