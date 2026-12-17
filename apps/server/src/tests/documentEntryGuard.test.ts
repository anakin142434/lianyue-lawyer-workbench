import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, Packer, Paragraph } from 'docx';
import { PDFDocument } from 'pdf-lib';
import { removeTempDir } from './helpers/winCompat.js';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-doc-entry-guard-')));
process.env.CASE_STORAGE_ROOT = root;

const { createNewCase, closeAllCaseWatchers } = await import('../caseManager.js');
const { registerCaseFile, readWordContent, saveWordContent } = await import('../wordEditor.js');
const { parseDocumentForUse, policyForDocumentUse } = await import('../documentAccess.js');
const { ensureDocxPreviewFile, parseDocumentFile, setDocumentParseExternalCallObserver } = await import('../docParser.js');
const { serveSuperDocFile, saveSuperDocFile } = await import('../superdocEditor.js');
const { readTextContent, saveTextContent } = await import('../textEditor.js');

let externalCalls: string[] = [];
setDocumentParseExternalCallObserver((kind) => externalCalls.push(kind));

after(async () => {
  setDocumentParseExternalCallObserver(null);
  await closeAllCaseWatchers();
  await removeTempDir(root);
});

function conflictStatus(error: unknown): number | undefined {
  const value = error as { statusCode?: number; status?: number };
  return value?.statusCode ?? value?.status;
}

test('C1 策略表：预览/登记/重解析均显式禁止 OCR 与视觉模型', () => {
  for (const use of ['preview', 'register', 'reparsePreview'] as const) {
    assert.deepEqual(policyForDocumentUse(use), { allowOcr: false, allowVision: false }, use);
  }
  assert.deepEqual(policyForDocumentUse('ocr'), { allowOcr: true, allowVision: true });
});

test('C1 守卫：预览/登记/重解析/Word与TXT读写/SuperDoc 读写均不触发 OCR 或视觉模型', async () => {
  externalCalls = [];
  const created = createNewCase({ caseName: 'C1文档入口守卫测试案' });
  const caseId = created.profile.caseId;
  const dir = path.join(created.rootPath, '07_客户补充材料');
  fs.mkdirSync(dir, { recursive: true });

  const pdf = await PDFDocument.create();
  pdf.addPage([420, 600]);
  pdf.addPage([420, 600]);
  const pdfPath = path.join(dir, '扫描件.pdf');
  fs.writeFileSync(pdfPath, await pdf.save());
  const imagePath = path.join(dir, '照片.png');
  fs.writeFileSync(imagePath, Buffer.from('not-a-real-png'));

  const docx = new Document({ sections: [{ children: [new Paragraph('初始条款')] }] });
  const docxPath = path.join(dir, '合同.docx');
  fs.writeFileSync(docxPath, await Packer.toBuffer(docx));

  const txtPath = path.join(dir, '记录.txt');
  fs.writeFileSync(txtPath, '初始记录');

  const previewPdf = await registerCaseFile(caseId, '07_客户补充材料/扫描件.pdf', { previewOnly: true });
  assert.equal(previewPdf.document.parseStatus, 'ready');
  assert.match(previewPdf.document.visualNotes || '', /未调用视觉模型或 OCR/);

  const reparse = await parseDocumentForUse('reparsePreview', {
    absPath: pdfPath,
    fileName: '扫描件.pdf',
    ext: '.pdf',
    mimeType: 'application/pdf',
    cacheDir: path.join(created.rootPath, '.litigation_index')
  });
  assert.equal(reparse.parseStatus, 'ready');
  assert.match(reparse.visualNotes || '', /未调用视觉模型或 OCR/);

  const imagePreview = await parseDocumentForUse('register', {
    absPath: imagePath,
    fileName: '照片.png',
    ext: '.png',
    mimeType: 'image/png',
    cacheDir: path.join(created.rootPath, '.litigation_index')
  });
  assert.match(imagePreview.visualNotes || '', /未调用视觉模型或 OCR/);

  const registeredWord = await registerCaseFile(caseId, '07_客户补充材料/合同.docx', { previewOnly: true });
  const docxPreviewPath = await ensureDocxPreviewFile(docxPath, '.docx', path.join(created.rootPath, '.litigation_index'));
  assert.equal(docxPreviewPath, docxPath);
  const wordRead = await readWordContent(registeredWord.document.id);
  assert.match(wordRead.text, /初始条款/);
  const served = await serveSuperDocFile(registeredWord.document.id);
  const before = fs.readFileSync(docxPath);
  await assert.rejects(saveSuperDocFile(registeredWord.document.id, await Packer.toBuffer(docx), '0'.repeat(64)), (error) => conflictStatus(error) === 409);
  assert.deepEqual(fs.readFileSync(docxPath), before);
  const savedSuper = await saveSuperDocFile(registeredWord.document.id, await Packer.toBuffer(docx), served.sourceSha);
  assert.equal(fs.existsSync(savedSuper.backupPath), true);

  const freshWord = await readWordContent(registeredWord.document.id);
  const savedWord = await saveWordContent(registeredWord.document.id, '正文级保存后的条款', freshWord.sourceSha);
  assert.equal(fs.existsSync(savedWord.backupPath), true);
  assert.ok(savedWord.pages.some((page) => page.text.includes('正文级保存后的条款')));

  const registeredText = await registerCaseFile(caseId, '07_客户补充材料/记录.txt', { previewOnly: true });
  const defaultRegisteredPath = path.join(dir, '登记默认.txt');
  fs.writeFileSync(defaultRegisteredPath, '默认登记文本');
  const defaultRegistered = await registerCaseFile(caseId, '07_客户补充材料/登记默认.txt');
  assert.equal(defaultRegistered.document.parseStatus, 'ready');
  const textRead = await readTextContent(registeredText.document.id);
  const savedText = await saveTextContent(registeredText.document.id, '更新记录', textRead.sourceSha);
  assert.notEqual(savedText.document.sha256, registeredText.document.sha256);

  assert.deepEqual(externalCalls, [], '预览/登记/重解析/编辑读写的 OCR 与视觉模型调用次数必须为 0');
});

