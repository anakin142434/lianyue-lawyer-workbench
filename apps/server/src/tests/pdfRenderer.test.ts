import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { removeTempDir } from './helpers/winCompat.js';

// 独立设置根，避免 import config 时碰到真实台账。
process.env.CASE_STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-pdf-renderer-'));
const {
  getPdfRendererStatus,
  renderPdfFirstPagesToPngs,
  resetPdfRendererCache,
  resolvePdftoppmBin
} = await import('../docParser.js');

const originalPdftoppmBin = process.env.PDFTOPPM_BIN;
const cleanup: string[] = [];

after(async () => {
  if (originalPdftoppmBin === undefined) delete process.env.PDFTOPPM_BIN;
  else process.env.PDFTOPPM_BIN = originalPdftoppmBin;
  resetPdfRendererCache();
  for (const dir of cleanup) await removeTempDir(dir);
});

test('PDFTOPPM_BIN 指向存在的文件时优先使用显式配置', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-pdftoppm-'));
  cleanup.push(dir);
  const fake = path.join(dir, 'pdftoppm.exe');
  fs.writeFileSync(fake, 'stub');
  process.env.PDFTOPPM_BIN = fake;
  resetPdfRendererCache();

  assert.deepEqual(resolvePdftoppmBin(), { file: fake, kind: 'pdftoppm-env' });
  const status = await getPdfRendererStatus(true);
  assert.equal(status.ok, true);
  assert.equal(status.kind, 'pdftoppm-env');
});

test('PDFTOPPM_BIN 指向不存在的路径时明确报错，不静默回退', async () => {
  process.env.PDFTOPPM_BIN = path.join(os.tmpdir(), 'definitely-missing-' + process.pid, 'pdftoppm.exe');
  resetPdfRendererCache();

  assert.throws(() => resolvePdftoppmBin(), /PDFTOPPM_BIN/);
  const status = await getPdfRendererStatus(true);
  assert.equal(status.ok, false);
  assert.match(status.detail || '', /PDFTOPPM_BIN/);
});

test('显式配置无效时渲染直接报错，并提示修复方式', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-pdf-invalid-'));
  cleanup.push(dir);
  const pdfPath = path.join(dir, 'one-page.pdf');
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 400]);
  fs.writeFileSync(pdfPath, await pdf.save());

  process.env.PDFTOPPM_BIN = path.join(dir, 'missing.exe');
  resetPdfRendererCache();

  await assert.rejects(
    () => renderPdfFirstPagesToPngs(pdfPath, dir, 2),
    /PDFTOPPM_BIN/
  );
});

test('未配置 PDFTOPPM_BIN 时给出可用的渲染器或可操作的缺失说明', async () => {
  delete process.env.PDFTOPPM_BIN;
  resetPdfRendererCache();
  const status = await getPdfRendererStatus(true);
  if (status.ok) {
    assert.notEqual(status.kind, 'none');
    assert.ok(status.detail && status.detail.length > 0);
  } else {
    assert.equal(status.kind, 'none');
    assert.match(status.detail || '', /PDFTOPPM_BIN|pymupdf/);
  }
});
