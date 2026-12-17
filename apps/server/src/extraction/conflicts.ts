/**
 * v0.145 抽取管线 · 第六段：跨文件冲突与多案聚类。
 *
 * 1) clusterByCaseNumber：先按案号聚类，用「非引用区」的命中投票定主案号。
 *    「参照/参见/另案」等引用语境里的案号不参与投票（判决书常引他案案号）；
 * 2) detectConflicts：同一字段在不同材料里给出不同取值时产出冲突项，
 *    只并列候选、不选边（具体取哪个由律师在确认表决定）。
 */
import type {
  ProfileCandidate,
  ProfileConflict,
  ProfileExtractionField,
  DocKind
} from '@litigation/shared';
import { normalizeCaseNumber, parseCaseNumber, type ParsedCaseNumber } from '@litigation/shared';

/** 案号命中（供聚类与引用区判定复用）。 */
export interface CaseNumberHit {
  /** 规范化案号（normalizeCaseNumber）。 */
  caseNumber: string;
  /** 原始命中文本。 */
  raw: string;
  source: string;
  pageNumber: number;
  /** 命中处前后 40 字的原文片段（用于确认表展示）。 */
  quote: string;
  /** 是否落在引用区（参照/参见/另案…）。 */
  citation: boolean;
}

export interface CaseNumberCluster {
  caseNumber: string;
  parsed: ParsedCaseNumber;
  /** 参与投票的材料数（同一材料多次出现只算一票）。 */
  votes: number;
  /** 非引用区命中总次数。 */
  occurrences: number;
  /** 出现过的材料（去重）。 */
  materials: string[];
  hits: CaseNumberHit[];
  /** true 表示该案号只出现在引用区，不参与投票。 */
  citationOnly: boolean;
}

export interface CaseNumberClustering {
  /** 主案号（规范化）；无有效投票时为空串。 */
  mainCaseNumber: string;
  mainCluster?: CaseNumberCluster;
  clusters: CaseNumberCluster[];
  /** 是否出现多案（多个案号都有非引用区投票）。 */
  hasMultipleCases: boolean;
  warnings: string[];
}

export interface ClusterPage {
  pageNumber: number;
  text: string;
}

export interface ClusterMaterial {
  id: string;
  /** 展示用来源（相对路径/文件名），缺省用 id。 */
  source?: string;
  pages: ClusterPage[];
  docKind?: DocKind;
}

/** 案号匹配：括号可选，但必须以「号」收尾，避免把日期当案号。 */
const CASE_NUMBER_PATTERN = /[（(]?\s*\d{4}\s*[)）]?\s*[\u4e00-\u9fa5]{1,6}\d{0,4}[\u4e00-\u9fa5]{1,4}\d{1,6}\s*号/g;

/** 引用区关键词：命中前后出现即视为「引用他案」而非本案案号。 */
const CITATION_PATTERN = /参照|参见|另案|他案|关联案|系列案|详见/;

/**
 * 命中是否位于引用区：只看案号**之前** 30 字（参照/参见/另案/详见…）。
 * 不能看之后：「本案案号 X。另案 Y」里 Y 前面的「另案」才是引用标记，
 * 若把 X 之后的文字也算进来，本案案号会被下一句的「另案」误伤。
 */
export function isCitationContext(text: string, index: number, _length = 0): boolean {
  const raw = String(text ?? '');
  const before = raw.slice(Math.max(0, index - 30), Math.max(0, index));
  return CITATION_PATTERN.test(before);
}

/** 扫描一段文本里的全部案号命中。 */
export function collectCaseNumberHits(
  text: string,
  context: { source: string; pageNumber: number }
): CaseNumberHit[] {
  const raw = String(text ?? '');
  const hits: CaseNumberHit[] = [];
  CASE_NUMBER_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CASE_NUMBER_PATTERN.exec(raw)) !== null) {
    const rawNumber = match[0];
    const normalized = normalizeCaseNumber(rawNumber);
    const parsed = parseCaseNumber(normalized);
    // 结构解析不出案件类型的（多半是日期或残句）不算案号。
    if (!parsed.caseType || !parsed.year) continue;
    hits.push({
      caseNumber: normalized,
      raw: rawNumber.trim(),
      source: context.source,
      pageNumber: context.pageNumber,
      quote: raw.slice(Math.max(0, match.index - 20), Math.min(raw.length, match.index + rawNumber.length + 20)).trim(),
      citation: isCitationContext(raw, match.index, rawNumber.length)
    });
    if (match[0].length === 0) CASE_NUMBER_PATTERN.lastIndex += 1;
  }
  return hits;
}

