/**
 * v0.145 抽取管线 · 第三段：按字段切窗。
 *
 * 「不读全」的关键：在关键页上按字段锚点切出 ≤300 字的窗口，
 * 案号窗 / 法院窗 / 当事人窗 / 落款窗（另补案由窗），每字段最多 3 窗；
 * 全部窗口拼起来不超过 6000 字（改造前整篇上限 24000 字），
 * 超限按「文书类型优先级 × 页序」丢弃并置 truncated=true。
 */
import type { DocKind, ProfileExtractionField } from '@litigation/shared';
import type { ExtractionPage } from './keyPages.js';

export type WindowKind = 'caseNumber' | 'court' | 'party' | 'signature' | 'cause';

export interface FieldWindow {
  windowId: string;
  kind: WindowKind;
  /** 该窗口服务的概况字段（当事人窗同时服务三个当事人字段）。 */
  serves: ProfileExtractionField[];
  pageNumber: number;
  /** 展示用标签，如「案号窗 P1」。 */
  label: string;
  /** 窗口正文（≤300 字），逐字引用只在这个范围内校验。 */
  text: string;
  /** 窗口在整页原文中的起始下标，便于回溯定位。 */
  start: number;
}

export interface FieldWindowSet {
  windows: FieldWindow[];
  totalChars: number;
  truncated: boolean;
  /** 因字数上限被丢弃的窗口标签。 */
  dropped: string[];
}

/** 每字段（每种窗）最多 3 个窗口。 */
export const MAX_WINDOWS_PER_FIELD = 3;
/** 每个窗口最多 300 字。 */
export const MAX_WINDOW_CHARS = 300;
/** 全部材料拼给模型的总上下文上限（改造前为 24000）。 */
export const MAX_CONTEXT_CHARS = 6_000;

interface WindowDef {
  kind: WindowKind;
  serves: ProfileExtractionField[];
  label: string;
  pattern: RegExp;
}

/** 字段锚点表。当事人窗认角色词 + 合同甲乙方，落款窗认具状人/审判人员/日期。 */
const WINDOW_DEFS: readonly WindowDef[] = [
  {
    kind: 'caseNumber',
    serves: ['caseNumber'],
    label: '案号窗',
    pattern: /[（(]\s*\d{4}\s*[)）][^\n]{0,24}?号|案号[:：]?/g
  },
  {
    kind: 'court',
    serves: ['court'],
    label: '法院窗',
    pattern: /人民法院|法院|审判庭|立案庭/g
  },
  {
    kind: 'party',
    serves: ['ourParties', 'opponentParties', 'thirdParties'],
    label: '当事人窗',
    pattern: /(?:原告|被告|第三人|上诉人|被上诉人|申请人|被申请人|被执行人|被告人|自诉人|甲方|乙方|丙方)[:：]/g
  },
  {
    kind: 'signature',
    serves: ['ourParties', 'court'],
    label: '落款窗',
    pattern: /此致|具状人|起诉人|上诉人|审判长|审判员|书记员|委托代理人|年\s*月\s*日/g
  },
  {
    kind: 'cause',
    serves: ['causeOfAction'],
    label: '案由窗',
    pattern: /案由[:：]|纠纷|合同|侵权|借贷|租赁|买卖|劳动争议|服务合同/g
  }
];

/** 每种文书类型内部的窗口优先级（越靠前越先占用 6000 字预算）。 */
const WINDOW_PRIORITY: Record<DocKind, WindowKind[]> = {
  complaint: ['party', 'signature', 'caseNumber', 'court', 'cause'],
  judgment: ['caseNumber', 'court', 'party', 'cause', 'signature'],
  notice: ['caseNumber', 'court', 'party', 'signature', 'cause'],
  summons: ['caseNumber', 'court', 'party', 'signature', 'cause'],
  contract: ['party', 'signature', 'court', 'cause', 'caseNumber'],
  other: ['caseNumber', 'court', 'party', 'signature', 'cause']
};

/** 跨材料的文书类型优先级：法院文书/诉状优先，合同次之，其他最后。 */
const DOC_KIND_PRIORITY: Record<DocKind, number> = {
  complaint: 0,
  judgment: 0,
  notice: 1,
  summons: 1,
  contract: 2,
  other: 3
};

function makeWindow(page: ExtractionPage, def: WindowDef, hitStart: number, hitLength: number): FieldWindow {
  const text = page.text;
  // 锚点前留 110 字上下文（角色词、案号前缀），锚点后留到 300 字为止。
  const start = Math.max(0, hitStart - 110);
  const end = Math.min(text.length, Math.max(hitStart + hitLength + 40, start + 160), start + MAX_WINDOW_CHARS);
  return {
    windowId: `${def.kind}_p${page.pageNumber}_${start}`,
    kind: def.kind,
    serves: def.serves,
    pageNumber: page.pageNumber,
    label: `${def.label} P${page.pageNumber}`,
    text: text.slice(start, end),
    start
  };
}

