import test from 'node:test';
import assert from 'node:assert/strict';
import { selectKeyPages } from '../extraction/keyPages.js';
import { buildFieldWindows, planFieldWindows, MAX_WINDOW_CHARS, MAX_WINDOWS_PER_FIELD, MAX_CONTEXT_CHARS } from '../extraction/fieldWindows.js';
import { verifyQuotes } from '../extraction/quoteVerify.js';
import { clusterByCaseNumber, detectConflicts } from '../extraction/conflicts.js';

// v0.145 extraction pure-logic regression (key pages / field windows / quote verification / case-number clustering / conflicts).

test('selectKeyPages：首页 + 含案号页 + 末页，且每份文书不超过 3 页', () => {
  const selection = selectKeyPages(
    [
      { pageNumber: 1, text: '湖南省长沙市天心区人民法院\n民事判决书' },
      { pageNumber: 2, text: '案号：（2025）湘0102民初88号，原告张三。' },
      { pageNumber: 3, text: '本院查明部分，内容与案号无关。' },
      { pageNumber: 4, text: '判决如下：驳回原告全部诉讼请求。审判员 王五' }
    ],
    'judgment'
  );
  assert.deepEqual(selection.pages.map((page) => page.pageNumber), [1, 2, 4]);
  assert.equal(selection.pages.length <= 3, true);
  assert.ok(selection.anchors.some((anchor) => anchor.includes('案号页')));
  assert.equal(selection.expandedHead, false);
});

test('selectKeyPages：首页无锚点自动扩到前 3 页', () => {
  const selection = selectKeyPages(
    [
      { pageNumber: 1, text: '证据材料清单（第一页）' },
      { pageNumber: 2, text: '证据材料续页（第二页）' },
      { pageNumber: 3, text: '证据材料续页（第三页）' },
      { pageNumber: 4, text: '证据材料末页' }
    ],
    'other'
  );
  assert.deepEqual(selection.pages.map((page) => page.pageNumber), [1, 2, 3]);
  assert.equal(selection.expandedHead, true);
  assert.ok(selection.anchors.some((anchor) => anchor.includes('扩前 3 页')));
});

// ─── ③ 切窗 ────────────────────────────────────────────────────────────────

test('buildFieldWindows：每窗 ≤300 字、每字段 ≤3 窗', () => {
  const longText = Array.from({ length: 12 }, (_, index) => `第${index + 1}段：人民法院审理本案，案号：（2025）粤0307民初50${index}号。原告张三，被告李四。`).join('\n');
  const set = buildFieldWindows([{ pageNumber: 1, text: longText }], 'judgment');
  assert.ok(set.windows.length > 0);
  for (const window of set.windows) {
    assert.ok(window.text.length <= MAX_WINDOW_CHARS, `窗口 ${window.label} 超过 ${MAX_WINDOW_CHARS} 字`);
  }
  const perKind = new Map<string, number>();
  for (const window of set.windows) perKind.set(window.kind, (perKind.get(window.kind) ?? 0) + 1);
  for (const [kind, count] of perKind) {
    assert.ok(count <= MAX_WINDOWS_PER_FIELD, `${kind} 窗口数 ${count} 超过 ${MAX_WINDOWS_PER_FIELD}`);
  }
});

test('planFieldWindows：总上下文 ≤6000 字，超限置 truncated', () => {
  const longText = Array.from(
    { length: 12 },
    (_, index) => `第${index + 1}段：人民法院审理本案，案号：（2025）粤0307民初50${index}号。原告：张三，被告：李四。此致。`
  ).join('\n');
  const plan = planFieldWindows([
    { source: 'a/判决书.txt', kind: 'judgment', pages: [{ pageNumber: 1, text: longText }] },
    { source: 'b/传票.txt', kind: 'summons', pages: [{ pageNumber: 1, text: longText }] },
    { source: 'c/合同.txt', kind: 'contract', pages: [{ pageNumber: 1, text: longText }] }
  ]);
  assert.ok(plan.totalChars <= MAX_CONTEXT_CHARS, `上下文 ${plan.totalChars} 超过 ${MAX_CONTEXT_CHARS}`);
  assert.equal(plan.truncated, true);
  assert.ok(plan.droppedWindows.length > 0);
  assert.ok(plan.plans.some((item) => item.windows.length > 0));
});