/**
 * 按案号聚类并投票定主案号。
 * 投票口径：同一材料对同一案号只投一票（避免案号在首页反复出现就碾压其他材料），
 * 引用区命中不计票；票数相同则比较非引用区命中次数，再比较首次出现顺序。
 */
export function clusterByCaseNumber(
  materials: ReadonlyArray<ClusterMaterial>
): CaseNumberClustering {
  const byNumber = new Map<string, CaseNumberCluster>();
  const order: string[] = [];

  for (const material of materials || []) {
    const source = material.source || material.id;
    const seenInMaterial = new Set<string>();
    for (const page of material.pages || []) {
      for (const hit of collectCaseNumberHits(page.text, { source, pageNumber: page.pageNumber })) {
        let cluster = byNumber.get(hit.caseNumber);
        if (!cluster) {
          cluster = {
            caseNumber: hit.caseNumber,
            parsed: parseCaseNumber(hit.caseNumber),
            votes: 0,
            occurrences: 0,
            materials: [],
            hits: [],
            citationOnly: true
          };
          byNumber.set(hit.caseNumber, cluster);
          order.push(hit.caseNumber);
        }
        cluster.hits.push(hit);
        if (!hit.citation) {
          cluster.citationOnly = false;
          cluster.occurrences += 1;
          if (!seenInMaterial.has(hit.caseNumber)) {
            seenInMaterial.add(hit.caseNumber);
            cluster.votes += 1;
            cluster.materials.push(source);
          } else if (!cluster.materials.includes(source)) {
            cluster.materials.push(source);
          }
        }
      }
    }
  }

  const clusters = order
    .map((number) => byNumber.get(number)!)
    .sort(
      (left, right) =>
        right.votes - left.votes ||
        right.occurrences - left.occurrences ||
        order.indexOf(left.caseNumber) - order.indexOf(right.caseNumber)
    );

  const voted = clusters.filter((cluster) => cluster.votes > 0);
  const main = voted.length > 0 ? voted[0] : undefined;
  const warnings: string[] = [];
  if (voted.length > 1) {
    warnings.push(
      `材料中出现 ${voted.length} 个非引用区案号，主案号暂取「${main!.caseNumber}」，其余需人工确认是否另案`
    );
  }
  if (!main && clusters.length > 0) {
    warnings.push('全部案号都出现在引用区（参照/参见/另案），未确定主案号');
  }

  return {
    mainCaseNumber: main?.caseNumber ?? '',
    mainCluster: main,
    clusters,
    hasMultipleCases: voted.length > 1,
    warnings
  };
}

/** 冲突检测用的取值归一：NFKC + 去空白 + 小写（只用于比较，不回写展示值）。 */
function normalizeConflictValue(value: string): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\s\u3000]+/g, '')
    .toLowerCase();
}

/** 只有「单值字段」才做冲突检测：当事人本来就是多值，不同姓名不算冲突。 */
const SCALAR_FIELDS: readonly ProfileExtractionField[] = ['caseNumber', 'court', 'causeOfAction'];

const FIELD_LABELS: Record<string, string> = {
  caseNumber: '案号',
  court: '法院',
  causeOfAction: '案由',
  ourParties: '我方当事人',
  opponentParties: '对方当事人',
  thirdParties: '第三人'
};

/**
 * 同字段多来源不一致 → 冲突项（resolution 固定 pending_manual，绝不自动选边）。
 * 只有一处取值时不产出冲突。
 */
export function detectConflicts(candidates: ReadonlyArray<ProfileCandidate>): ProfileConflict[] {
  const conflicts: ProfileConflict[] = [];
  for (const field of SCALAR_FIELDS) {
    const group = (candidates || []).filter((candidate) => candidate.field === field && String(candidate.value || '').trim());
    if (group.length === 0) continue;
    const distinct = new Map<string, ProfileCandidate[]>();
    for (const candidate of group) {
      const key = normalizeConflictValue(candidate.value);
      const bucket = distinct.get(key) ?? [];
      bucket.push(candidate);
      distinct.set(key, bucket);
    }
    if (distinct.size <= 1) continue;
    const values = [...distinct.values()].map((bucket) => bucket[0].value);
    const sources = [...distinct.values()]
      .map((bucket) => bucket[0].source)
      .filter(Boolean)
      .slice(0, 4);
    conflicts.push({
      id: `conflict_${field}`,
      field,
      candidates: [...distinct.values()].flat(),
      message: `${FIELD_LABELS[field] ?? field}在不同材料中出现 ${distinct.size} 个不同取值：${values
        .map((value) => `「${value}」`)
        .join('、')}${sources.length ? `（来源：${sources.join('、')}）` : ''}`,
      resolution: 'pending_manual'
    });
  }
  return conflicts;
}
