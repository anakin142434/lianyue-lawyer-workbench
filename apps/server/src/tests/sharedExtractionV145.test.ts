import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASE_TYPES,
  PROFILE_EXTRACTION_FIELDS,
  ROLE_MAP,
  classifyDocumentKind,
  isPartyAliasBlacklisted,
  normalizeCaseNumber,
  parseCaseNumber,
  validateCaseNumberWithCourt,
  type ProfileCandidate,
  type ProfileConflict,
  type ProfileExtractionReport
} from '@litigation/shared';

// v0.145 抽取改造共享层回归：案号解析/校验 + 文书判型 + 候选/冲突类型。
// 全部为纯函数，不落盘、不建案，故无需临时存储根。

test('normalizeCaseNumber：NFKC + 全角转半角 + 去空白', () => {
  assert.equal(normalizeCaseNumber('（2025）粤 0307 民初 50070 号'), '(2025)粤0307民初50070号');
  assert.equal(normalizeCaseNumber('（２Ｏ２５）粤Ｏ３０７民初５Ｏ０７０号'), '(2025)粤0307民初50070号');
  assert.equal(normalizeCaseNumber('【2024】沪0104民初8号'), '(2024)沪0104民初8号');
  assert.equal(normalizeCaseNumber(''), '');
});

test('normalizeCaseNumber：易混字只在数字上下文替换，不得全局替换', () => {
  // 纯字母片段不替换
  assert.equal(normalizeCaseNumber('O'), 'O');
  assert.equal(normalizeCaseNumber('AI'), 'AI');
  // 中文代字不受影响
  assert.equal(normalizeCaseNumber('粤0307民初50070号'), '粤0307民初50070号');
  // 同一字母数字片段内出现数字才纠正
  assert.equal(normalizeCaseNumber('（2O26）粤0307民初5O07O号'), '(2026)粤0307民初50070号');
  assert.equal(normalizeCaseNumber('粤00l2民初1号'), '粤0012民初1号');
});

test('parseCaseNumber：切出 year/courtCode/caseType/serial/raw', () => {
  assert.deepEqual(parseCaseNumber('（2025）粤0307民初50070号'), {
    year: '2025',
    courtCode: '粤0307',
    caseType: '民初',
    serial: '50070',
    raw: '(2025)粤0307民初50070号'
  });
  // 无数字代字（最高法）不得被吞进案件类型
  const supreme = parseCaseNumber('（2024）最高法民申1234号');
  assert.equal(supreme.courtCode, '最高法');
  assert.equal(supreme.caseType, '民申');
  assert.equal(supreme.serial, '1234');
  // 两字案件类型优先于一字类型
  assert.equal(parseCaseNumber('（2024）粤0307执异12号').caseType, '执异');
  assert.equal(parseCaseNumber('（2024）粤0307执复12号').caseType, '执复');
  assert.equal(parseCaseNumber('（2024）粤0307财保123号').caseType, '财保');
  // 句中出现、无括号
  const inline = parseCaseNumber('本案案号 2025粤0307民初50070号 所示');
  assert.equal(inline.year, '2025');
  assert.equal(inline.serial, '50070');
  // 日期不得被当成案号
  const date = parseCaseNumber('2025年3月10日开庭');
  assert.equal(date.year, '');
  assert.equal(date.caseType, '');
  // 解析失败返回空对象而不是 null
  const none = parseCaseNumber('传票');
  assert.equal(none.raw, '传票');
  assert.equal(none.caseType, '');
});

test('CASE_TYPES：白名单覆盖民初/民终/民再/民申/执/执异/执复/刑初/刑终/行初/行终/财保', () => {
  for (const type of ['民初', '民终', '民再', '民申', '执', '执异', '执复', '刑初', '刑终', '行初', '行终', '财保']) {
    assert.ok((CASE_TYPES as readonly string[]).includes(type), `缺少案件类型 ${type}`);
  }
});

test('validateCaseNumberWithCourt：类型白名单 + 法院代字一致性', () => {
  const ok = validateCaseNumberWithCourt(parseCaseNumber('（2025）粤0307民初50070号'), '广东省深圳市南山区人民法院');
  assert.equal(ok.ok, true);
  assert.equal(ok.reason, undefined);

  const mismatch = validateCaseNumberWithCourt(parseCaseNumber('（2025）沪0104民初8888号'), '广东省深圳市南山区人民法院');
  assert.equal(mismatch.ok, false);
  assert.match(String(mismatch.reason), /沪/);
  assert.equal(mismatch.suggestedCourt, '上海市辖区人民法院');

  const badType = validateCaseNumberWithCourt(parseCaseNumber('（2025）粤0307商初123号'), '广东省深圳市南山区人民法院');
  assert.equal(badType.ok, false);
  assert.match(String(badType.reason), /商初/);

  const noCourt = validateCaseNumberWithCourt(parseCaseNumber('（2025）粤0307民初50070号'), '');
  assert.equal(noCourt.ok, true);
  assert.match(String(noCourt.reason), /跳过/);

  const empty = validateCaseNumberWithCourt(parseCaseNumber('传票'), '广东省深圳市南山区人民法院');
  assert.equal(empty.ok, false);
});

