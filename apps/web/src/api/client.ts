import type { CaseDocument, RetainerFieldIssue } from '@litigation/shared';

export interface LedgerStatus {
  initialized: boolean;
  rootPath: string;
  recommendedRoot: string;
  hasExistingData: boolean;
  files: Record<string, boolean>;
  storageInNutstore?: boolean;
  nutstoreWarning?: string;
}

export const BASE = '';

export class ApiError extends Error {
  readonly missing?: string[];
  readonly template?: string;
  readonly requestId?: string;
  readonly field?: string;
  readonly fieldPaths?: RetainerFieldIssue[];
  readonly details: Record<string, unknown>;

  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.details = details;
    this.missing = Array.isArray(details.missing) ? details.missing.filter((item): item is string => typeof item === 'string') : undefined;
    this.template = typeof details.template === 'string' ? details.template : undefined;
    this.requestId = typeof details.requestId === 'string' ? details.requestId : undefined;
    this.field = typeof details.field === 'string' ? details.field : undefined;
    this.fieldPaths = Array.isArray(details.fieldPaths) ? (details.fieldPaths as RetainerFieldIssue[]) : undefined;
  }
}

export interface CaseActivationToken {
  caseId: string;
  epoch: number;
}

export class StaleCaseResponseError extends Error {
  constructor() {
    super('旧案件响应已过期：当前案件已切换，结果不得写入新案件');
    this.name = 'StaleCaseResponseError';
  }
}

/** One activation epoch shared by every case-scoped async operation. */
export class CaseActivationEpoch {
  private epoch = 0;
  private activeCaseId: string | null = null;

  get currentCaseId(): string | null { return this.activeCaseId; }

  activate(caseId: string): CaseActivationToken {
    this.activeCaseId = caseId;
    return { caseId, epoch: ++this.epoch };
  }

  current(): CaseActivationToken | null {
    return this.activeCaseId ? { caseId: this.activeCaseId, epoch: this.epoch } : null;
  }

  invalidate(): void {
    this.activeCaseId = null;
    this.epoch += 1;
  }

  isCurrent(token: CaseActivationToken): boolean {
    return token.epoch === this.epoch && token.caseId === this.activeCaseId;
  }

  async guard<T>(token: CaseActivationToken, response: Promise<T>): Promise<T> {
    const value = await response;
    if (!this.isCurrent(token)) throw new StaleCaseResponseError();
    return value;
  }
}

export function selectCurrentCaseDocument(
  documents: CaseDocument[],
  selectedDocId: string | null,
  currentCaseId: string | null
): CaseDocument | null {
  if (!selectedDocId || !currentCaseId) return null;
  return documents.find((doc) => doc.id === selectedDocId && doc.caseId === currentCaseId) || null;
}

export const CHAT_CANCEL_REQUEST_FAILED = 'chat-cancel-request-failed';
export const CHAT_CASE_ACTIVATION_ABORT = 'chat-case-activation';
export const CHAT_CANCEL_CONFIRMED = 'chat-cancel-confirmed';

export async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    ...init,
    // X-Litigation-Direct-User：本机 UI 人工直连标识，agent 通道不携带；
    // 服务端据此区分「律师手动操作」与「agent 自主操作」，后者才过高危审批。
    headers: { 'X-Litigation-Workbench': '1', 'X-Litigation-Direct-User': '1', ...(init?.headers || {}) }
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    let message = txt;
    let code: string | undefined;
    let details: Record<string, unknown> = {};
    try {
      const body = JSON.parse(txt);
      message = body.message || body.error || txt;
      code = typeof body.code === 'string' ? body.code : undefined;
      details = body && typeof body === 'object' ? body as Record<string, unknown> : {};
    } catch { /* plain-text response */ }
    throw new ApiError(message || `HTTP ${res.status}`, res.status, code, details);
  }
  return res.json() as Promise<T>;
}
