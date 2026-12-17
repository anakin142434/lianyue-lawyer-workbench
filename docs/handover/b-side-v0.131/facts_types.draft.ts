// packages/shared/src/types/facts.ts —— 模块 6 事实底座共享类型草案（B 侧提案，待 A 确认命名/分区）
// 说明：本文件位于 docs/handover 下，仅作契约评审稿；落地时按 A 的 types 分区/重导出约定放置并删除本注释。

export type CaseFactType = 'timeline' | 'party' | 'legal_relation' | 'claim' | 'amount' | 'other';
export type CaseFactStatus = 'candidate' | 'confirmed' | 'rejected' | 'stale';
export type CaseFactExtractionRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
export type CaseFactAuditAction = 'create' | 'confirm' | 'reject' | 'edit' | 'restore' | 'mark_stale' | 'delete';
export type FactsExportFormat = 'docx' | 'md' | 'json';

export interface CaseFactSource {
  docId: string;
  page: number;
  quote: string;
  /** 抽取/创建时的文档 sha256；确认与导出前据此判断原文是否变化。 */
  docSha256?: string;
  /** 最近一次逐字校验通过时间（ISO 8601）。 */
  quoteVerifiedAt?: string;
}

export interface CaseFact {
  id: string;
  caseId: string;
  factType: CaseFactType;
  title: string;
  statement: string;
  eventDate?: string;
  normalizedTime?: string;
  subjectRef?: string;
  objectRef?: string;
  source: CaseFactSource;
  confidence?: number;
  status: CaseFactStatus;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  confirmedBy?: string;
  confirmedAt?: string;
  operationId?: string;
}

export interface CaseFactExtractionRun {
  id: string;
  caseId: string;
  docId?: string;
  docSha256?: string;
  status: CaseFactExtractionRunStatus;
  model?: string;
  promptVersion: string;
  candidateCount: number;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  operationId?: string;
  createdAt: string;
}

export interface CaseFactAuditEntry {
  id: string;
  factId?: string;
  caseId: string;
  action: CaseFactAuditAction;
  actor?: string;
  before?: unknown;
  after?: unknown;
  createdAt: string;
}

/** 冲突分组：同一语义槽位存在多个不同取值的候选，系统不预选、不自动择一。 */
export interface CaseFactConflictGroup {
  id: string;
  factType: CaseFactType;
  factIds: string[];
  message: string;
}

export interface CaseFactListResult {
  caseId: string;
  facts: CaseFact[];
  counts: { total: number; byType: Record<CaseFactType, number>; byStatus: Record<CaseFactStatus, number> };
  conflictGroups: CaseFactConflictGroup[];
}

export interface CaseFactValidationIssue {
  field: string;
  code: string;
  message: string;
}

export interface CaseFactValidationResult {
  ok: boolean;
  issues: CaseFactValidationIssue[];
}

export interface CreateCaseFactRequest {
  factType: CaseFactType;
  title: string;
  statement: string;
  eventDate?: string;
  normalizedTime?: string;
  subjectRef?: string;
  objectRef?: string;
  sourceDocId: string;
  sourcePage: number;
  sourceQuote: string;
  confidence?: number;
  operationId?: string;
}

export interface UpdateCaseFactRequest {
  expectedUpdatedAt: string;
  factType?: CaseFactType;
  title?: string;
  statement?: string;
  eventDate?: string | null;
  normalizedTime?: string | null;
  subjectRef?: string | null;
  objectRef?: string | null;
  sourceDocId?: string;
  sourcePage?: number;
  sourceQuote?: string;
  confidence?: number | null;
}

export interface ExtractFactsRequest {
  docIds?: string[];
  promptVersion?: string;
  operationId?: string;
}

export interface ExtractFactsResult {
  runs: Array<Pick<CaseFactExtractionRun, 'id' | 'docId' | 'status'>>;
}

export interface FactsVerifyResult {
  checked: number;
  ok: number;
  stale: number;
  details: Array<{ factId: string; ok: boolean; reason?: string }>;
}

export interface FactsExportResult {
  format: FactsExportFormat;
  /** 仅 confirmed 事实进入导出（模块 7 同样只消费 confirmed）。 */
  factCount: number;
  /** docx/md 落盘时返回登记的文档；json 直接返回内容。 */
  document?: { id: string; relPath: string; fileName: string };
  content?: string;
}