test('C1 守卫：策略禁止 OCR 时强制 forceOcr 直接报错，不静默外呼', async () => {
  externalCalls = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-doc-policy-'));
  const pdf = await PDFDocument.create();
  pdf.addPage([420, 600]);
  const absPath = path.join(dir, '扫描件.pdf');
  fs.writeFileSync(absPath, await pdf.save());
  try {
    await assert.rejects(
      parseDocumentFile({
        absPath,
        fileName: '扫描件.pdf',
        ext: '.pdf',
        mimeType: 'application/pdf',
        cacheDir: dir,
        forceOcr: true,
        allowOcr: false,
        allowVision: false
      }),
      /不允许调用 OCR/
    );
    assert.deepEqual(externalCalls, []);
  } finally {
    await removeTempDir(dir);
  }
});

test('C1 路由层守卫：register-file / reparse / docx-preview / word-content / superdoc-file 均零 OCR/视觉调用', async () => {
  externalCalls = [];
  const created = createNewCase({ caseName: 'C1路由守卫测试案' });
  const caseId = created.profile.caseId;
  const dir = path.join(created.rootPath, '07_客户补充材料');
  fs.mkdirSync(dir, { recursive: true });
  const pdf = await PDFDocument.create();
  pdf.addPage([420, 600]);
  fs.writeFileSync(path.join(dir, '路由扫描.pdf'), await pdf.save());
  const word = new Document({ sections: [{ children: [new Paragraph('路由词条')] }] });
  fs.writeFileSync(path.join(dir, '路由合同.docx'), await Packer.toBuffer(word));

  const { createApp } = await import('../index.js');
  const app = await createApp();
  const writeHeaders = { host: '127.0.0.1:3090', 'x-litigation-workbench': '1' };
  try {
    const registerRes = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseId}/register-file`,
      headers: writeHeaders,
      payload: { relPath: '07_客户补充材料/路由扫描.pdf', previewOnly: true }
    });
    assert.equal(registerRes.statusCode, 200, registerRes.body);
    assert.equal(registerRes.json().document.parseStatus, 'ready');

    const registerWord = await app.inject({
      method: 'POST',
      url: `/api/cases/${caseId}/register-file`,
      headers: writeHeaders,
      payload: { relPath: '07_客户补充材料/路由合同.docx', previewOnly: true }
    });
    assert.equal(registerWord.statusCode, 200, registerWord.body);
    const docId = registerWord.json().document.id;

    const reparse = await app.inject({ method: 'POST', url: `/api/documents/${docId}/reparse`, headers: writeHeaders });
    assert.equal(reparse.statusCode, 200, reparse.body);

    const preview = await app.inject({ method: 'GET', url: `/api/documents/${docId}/docx-preview` });
    assert.equal(preview.statusCode, 200);
    assert.equal(preview.rawPayload[0] === 0x50 && preview.rawPayload[1] === 0x4b, true);

    const wordContent = await app.inject({ method: 'GET', url: `/api/documents/${docId}/word-content` });
    assert.equal(wordContent.statusCode, 200, wordContent.body);
    assert.match(wordContent.json().text, /路由词条/);

    const superdoc = await app.inject({ method: 'GET', url: `/api/documents/${docId}/superdoc-file` });
    assert.equal(superdoc.statusCode, 200);
    assert.match(String(superdoc.headers['x-source-sha'] || ''), /^[a-f0-9]{64}$/);

    assert.deepEqual(externalCalls, [], '路由层预览/登记/重解析/读取不得触发 OCR 或视觉模型');
  } finally {
    await app.close();
  }
});
