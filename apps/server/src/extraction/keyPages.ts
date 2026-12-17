/**
 * v0.145 抽取管线 · 第一/二段：文书判型之后的「关键页定位」。
 *
 * 口径：不再把整份材料丢给模型，而是先按文书类型挑出最多 3 页关键页。
 * 关键页 = 首页 + 含案号/法院锚点的页 + 末页；首页没有任何锚点时按约定扩到前 3 页。
 * 纯函数、无 IO：服务端管线与测试可直接喂页码数组。
 */
import type { DocKind } from '@litigation/shared';

/** 供管线使用的页（与 DocumentPage 同构的最小子集）。 */
export interface ExtractionPage {
  pageNumber: number;
  text: string;
}

export interface KeyPageSelection {
  /** 选中的关键页（按页码升序）。 */
  pages: ExtractionPage[];
  /** 每页的命中理由（如「首页」「案号页 P2」「末页 P5」），便于回溯。 */
  anchors: string[];
  /** 首页无锚点、按约定扩到前 3 页时为 true。 */
  expandedHead: boolean;
  /** 候选页超过 3 页上限被截断时为 true。 */
  truncated: boolean;
}

/** 每份文书最多取 3 页关键页。 */
export const MAX_KEY_PAGES = 3;

/** 案号锚点：括号年份或「案号」字样。 */
const CASE_NUMBER_ANCHOR = /[（(]\s*\d{4}\s*[)）]|案号[:：]?/;
/** 法院锚点：法院/审判庭等。 */
const COURT_ANCHOR = /人民法院|法院|审判庭|立案庭/;
/** 传票锚点：开庭时间、应到时间。 */
const HEARING_ANCHOR = /传票|开庭时间|应到时间|应到处所/;
/** 裁判文书落款/主文锚点。 */
const JUDGMENT_ANCHOR = /判决如下|裁定如下|审判长|审判员|书记员|本院认为/;
/** 合同/诉状落款锚点。 */
const SIGNATURE_ANCHOR = /此致|具状人|起诉人|上诉人|签字|盖章|年\s*月\s*日/;

function normalizePages(pages: ReadonlyArray<ExtractionPage> | undefined | null): ExtractionPage[] {
  return [...(pages || [])]
    .filter((page) => page && Number.isFinite(Number(page.pageNumber)))
    .map((page) => ({ pageNumber: Math.max(1, Math.trunc(Number(page.pageNumber)) || 1), text: String(page.text ?? '') }))
    .filter((page) => page.text.trim().length > 0)
    .sort((left, right) => left.pageNumber - right.pageNumber);
}

/**
 * 选取关键页。
 * 优先级：首页（无锚点时扩到前 3 页）→ 案号/法院等锚点页 → 末页，最多 3 页。
 * judgment/contract 的末页（裁判结果与落款）排在普通锚点页之前，避免被截断丢掉。
 */
export function selectKeyPages(
  pages: ReadonlyArray<ExtractionPage> | undefined | null,
  kind: DocKind
): KeyPageSelection {
  const ordered = normalizePages(pages);
  if (ordered.length === 0) return { pages: [], anchors: [], expandedHead: false, truncated: false };

  const head = ordered[0];
  const headHasAnchor = CASE_NUMBER_ANCHOR.test(head.text) || COURT_ANCHOR.test(head.text);
  const picked = new Map<number, { page: ExtractionPage; label: string }>();
  const add = (page: ExtractionPage, label: string): void => {
    if (!picked.has(page.pageNumber)) picked.set(page.pageNumber, { page, label });
  };

  if (headHasAnchor) {
    add(head, '首页');
  } else {
    // 首页没有案号/法院锚点（常见于证据材料、合同扫描首页）：扩到前 3 页。
    ordered.slice(0, MAX_KEY_PAGES).forEach((page, index) => {
      add(page, index === 0 ? '首页（无锚点，扩前 3 页）' : '前段页（首页无锚点扩展）');
    });
  }

  const lastPage = ordered[ordered.length - 1];
  const lastFirst = (kind === 'judgment' || kind === 'contract') && lastPage.pageNumber !== head.pageNumber;

  if (lastFirst) add(lastPage, '末页');

  for (const page of ordered) {
    if (picked.size >= MAX_KEY_PAGES) break;
    if (picked.has(page.pageNumber)) continue;
    if (CASE_NUMBER_ANCHOR.test(page.text)) {
      add(page, '案号页');
    } else if (COURT_ANCHOR.test(page.text)) {
      add(page, '法院页');
    } else if (kind === 'judgment' && JUDGMENT_ANCHOR.test(page.text)) {
      add(page, '裁判主文页');
    } else if (kind === 'summons' && HEARING_ANCHOR.test(page.text)) {
      add(page, '开庭信息页');
    } else if ((kind === 'complaint' || kind === 'contract') && SIGNATURE_ANCHOR.test(page.text)) {
      add(page, '落款页');
    }
  }

  if (!lastFirst) add(lastPage, '末页');

  const entries = [...picked.values()];
  const kept = entries.slice(0, MAX_KEY_PAGES);
  return {
    pages: kept.map((entry) => entry.page).sort((left, right) => left.pageNumber - right.pageNumber),
    anchors: kept.map((entry) => `${entry.label} P${entry.page.pageNumber}`),
    expandedHead: !headHasAnchor,
    truncated: entries.length > kept.length
  };
}
