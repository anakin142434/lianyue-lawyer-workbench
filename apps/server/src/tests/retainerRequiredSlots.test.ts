import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeTempDir } from './helpers/winCompat.js';
import { execPythonAsync } from '../pythonRuntime.js';

/**
 * v0.136 G-01：模板漏掉必需槽位必须报错，不得静默出件。
 *
 * 夹具（tests/fixtures/retainer_required_slots_check.py）复制一份内置模板，
 * 分别删除个人-固定分支的 {{PARTY_DETAILS}} 与 {{CASE_NO}}，再走真实 CLI 生成；
 * 未改动模板作为对照，必须成功且成件里真的有逐人明细与案号。
 * 全流程离屏（输出到 dist-portable/.e2e），不写案卷根、不联网。
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.resolve(here, '..', '..', 'vendor', 'litigation-retainer-generator');
const fixture = path.join(here, 'fixtures', 'retainer_required_slots_check.py');
const workRoot = path.resolve(
  here, '..', '..', '..', '..',
  'dist-portable', '.e2e', 'fix-v0136', 'tmp-retainer-slots-' + process.pid
);

interface SlotCaseResult {
  success: boolean;
  errors: string[];
  files: Record<string, string>;
  /** v0.139 V-01：缺槽位结构化回传字段。 */
  errorKind: string | null;
  missingSlots: string[];
  template: string | null;
  code: string | null;
}

interface SlotReport {
  removedPartyDetails: number;
  removedCaseNo: number;
  pristine: SlotCaseResult;
  missingPartyDetails: SlotCaseResult;
  missingCaseNo: SlotCaseResult;
  pristineHasPartyDetail: boolean;
  pristineHasCaseNo: boolean;
}

test('模板缺必需槽位（{{PARTY_DETAILS}} / {{CASE_NO}}）必须失败，不得静默出件', async () => {
  fs.mkdirSync(workRoot, { recursive: true });
  try {
    const { stdout } = await execPythonAsync(['-B', fixture, vendorDir, workRoot], {
      maxBuffer: 16 * 1024 * 1024,
      timeout: 180_000,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' }
    });
    const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop();
    assert.ok(line, '夹具必须输出一行 JSON：' + stdout.slice(0, 500));
    const report = JSON.parse(line) as SlotReport;

    assert.equal(report.removedPartyDetails, 1, '夹具应真的从授权委托书模板删除 {{PARTY_DETAILS}}');
    assert.equal(report.removedCaseNo, 1, '夹具应真的从所函模板删除 {{CASE_NO}}');

    // 对照：未改动模板正常出件，且逐人明细/案号确实写进成件（证明校验不是空转）。
    assert.equal(report.pristine.success, true, '未改动模板不得被新校验误杀：' + report.pristine.errors.join('；'));
    assert.equal(report.pristineHasPartyDetail, true, '授权委托书应包含逐人身份证号明细');
    assert.equal(report.pristineHasCaseNo, true, '所函应包含真实案号');

    // 缺槽 1：模板删掉 {{PARTY_DETAILS}} → 必须报错，不能出件。
    assert.equal(report.missingPartyDetails.success, false, '缺 {{PARTY_DETAILS}} 必须失败');
    assert.match(report.missingPartyDetails.errors.join('\n'), /PARTY_DETAILS/);
    assert.deepEqual(report.missingPartyDetails.files, {}, '失败时不得产出任何成件');

    // 缺槽 2：模板删掉 {{CASE_NO}} → 必须报错。
    assert.equal(report.missingCaseNo.success, false, '缺 {{CASE_NO}} 必须失败');
    assert.match(report.missingCaseNo.errors.join('\n'), /CASE_NO/);
    assert.deepEqual(report.missingCaseNo.files, {}, '失败时不得产出任何成件');

    // v0.139 V-01：缺槽位必须是结构化错误（服务端据此返回 400 + 错误码），不能只是自由文本。
    assert.equal(report.missingPartyDetails.errorKind, 'system', '缺槽位仍属 system 类别，但必须带结构化缺槽字段');
    assert.deepEqual(report.missingPartyDetails.missingSlots, ['{{PARTY_DETAILS}}'], '必须精确回传缺了哪些槽位');
    assert.equal(report.missingPartyDetails.template, '02民事授权委托书.docx', '必须回传缺槽位的模板文件名');
    assert.equal(report.missingPartyDetails.code, 'RETAINER_TEMPLATE_SLOT_MISSING');
    assert.deepEqual(report.missingCaseNo.missingSlots, ['{{CASE_NO}}']);
    assert.equal(report.missingCaseNo.template, '04律师事务所函.docx');
    assert.equal(report.missingCaseNo.code, 'RETAINER_TEMPLATE_SLOT_MISSING');

    // 对照：正常模板不得带缺槽字段（不能把「正常出件」也标成模板缺槽）。
    assert.deepEqual(report.pristine.missingSlots, [], '正常出件不得带缺槽列表');
    assert.equal(report.pristine.code, null);
    assert.equal(report.pristine.template, null);
  } finally {
    await removeTempDir(workRoot);
  }
});
