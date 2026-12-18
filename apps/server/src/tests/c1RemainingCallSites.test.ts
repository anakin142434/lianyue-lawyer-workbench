import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { CaseProfile } from '@litigation/shared';
import { removeTempDir } from './helpers/winCompat.js';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-c1-remaining-')));
process.env.CASE_STORAGE_ROOT = root;
process.env.WECHAT_CHANNEL_DATA_ROOT = path.join(root, 'wechat-private');

const { setDocumentParseExternalCallObserver } = await import('../docParser.js');
const { verifyCaseNumbersOnDisk } = await import('../caseNumberIndex.js');
const { buildFileSummary } = await import('../wechatChannel/fileSummary.js');
const { runDocumentIntake } = await import('../wechatChannel/documentIntake.js');
const { closeDb } = await import('../db.js');

let externalCalls: string[] = [];
setDocumentParseExternalCallObserver((kind) => externalCalls.push(kind));

beforeEach(() => {
  externalCalls = [];
});

after(async () => {
  setDocumentParseExternalCallObserver(null);
  closeDb();
  await removeTempDir(root);
});

function readSource(relPath: string): string {
  return readFileSync(fileURLToPath(new URL(relPath, import.meta.url)), 'utf8');
}

async function writeTextPdf(absPath: string): Promise<void> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([420, 600]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText('Plaintiff Alpha Corp hereby notifies the court that all procedural requirements are observed on time.', {
    x: 24,
    y: 540,
    size: 9,
    font,
    lineHeight: 12,
    maxWidth: 360
  });
  fs.writeFileSync(absPath, await pdf.save());
}

test('C1 剩余调用点：caseNumberIndex 核验只走本地 preview 文本层', async () => {
  const caseDir = path.join(root, 'case-number-candidate');
  fs.mkdirSync(caseDir, { recursive: true });
  fs.writeFileSync(path.join(caseDir, '证据.txt'), '本案案号：（2026）沪0115民初123号', 'utf-8');
  const hit = await verifyCaseNumbersOnDisk({
    fullText: '（2026）沪0115民初123号',
    candidates: [{
      profile: {
        caseId: 'case_number_candidate_1',
        caseName: '案号核验候选案',
        caseNumber: '',
        court: '',
        causeOfAction: '',
        stage: '一审',
        ourPosition: 'plaintiff',
        ourParties: [],
        opponentParties: [],
        thirdParties: [],
        templateKey: 'civil_first',
        autoArchiveThreshold: 0.85,
        updatedAt: '2026-12-18T00:00:00.000Z'
      } as CaseProfile,
      rootPath: caseDir
    }]
  });
  assert.equal(hit?.caseId, 'case_number_candidate_1');
  assert.deepEqual(externalCalls, []);
});

test('C1 剩余调用点：微信文件摘要本地解析零 OCR/视觉外呼', async () => {
  const pdfPath = path.join(root, 'summary-fixture.pdf');
  await writeTextPdf(pdfPath);
  const summary = await buildFileSummary(pdfPath, '摘要材料.pdf', {
    summarizeWithModel: async () => '本地摘要'
  });
  assert.equal(summary, '本地摘要');
  assert.deepEqual(externalCalls, []);
});

test('C1 剩余调用点：微信文书处理本地文字层优先且零 OCR/视觉外呼', async () => {
  const pdfPath = path.join(root, 'intake-fixture.pdf');
  await writeTextPdf(pdfPath);
  const result = await runDocumentIntake({
    filePath: pdfPath,
    fileName: '法院文书.pdf',
    from: 'wx-c1-test',
    creds: {
      botToken: 'token',
      ilinkBotId: 'bot',
      baseUrl: 'https://example.invalid',
      ilinkUserId: 'user',
      boundAt: new Date().toISOString()
    },
    send: (async () => undefined) as never,
    extractStructure: async () => null,
    cases: []
  });
  assert.equal(result.ok, false);
  assert.match(result.text, /已读取正文/);
  assert.deepEqual(externalCalls, []);
});

test('C1 剩余调用点：intakeEngine 与 routes/intake 显式区分 OCR/本地登记策略', () => {
  const engine = readSource('../intakeEngine.ts');
  const route = readSource('../routes/intake.ts');
  for (const source of [engine, route]) {
    assert.match(source, /parseDocumentForUse\('ocr'/);
    assert.match(source, /parseDocumentForUse\('register'/);
    assert.doesNotMatch(source, /\bparseDocumentFile\(/);
  }
  const documentIntake = readSource('../wechatChannel/documentIntake.ts');
  assert.match(documentIntake, /parseDocumentForUse\('preview'/);
  assert.doesNotMatch(documentIntake, /\bparseDocumentFile\(/);
  const fileSummary = readSource('../wechatChannel/fileSummary.ts');
  assert.match(fileSummary, /parseDocumentForUse\('preview'/);
  assert.doesNotMatch(fileSummary, /\bparseDocumentFile\(/);
  const caseNumber = readSource('../caseNumberIndex.ts');
  assert.match(caseNumber, /parseDocumentForUse\('preview'/);
  assert.doesNotMatch(caseNumber, /\bparseDocumentFile\(/);
});
