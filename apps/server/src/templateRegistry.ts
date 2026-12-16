import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import type {
  RetainerDocumentKind,
  RetainerTemplateGenerationRecord,
  RetainerTemplateRegistryEntry,
  RetainerTemplateRegistryReport,
  RetainerTemplateSnapshot
} from '@litigation/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '..');
const REGISTRY_PATH = path.join(SERVER_ROOT, 'assets', 'templates', 'registry.json');
const TEMPLATES_DIR = path.join(SERVER_ROOT, 'vendor', 'litigation-retainer-generator', 'assets', 'templates');

export const RETAINER_TEMPLATE_REGISTRY_PATH = REGISTRY_PATH;
export const RETAINER_TEMPLATES_DIR = TEMPLATES_DIR;
export const TEMPLATE_GENERATIONS_DIRNAME = 'template-generations';

interface RawRegistry {
  schemaVersion: number;
  registryVersion: string;
  generatorVersion: string;
  generatedAt: string;
  templates: RetainerTemplateRegistryEntry[];
}

function readRawRegistry(): RawRegistry {
  const raw = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8')) as RawRegistry;
  if (!raw || !Array.isArray(raw.templates)) throw new Error('模板注册表格式无效');
  return raw;
}

function templateXmlText(absPath: string): string {
  const entries = unzipSync(fs.readFileSync(absPath));
  return Object.entries(entries)
    .filter(([name]) => name.endsWith('.xml'))
    .map(([, data]) => strFromU8(data))
    .join('\n');
}

function listActualTemplateFiles(): string[] {
  const files: string[] = [];
  if (!fs.existsSync(TEMPLATES_DIR)) return files;
  for (const profile of fs.readdirSync(TEMPLATES_DIR).sort()) {
    const dir = path.join(TEMPLATES_DIR, profile);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const fileName of fs.readdirSync(dir).sort()) {
      if (fileName.toLowerCase().endsWith('.docx')) files.push(`${profile}/${fileName}`);
    }
  }
  return files;
}

/** 校验注册表与实际模板文件：缺文件、hash 不一致、未登记文件、缺必需槽位。 */
export function verifyRetainerTemplateRegistry(): RetainerTemplateRegistryReport['verification'] {
  const raw = readRawRegistry();
  const registeredPaths = new Set<string>();
  const missingFiles: string[] = [];
  const hashMismatches: string[] = [];
  const missingRequiredSlots: Array<{ key: string; slots: string[] }> = [];
  for (const entry of raw.templates) {
    registeredPaths.add(entry.relativePath);
    const abs = path.join(TEMPLATES_DIR, ...entry.relativePath.split('/'));
    if (!fs.existsSync(abs)) {
      missingFiles.push(entry.relativePath);
      continue;
    }
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    if (sha256 !== entry.sha256) hashMismatches.push(entry.relativePath);
    if (entry.requiredSlots.length) {
      let text = '';
      try {
        text = templateXmlText(abs);
      } catch {
        // 损坏的 docx 也要明确报告为缺槽位，避免静默通过。
      }
      const missing = entry.requiredSlots.filter((slot) => !text.includes(slot));
      if (missing.length) missingRequiredSlots.push({ key: entry.key, slots: missing });
    }
  }
  const unregisteredFiles = listActualTemplateFiles().filter((rel) => !registeredPaths.has(rel));
  return {
    ok: missingFiles.length === 0 && hashMismatches.length === 0 && unregisteredFiles.length === 0 && missingRequiredSlots.length === 0,
    missingFiles,
    hashMismatches,
    unregisteredFiles,
    missingRequiredSlots
  };
}

export function getRetainerTemplateRegistryVersion(): string {
  return readRawRegistry().registryVersion;
}

export function getRetainerTemplateRegistryReport(): RetainerTemplateRegistryReport {
  const raw = readRawRegistry();
  return {
    registryVersion: raw.registryVersion,
    generatorVersion: raw.generatorVersion,
    generatedAt: raw.generatedAt,
    templates: raw.templates,
    verification: verifyRetainerTemplateRegistry()
  };
}

export function resolveRetainerTemplateProfile(input: {
  caseType: 'civil' | 'criminal' | 'legal_counsel';
  partyType?: 'individual' | 'organization';
  feeType?: 'fixed' | 'semi-risk';
}): string {
  if (input.caseType === 'legal_counsel') return '常年法律顾问';
  if (input.caseType === 'criminal') return '刑事';
  const party = input.partyType === 'organization' ? '公司' : '个人';
  const fee = input.feeType === 'semi-risk' ? '半风险' : '固定';
  return `${party}-${fee}`;
}

export function selectRetainerTemplates(input: {
  caseType: 'civil' | 'criminal' | 'legal_counsel';
  partyType?: 'individual' | 'organization';
  feeType?: 'fixed' | 'semi-risk';
  documentKinds?: RetainerDocumentKind[];
}): RetainerTemplateSnapshot[] {
  const profile = resolveRetainerTemplateProfile(input);
  const raw = readRawRegistry();
  const wanted = input.documentKinds?.length ? new Set(input.documentKinds) : null;
  return raw.templates
    .filter((entry) => entry.profile === profile && (!wanted || wanted.has(entry.kind as RetainerDocumentKind)))
    .map((entry) => ({
      key: entry.key,
      profile: entry.profile,
      fileName: entry.fileName,
      kind: entry.kind,
      role: entry.role,
      version: entry.version,
      sha256: entry.sha256
    }));
}

export function templateGenerationRecordsDir(caseRootPath: string): string {
  return path.join(caseRootPath, '.litigation_index', TEMPLATE_GENERATIONS_DIRNAME);
}

export function listTemplateGenerationRecords(caseId: string, caseRootPath: string): RetainerTemplateGenerationRecord[] {
  const dir = templateGenerationRecordsDir(caseRootPath);
  if (!fs.existsSync(dir)) return [];
  const records: RetainerTemplateGenerationRecord[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    try {
      const record = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8')) as RetainerTemplateGenerationRecord;
      if (record && record.caseId === caseId && typeof record.id === 'string') records.push(record);
    } catch {
      // 损坏的留痕文件不阻断其余记录读取；不做静默删除。
    }
  }
  return records.sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
}

/**
 * 写入本地生成留痕（.litigation_index/template-generations/*.json）。
 * 注意：A 的规范化迁移基座（B1）尚未合入，本版先以案内本机 JSON 留痕并对外暴露同一套记录结构；
 * 待 B1 就绪后改为登记表，不改变接口字段。
 */
export function writeTemplateGenerationRecord(
  caseId: string,
  caseRootPath: string,
  record: Omit<RetainerTemplateGenerationRecord, 'id' | 'caseId' | 'createdAt'> & { createdAt?: string }
): RetainerTemplateGenerationRecord | undefined {
  try {
    const dir = templateGenerationRecordsDir(caseRootPath);
    fs.mkdirSync(dir, { recursive: true });
    const createdAt = record.createdAt || new Date().toISOString();
    const id = `tplgen_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const full: RetainerTemplateGenerationRecord = { ...record, id, caseId, createdAt };
    const file = path.join(dir, `${id}.json`);
    fs.writeFileSync(file, JSON.stringify(full, null, 2), { encoding: 'utf-8', flag: 'wx' });
    return full;
  } catch {
    // 留痕写失败不回滚已生成文书、不伪报生成失败；返回 undefined 由调用方省略 recordId。
    return undefined;
  }
}
