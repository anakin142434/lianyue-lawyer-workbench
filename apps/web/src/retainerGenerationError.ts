/**
 * V-01（v0.139）：委托文书模板缺必需槽位的前端可读化。
 *
 * 服务端契约：HTTP 400，body `{ error, code: "RETAINER_TEMPLATE_SLOT_MISSING", missing: [...], template }`。
 * 界面必须显示模板名与缺失槽位清单；禁止退化成泛化的「系统错误」「生成失败」。
 */
export const RETAINER_TEMPLATE_SLOT_MISSING = 'RETAINER_TEMPLATE_SLOT_MISSING';

export interface RetainerFieldPathIssue {
  field: string;
  label?: string;
  message: string;
  slot?: string;
}

export interface RetainerGenerationErrorInfo {
  kind: 'template_slot_missing' | 'other';
  status?: number;
  code?: string;
  /** 模板名（服务端 template 字段）；缺失时给出可读兜底。 */
  template: string;
  /** 缺失槽位清单（已去空白、去重、保持服务端顺序）。 */
  missing: string[];
  /** v0.171：字段校验的字段定位（preflight 或生成 400 回传）。 */
  fieldPaths: RetainerFieldPathIssue[];
  /** 可直接展示给律师的整句提示。 */
  message: string;
  /** 服务端原始 message，便于排查。 */
  rawMessage: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readFieldPaths(value: unknown): RetainerFieldPathIssue[] {
  if (!Array.isArray(value)) return [];
  const result: RetainerFieldPathIssue[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const field = readString(record.field);
    const message = readString(record.message);
    if (!field || !message) continue;
    const label = readString(record.label);
    const slot = readString(record.slot);
    result.push({ field, ...(label ? { label } : {}), message, ...(slot ? { slot } : {}) });
  }
  return result;
}

function readMissing(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const text = typeof item === 'string' ? item.trim() : '';
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result;
}

export function describeRetainerGenerationError(error: unknown): RetainerGenerationErrorInfo {
  const like = asRecord(error);
  const code = readString(like.code);
  const status = typeof like.status === 'number' && Number.isFinite(like.status) ? like.status : undefined;
  const rawMessage = readString(like.message) || (error instanceof Error ? readString(error.message) : undefined) || '生成委托手续失败';
  const template = readString(like.template) || '未标注模板';
  const missing = readMissing(like.missing);
  const fieldPaths = readFieldPaths(like.fieldPaths);

  const slotMissing = code === RETAINER_TEMPLATE_SLOT_MISSING || (status === 400 && missing.length > 0 && Boolean(readString(like.template)));
  if (slotMissing) {
    const message = missing.length
      ? `委托文书模板「${template}」缺少必需内容：${missing.join('、')}。请补齐后再生成。`
      : `委托文书模板「${template}」缺少必需内容，请补齐后再生成。`;
    return { kind: 'template_slot_missing', status, code, template, missing, fieldPaths, message, rawMessage };
  }

  return {
    kind: 'other',
    status,
    code,
    template,
    missing,
    fieldPaths,
    message: rawMessage,
    rawMessage
  };
}

/** 供界面渲染的缺失槽位清单标题（含模板名）。 */
export function retainerMissingSlotsTitle(info: RetainerGenerationErrorInfo): string {
  if (info.kind !== 'template_slot_missing') return info.message;
  return `模板「${info.template}」缺少以下必需槽位`;
}