// ─── ⑤ 逐字引用校验 ────────────────────────────────────────────────────────

test('verifyQuotes：归一化后逐字命中保留 offset，未命中进 rejected', () => {
  const windows = buildFieldWindows([{ pageNumber: 2, text: '案号：（2025）粤0307民初50070号\n原告：张三' }], 'notice');
  const hit = verifyQuotes(
    [{ field: 'caseNumber', source: '受理通知书.txt', quote: '（2025）粤 0307 民初 50070 号' }],
    windows.windows
  );
  assert.equal(hit.verified.length, 1);
  assert.equal(hit.rejected.length, 0);
  assert.equal(hit.verified[0].pageNumber, 2);
  assert.ok(hit.verified[0].offset >= 0);

  const miss = verifyQuotes(
    [{ field: 'caseNumber', source: '受理通知书.txt', quote: '（2025）京0105民初1号' }],
    windows.windows
  );
  assert.equal(miss.verified.length, 0);
  assert.equal(miss.rejected.length, 1);
  assert.match(miss.rejected[0].reason, /逐字/);
});

// ─── ⑥ 聚类与冲突 ──────────────────────────────────────────────────────────

test('clusterByCaseNumber：引用区（参照/参见/另案）内的案号不参与投票', () => {
  const clustering = clusterByCaseNumber([
    {
      id: 'doc1',
      source: '判决书.txt',
      pages: [
        {
          pageNumber: 1,
          text: '本案案号：（2025）粤0307民初50070号。另案（2024）沪0115民初123号的裁判理由与本案无关。'
        }
      ]
    }
  ]);
  assert.equal(clustering.mainCaseNumber, '(2025)粤0307民初50070号');
  const other = clustering.clusters.find((cluster) => cluster.caseNumber.includes('沪0115'));
  assert.ok(other);
  assert.equal(other!.citationOnly, true);
  assert.equal(other!.votes, 0);
  assert.equal(clustering.hasMultipleCases, false);
});

test('clusterByCaseNumber：两份材料各持不同案号 → 判为多案', () => {
  const clustering = clusterByCaseNumber([
    { id: 'doc1', source: '判决书.txt', pages: [{ pageNumber: 1, text: '（2025）粤0307民初50070号 民事判决书' }] },
    { id: 'doc2', source: '传票.txt', pages: [{ pageNumber: 1, text: '（2024）粤0307民初999号 传票 应到时间' }] }
  ]);
  assert.equal(clustering.hasMultipleCases, true);
  assert.ok(clustering.clusters.filter((cluster) => cluster.votes > 0).length >= 2);
  assert.ok(clustering.warnings.some((warning) => warning.includes('主案号')));
});

test('detectConflicts：同字段多来源不一致产出冲突，不选边', () => {
  const conflicts = detectConflicts([
    {
      id: 'c1',
      field: 'court',
      value: '上海市浦东新区人民法院',
      status: 'pending',
      confidence: 0.9,
      quote: '',
      quoteVerified: false,
      page: 1,
      source: 'a.txt'
    },
    {
      id: 'c2',
      field: 'court',
      value: '上海市徐汇区人民法院',
      status: 'pending',
      confidence: 0.8,
      quote: '',
      quoteVerified: false,
      page: 1,
      source: 'b.txt'
    }
  ]);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].field, 'court');
  assert.equal(conflicts[0].resolution, 'pending_manual');
  assert.equal(conflicts[0].chosenCandidateId, undefined);
  assert.equal(conflicts[0].candidates.length, 2);
});
