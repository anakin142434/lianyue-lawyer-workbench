import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import type { DocumentStructure } from '../wechatChannel/documentIntake.js';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'appeal-candidate-test-'));
process.env.WECHAT_CHANNEL_DATA_ROOT = path.join(tmpRoot, 'wechat');
process.env.CASE_STORAGE_ROOT = path.join(tmpRoot, 'cases');
process.env.DEEPSEEK_API_KEY = '';

const {
  computeAppealDeadlineDate,
  extractFirstInstanceAppealDeadline,
  isFirstInstanceJudgmentDoc,
  todayLocalIso
} = await import('../appealCandidate.js');
const { runDocumentIntake } = await import('../wechatChannel/documentIntake.js');
const { appendCourtIntakeBatch, handlePendingCourtIntakeReply } = await import('../wechatChannel/courtArchive.js');
const { commitIntakeAssignments } = await import('../intakeEngine.js');
const { createNewCase, computeSha256, closeAllCaseWatchers } = await import('../caseManager.js');
const { closeDb } = await import('../db.js');

const creds = {
  botToken: 'token',
  ilinkBotId: 'bot',
  baseUrl: 'https://example.invalid',
  ilinkUserId: 'user',
  boundAt: new Date().toISOString()
};

after(async () => {
  await closeAllCaseWatchers();
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

function makeJudgmentStructure(overrides: Partial<DocumentStructure> = {}): DocumentStructure {
  return {
    isCourtDocument: true,
    docType: '民事一审判决书',
    summary: '黄伟俊诉王路民间借贷纠纷一审判决',
    caseNumber: '（2025）粤0307民初50070号',
    court: '深圳市龙岗区人民法院',
    parties: ['黄伟俊', '王路'],
    hearing: { date: null, time: null, place: null, quote: null },
    preservation: {
      explicitExpiryDate: null,
      propertyType: null,
      propertySummary: null,
      court: null,
      notes: null,
      quote: null
    },
    relationAnalysis: '一审民事判决',
    ...overrides
  };
}

test('民事一审判决：明示收到/送达日按 +15 日计算，缺失时按回退基准日暂算并提示核准', () => {
  const explicit = extractFirstInstanceAppealDeadline(
    '本院收到2026年12月10日送达的民事判决书，如不服本判决，可在判决书送达之日起十五日内递交上诉状。',
    { docType: '民事判决书', caseLabel: '黄伟俊诉王路' }
  );
  assert.ok(explicit);
  assert.equal(explicit.eventType, '上诉');
  assert.equal(explicit.days, 15);
  assert.equal(explicit.baseDate, '2026-12-10');
  assert.equal(explicit.baseDateExplicit, true);
  assert.equal(explicit.eventDate, '2026-12-25');
  assert.deepEqual(explicit.remindBeforeDays, [10, 5, 3, 1]);
  assert.equal(explicit.isCriminal, false);
  assert.match(explicit.notes, /明确收到\/送达日 2026-12-10/);

  const fallback = extractFirstInstanceAppealDeadline('收到一审判决，设置上诉期待办', {
    fallbackBaseDate: '2026-12-19'
  });
  assert.ok(fallback);
  assert.equal(fallback.baseDateExplicit, false);
  assert.equal(fallback.baseDate, '2026-12-19');
  assert.equal(fallback.eventDate, '2027-01-03');
  assert.match(fallback.notes, /请立即改期核准/);
});

test('二审/终审/再审判决及非判决文书（含财产保全裁定）绝不生成上诉期或推算保全到期', () => {
  assert.equal(isFirstInstanceJudgmentDoc('广东省高级人民法院民事判决书（2026）粤民终83号'), false);
  assert.equal(extractFirstInstanceAppealDeadline('本判决为终审判决', { docType: '民事判决书' }), null);
  assert.equal(extractFirstInstanceAppealDeadline('（2026）粤民再12号民事判决书'), null);
  assert.equal(extractFirstInstanceAppealDeadline('民事裁定书，冻结被告银行账户', { docType: '保全裁定书' }), null);
  assert.equal(extractFirstInstanceAppealDeadline('开庭传票，应到时间2027年1月5日'), null);
});

test('刑事一审判决按法定 10 日计算并提示刑诉法第 230 条', () => {
  const criminal = extractFirstInstanceAppealDeadline('刑事判决书，如不服本判决可在接到判决书的第二日起十日内上诉。', {
    docType: '刑事一审判决书',
    fallbackBaseDate: '2026-12-19'
  });
  assert.ok(criminal);
  assert.equal(criminal.isCriminal, true);
  assert.equal(criminal.days, 10);
  assert.equal(criminal.eventDate, '2026-12-29');
  assert.deepEqual(criminal.remindBeforeDays, [7, 3, 1]);
  assert.match(criminal.notes, /230 条/);
});

test('微信文书识别：民事一审判决自动登记 +15 日上诉期待办，二审判决不登记', async () => {
  const f1 = path.join(tmpRoot, 'first-judgment.pdf');
  const f2 = path.join(tmpRoot, 'second-judgment.pdf');
  fs.writeFileSync(f1, '%PDF-1.7');
  fs.writeFileSync(f2, '%PDF-1.7');

  const createdDeadlines: Array<Record<string, unknown>> = [];
  const createDeadlineFn = ((input: Record<string, unknown>) => {
    createdDeadlines.push(input);
    return { id: `dl_${createdDeadlines.length}` } as never;
  }) as never;

  const cases = [
    { id: 'case_hwj', name: '黄伟俊诉王路民间借贷纠纷', caseNumber: '（2025）粤0307民初50070号' }
  ];

  const r1 = await runDocumentIntake({
    filePath: f1,
    fileName: '一审判决书.pdf',
    from: 'u-appeal',
    creds,
    batchId: 'batch-appeal-1',
    trackDecision: true,
    ensureProcessingTodo: true,
    extractText: async () => ({
      text: '深圳市龙岗区人民法院民事判决书（2025）粤0307民初50070号。如不服本判决，可以在判决书送达之日起十五日内递交上诉状。',
      usedOcr: false
    }),
    extractStructure: async () => makeJudgmentStructure(),
    cases,
    createDeadlineFn,
    caseDirectoriesFn: () => ['法院文件']
  });

  const expectedDate = computeAppealDeadlineDate(todayLocalIso(), 15);
  assert.equal(r1.ok, true);
  assert.equal(r1.tracked?.appealDeadline?.eventDate, expectedDate);
  const appealTodo = createdDeadlines.find((item) => item.eventType === '上诉');
  assert.ok(appealTodo, '一审判决应自动创建上诉期待办');
  assert.equal(appealTodo.eventDate, expectedDate);
  assert.deepEqual(appealTodo.remindBeforeDays, [10, 5, 3, 1]);

  createdDeadlines.length = 0;
  const r2 = await runDocumentIntake({
    filePath: f2,
    fileName: '二审判决书.pdf',
    from: 'u-appeal',
    creds,
    batchId: 'batch-appeal-2',
    trackDecision: true,
    ensureProcessingTodo: true,
    extractText: async () => ({
      text: '广东省高级人民法院民事判决书（2026）粤民终83号。本判决为终审判决。',
      usedOcr: false
    }),
    extractStructure: async () =>
      makeJudgmentStructure({ docType: '民事二审判决书', caseNumber: '（2026）粤民终83号' }),
    cases,
    createDeadlineFn,
    caseDirectoriesFn: () => ['法院文件']
  });

  assert.equal(r2.ok, true);
  assert.equal(r2.tracked?.appealDeadline, null);
  assert.equal(createdDeadlines.some((item) => item.eventType === '上诉'), false);
});

test('微信未精确匹配案件的一审判决归档时，将 appealDeadline 转入案件待办', async () => {
  const f = path.join(tmpRoot, 'unmatched-first.pdf');
  fs.writeFileSync(f, '%PDF-1.7');
  const expectedDate = computeAppealDeadlineDate(todayLocalIso(), 15);
  appendCourtIntakeBatch('u-appeal-archive', {
    id: 'batch-appeal-arch',
    createdAt: new Date().toISOString(),
    status: 'awaiting_decision',
    targetCaseId: 'case_hwj',
    targetCaseName: '黄伟俊诉王路民间借贷纠纷',
    items: [
      {
        id: 'i1',
        fileName: '一审判决书.pdf',
        filePath: f,
        status: 'ready',
        docType: '民事一审判决书',
        caseNumber: '（2025）粤0307民初50070号',
        todoIds: ['st_1'],
        todoTitles: ['一审判决上诉期届满'],
        standaloneSourceId: 'wechat-intake:abcdef123456',
        appealDeadline: {
          eventDate: expectedDate,
          baseDate: todayLocalIso(),
          days: 15,
          title: '一审判决上诉期届满：黄伟俊诉王路民间借贷纠纷',
          notes: '法定上诉期 15 日'
        }
      }
    ]
  });

  const movedDeadlines: Array<Record<string, unknown>> = [];
  const res = await handlePendingCourtIntakeReply({
    text: '归档',
    from: 'u-appeal-archive',
    deps: {
      cases: [{ id: 'case_hwj', name: '黄伟俊诉王路民间借贷纠纷', caseNumber: '（2025）粤0307民初50070号' }],
      archiveFile: (async (input: { caseId: string; fileName?: string }) => ({
        caseId: input.caseId,
        relPath: `法院文件/${input.fileName}`
      })) as never,
      listCaseDirectoriesFn: () => ['法院文件'],
      createDeadlineFn: ((input: Record<string, unknown>) => {
        movedDeadlines.push(input);
        return { id: `dl_${movedDeadlines.length}` } as never;
      }) as never,
      completeStandaloneFn: () => 1
    }
  });
  assert.equal(res.handled, true);
  const movedAppeal = movedDeadlines.find((item) => item.eventType === '上诉');
  assert.ok(movedAppeal);
  assert.equal(movedAppeal.eventDate, expectedDate);
});

test('跨案投递 commitIntakeAssignments：一审判决入卷自动生成 +15 日上诉期待办', async () => {
  const createdCase = createNewCase({
    caseName: '测试一审判决案',
    caseNumber: '（2026）粤0307民初999号',
    ourPosition: 'plaintiff'
  });
  const intakeId = 'intake-appeal-001';
  const stagingDir = path.join(process.env.CASE_STORAGE_ROOT!, '.intake_staging', intakeId);
  fs.mkdirSync(stagingDir, { recursive: true });
  const raw = Buffer.from('%PDF-1.7 test judgment');
  fs.writeFileSync(path.join(stagingDir, 'raw.pdf'), raw);
  const bundle = {
    rawFileName: 'raw.pdf',
    sha256: computeSha256(raw),
    mimeType: 'application/pdf',
    item: {
      intakeId,
      originalFileName: '（2026）粤0307民初999号民事判决书.pdf',
      ext: '.pdf',
      sizeBytes: raw.length,
      pageCount: 1,
      parseStatus: 'ready',
      docType: '民事一审判决书',
      suggestedFileName: '民事判决书.pdf',
      targetFolderPath: '04_法院程序文件/03_裁定书与判决书',
      matchConfidence: 1,
      matchReason: '案号精确匹配',
      preservationExpiries: []
    },
    pages: [
      {
        pageNumber: 1,
        text: '深圳市龙岗区人民法院民事判决书。如不服本判决，可以在判决书送达之日起十五日内向本院递交上诉状。'
      }
    ]
  };
  fs.writeFileSync(path.join(stagingDir, 'bundle.json'), JSON.stringify(bundle));

  const written: Array<Record<string, unknown>> = [];
  const res = await commitIntakeAssignments(
    [
      {
        intakeId,
        caseId: createdCase.profile.caseId,
        targetFolderPath: '04_法院程序文件/03_裁定书与判决书',
        fileName: '民事判决书.pdf'
      }
    ],
    (input) => {
      written.push(input as unknown as Record<string, unknown>);
      return { id: `dl_${written.length}` };
    }
  );
  assert.equal(res.results[0].ok, true, res.results[0].error);
  assert.equal(res.results[0].appealError, undefined);
  assert.equal(written.length, 1);
  assert.equal(written[0].eventType, '上诉');
  assert.equal(written[0].eventDate, computeAppealDeadlineDate(todayLocalIso(), 15));
  assert.deepEqual(written[0].remindBeforeDays, [10, 5, 3, 1]);
});