test('classifyDocumentKind：docType > 文件名 > 首页特征词', () => {
  // docType 优先，即使文件名是别的东西
  assert.equal(classifyDocumentKind({ docType: '开庭传票与举证通知书', fileName: '判决书.pdf' }), 'summons');
  assert.equal(classifyDocumentKind({ docType: '民事判决书' }), 'judgment');
  assert.equal(classifyDocumentKind({ docType: '受理案件通知书' }), 'notice');
  assert.equal(classifyDocumentKind({ docType: '财产保全申请书' }), 'complaint');
  assert.equal(classifyDocumentKind({ docType: '建设工程施工合同' }), 'contract');
  // docType 判不出才降级到文件名
  assert.equal(classifyDocumentKind({ docType: '扫描件', fileName: '20260115_民事起诉状_华兴建工.txt' }), 'complaint');
  assert.equal(classifyDocumentKind({ docType: '', fileName: '20260122_开庭传票与举证通知书_徐汇法院.txt' }), 'summons');
  // 都判不出再看首页特征词
  assert.equal(
    classifyDocumentKind({ firstPageText: '湖南省长沙市天心区人民法院\n民事判决书\n本院于2026年1月5日公开开庭审理了本案' }),
    'judgment'
  );
  assert.equal(classifyDocumentKind({ firstPageText: '开庭传票\n应到时间：2026年3月10日 09:30' }), 'summons');
  assert.equal(classifyDocumentKind({ fileName: '银行回单.pdf' }), 'other');
});

test('ROLE_MAP：按文书类型给出我方/对方/第三人角色词', () => {
  assert.deepEqual(Object.keys(ROLE_MAP).sort(), ['complaint', 'contract', 'judgment', 'notice', 'other', 'summons']);
  assert.ok(ROLE_MAP.complaint.ours.includes('原告'));
  assert.ok(ROLE_MAP.complaint.opponent.includes('被告'));
  assert.ok(ROLE_MAP.summons.ours.includes('被告'));
  for (const kind of Object.keys(ROLE_MAP) as Array<keyof typeof ROLE_MAP>) {
    assert.ok(ROLE_MAP[kind].ours.length > 0, `${kind} 缺我方角色词`);
    assert.ok(ROLE_MAP[kind].opponent.length > 0, `${kind} 缺对方角色词`);
  }
});

test('isPartyAliasBlacklisted：代称词不得作为当事人候选', () => {
  for (const alias of ['上述被告', '第三人', '前述当事人', '被告', '原告', '原告方', '上述第三人', '双方当事人', '该公司']) {
    assert.equal(isPartyAliasBlacklisted(alias), true, `${alias} 应被判为代称`);
  }
  // 「上述被告张三」剥离限定词与角色词后仍有真实名称，不得误杀
  for (const name of ['张三', '深圳市华兴建设工程有限公司', '上述被告张三', '被告李四', '法定代表人王五']) {
    assert.equal(isPartyAliasBlacklisted(name), false, `${name} 不应被判为代称`);
  }
});

test('ProfileExtractionReport：保留既有字段并追加候选/冲突/告警', () => {
  const candidate: ProfileCandidate = {
    id: 'c1',
    field: 'caseNumber',
    value: '(2025)粤0307民初50070号',
    status: 'pending',
    confidence: 0.9,
    quote: '案号：（2025）粤0307民初50070号',
    quoteVerified: true,
    page: 1,
    source: '04_法院程序文件/01_立案与传票通知/受理案件通知书.pdf',
    docKind: 'notice',
    locatorLabel: '首页抬头'
  };
  const conflict: ProfileConflict = {
    id: 'f1',
    field: 'caseNumber',
    candidates: [candidate],
    message: '案号存在 1 个取值',
    resolution: 'pending_manual'
  };
  const report: ProfileExtractionReport = {
    profile: {
      caseId: 'case-1',
      caseName: '甲诉乙',
      caseNumber: '',
      court: '',
      causeOfAction: '',
      stage: '',
      ourPosition: 'plaintiff',
      ourParties: [],
      opponentParties: [],
      thirdParties: [],
      templateKey: 'civil_first',
      autoArchiveThreshold: 0.8,
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    updatedFields: [],
    sourceDocumentCount: 1,
    diskReadCount: 1,
    sources: [{ field: 'caseNumber', source: '受理案件通知书.pdf', quote: '（2025）粤0307民初50070号' }],
    message: '待确认 1 项',
    conflicts: [conflict],
    candidates: [candidate],
    rejected: [{ field: 'court', value: '本院', source: '判决书.pdf', reason: '命中代称词' }],
    warnings: ['关键页未定位：证据材料.pdf'],
    truncated: false
  };
  // 既有六个字段保持原名原义
  assert.equal(report.sourceDocumentCount, 1);
  assert.deepEqual(report.sources[0].field, 'caseNumber');
  // 追加字段可按契约读到
  assert.equal(report.conflicts[0].candidates[0].id, 'c1');
  assert.equal(report.rejected[0].reason, '命中代称词');
  assert.equal(report.truncated, false);
  assert.equal(PROFILE_EXTRACTION_FIELDS.length, 6);
});