/** 在给定关键页上切窗（每份文书内部 ≤6000 字预算）。 */
export function buildFieldWindows(
  pages: ReadonlyArray<ExtractionPage> | undefined | null,
  kind: DocKind,
  options: { budget?: number } = {}
): FieldWindowSet {
  const budget = Math.max(MAX_WINDOW_CHARS, Math.trunc(options.budget ?? MAX_CONTEXT_CHARS));
  const orderedPages = [...(pages || [])].sort((left, right) => left.pageNumber - right.pageNumber);
  const byKind = new Map<WindowKind, FieldWindow[]>();

  for (const page of orderedPages) {
    if (!page?.text) continue;
    for (const def of WINDOW_DEFS) {
      const bucket = byKind.get(def.kind) ?? [];
      def.pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = def.pattern.exec(page.text)) !== null) {
        if (bucket.length >= MAX_WINDOWS_PER_FIELD) break;
        // 同一页相邻锚点会切出几乎相同的窗口，按起点距离去重。
        const tooClose = bucket.some(
          (window) => window.pageNumber === page.pageNumber && Math.abs(window.start - Math.max(0, match!.index - 110)) < 120
        );
        if (!tooClose) bucket.push(makeWindow(page, def, match.index, match[0].length));
        if (match[0].length === 0) def.pattern.lastIndex += 1;
      }
      byKind.set(def.kind, bucket);
    }
  }

  const priority = WINDOW_PRIORITY[kind] ?? WINDOW_PRIORITY.other;
  const all: FieldWindow[] = [];
  for (const windowKind of priority) {
    const bucket = byKind.get(windowKind) ?? [];
    bucket.sort((left, right) => left.pageNumber - right.pageNumber || left.start - right.start);
    all.push(...bucket.slice(0, MAX_WINDOWS_PER_FIELD));
  }

  const windows: FieldWindow[] = [];
  const dropped: string[] = [];
  let totalChars = 0;
  for (const window of all) {
    if (windows.length > 0 && totalChars + window.text.length > budget) {
      dropped.push(window.label);
      continue;
    }
    windows.push(window);
    totalChars += window.text.length;
  }

  return { windows, totalChars, truncated: dropped.length > 0, dropped };
}

/** 把窗口渲染成模型可读的窄上下文（每窗一行标题 + 正文）。 */
export function renderWindows(windows: ReadonlyArray<FieldWindow>): string {
  return windows.map((window) => `【${window.label}】\n${window.text}`).join('\n');
}

/** 跨材料切窗计划：材料 → 窗口 → 拼给模型的窄上下文。 */
export interface MaterialWindowInput {
  source: string;
  kind: DocKind;
  pages: ExtractionPage[];
}

export interface MaterialWindowPlan {
  source: string;
  kind: DocKind;
  windows: FieldWindow[];
  text: string;
  chars: number;
}

export interface ContextPlan {
  plans: MaterialWindowPlan[];
  totalChars: number;
  truncated: boolean;
  droppedWindows: string[];
}

/**
 * 多份材料共享 6000 字预算：先按「文书类型优先级」，再按材料给定顺序与页序占用，
 * 放不下的窗口丢弃并记入 droppedWindows（truncated=true）。
 */
export function planFieldWindows(
  materials: ReadonlyArray<MaterialWindowInput>,
  budget: number = MAX_CONTEXT_CHARS
): ContextPlan {
  const ordered = materials
    .map((material, index) => ({ material, index }))
    .sort(
      (left, right) =>
        (DOC_KIND_PRIORITY[left.material.kind] ?? 9) - (DOC_KIND_PRIORITY[right.material.kind] ?? 9) ||
        left.index - right.index
    );

  const plans = new Map<string, MaterialWindowPlan>();
  const droppedWindows: string[] = [];
  let totalChars = 0;
  let truncated = false;

  for (const { material } of ordered) {
    const set = buildFieldWindows(material.pages, material.kind, { budget });
    const kept: FieldWindow[] = [];
    for (const window of set.windows) {
      const cost = window.text.length + window.label.length + 4;
      if (totalChars + cost > budget) {
        droppedWindows.push(window.label);
        truncated = true;
        continue;
      }
      kept.push(window);
      totalChars += cost;
    }
    plans.set(material.source, {
      source: material.source,
      kind: material.kind,
      windows: kept,
      text: renderWindows(kept),
      chars: kept.reduce((sum, window) => sum + window.text.length, 0)
    });
  }

  return {
    plans: materials.map(
      (material) =>
        plans.get(material.source) ?? {
          source: material.source,
          kind: material.kind,
          windows: [],
          text: '',
          chars: 0
        }
    ),
    totalChars,
    truncated,
    droppedWindows
  };
}
