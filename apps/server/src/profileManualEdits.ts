import {
  PROFILE_EXTRACTION_FIELDS,
  type CaseProfile,
  type PartyInfo,
  type ProfileExtractionField
} from '@litigation/shared';
import { getDb } from './db.js';

export interface ProfileFieldManualEdit {
  value: string;
  values?: string[];
  source: 'candidate_accept' | 'manual_edit';
  candidateId?: string;
  decidedAt: string;
  decidedBy: string;
}

export type ProfileFieldManualEdits = Partial<Record<ProfileExtractionField, ProfileFieldManualEdit>>;

const SCALAR_FIELDS = new Set<ProfileExtractionField>(['caseNumber', 'court', 'causeOfAction']);
const PARTY_FIELDS = new Set<ProfileExtractionField>(['ourParties', 'opponentParties', 'thirdParties']);

function normalizeScalar(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePartyNames(parties: readonly PartyInfo[] | undefined): string[] {
  if (!Array.isArray(parties)) return [];
  return parties
    .map((item) => (typeof item?.name === 'string' ? item.name.trim() : ''))
    .filter(Boolean);
}

function sameStringArray(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false;
  }
  return true;
}

function parseProfileJsonObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, unknown>;
}

export function readProfileFieldManualEdits(caseId: string): ProfileFieldManualEdits {
  const db = getDb();
  const row = db.prepare('SELECT profile_json FROM cases WHERE id = ?').get(caseId) as { profile_json?: string } | undefined;
  if (!row?.profile_json) return {};
  try {
    const parsed = parseProfileJsonObject(row.profile_json);
    const edits = parsed.fieldManualEdits;
    if (!edits || typeof edits !== 'object' || Array.isArray(edits)) return {};
    return { ...(edits as ProfileFieldManualEdits) };
  } catch {
    return {};
  }
}

export function writeProfileFieldManualEdits(caseId: string, edits: ProfileFieldManualEdits): void {
  const db = getDb();
  const row = db.prepare('SELECT profile_json FROM cases WHERE id = ?').get(caseId) as { profile_json?: string } | undefined;
  if (!row) return;
  const parsed = parseProfileJsonObject(row.profile_json);
  const nextJson = JSON.stringify({
    ...parsed,
    fieldManualEdits: edits
  });
  // 仅更新 profile_json 中的 fieldManualEdits 键，不改动 cases.updated_at 等其他列
  db.prepare('UPDATE cases SET profile_json = ? WHERE id = ?').run(nextJson, caseId);
}

/**
 * 比对案件资料更新前后的六个可抽字段；仅将真正发生变化的字段写入
 * `cases.profile_json.fieldManualEdits`，供模块 6 画像候选采纳做 409 手填保护。
 */
export function recordManualProfileEditsIfChanged(
  caseId: string,
  before: CaseProfile,
  after: CaseProfile,
  options?: { decidedBy?: string; decidedAt?: string }
): ProfileExtractionField[] {
  const decidedBy = options?.decidedBy?.trim() || 'workbench';
  const decidedAt = options?.decidedAt || new Date().toISOString();
  const changedFields: ProfileExtractionField[] = [];
  const nextEdits: ProfileFieldManualEdits = {};

  for (const field of PROFILE_EXTRACTION_FIELDS) {
    if (SCALAR_FIELDS.has(field)) {
      const prevVal = normalizeScalar(before[field as 'caseNumber' | 'court' | 'causeOfAction']);
      const nextVal = normalizeScalar(after[field as 'caseNumber' | 'court' | 'causeOfAction']);
      if (prevVal !== nextVal) {
        changedFields.push(field);
        nextEdits[field] = {
          value: nextVal,
          source: 'manual_edit',
          decidedAt,
          decidedBy
        };
      }
    } else if (PARTY_FIELDS.has(field)) {
      const prevNames = normalizePartyNames(before[field as 'ourParties' | 'opponentParties' | 'thirdParties']);
      const nextNames = normalizePartyNames(after[field as 'ourParties' | 'opponentParties' | 'thirdParties']);
      if (!sameStringArray(prevNames, nextNames)) {
        changedFields.push(field);
        nextEdits[field] = {
          value: nextNames.join('、'),
          values: nextNames,
          source: 'manual_edit',
          decidedAt,
          decidedBy
        };
      }
    }
  }

  if (changedFields.length === 0) return [];
  const currentEdits = readProfileFieldManualEdits(caseId);
  writeProfileFieldManualEdits(caseId, { ...currentEdits, ...nextEdits });
  return changedFields;
}
