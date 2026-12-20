import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidence, rank, grouped, roleAt } from './templateEvidence';
const src = [{ name: '材料', text: '〔第 2 页〕 甲公司与乙公司，案号001，备选号002' }];
test('reject invented quotes and ungrounded values, never copy guessed dates', () => {
  const rows = [
    { index: 0, value: '001', source: 0, quote: '案号001' },
    { index: 0, value: '003', source: 0, quote: '案号001' },
    { index: 0, value: '001', source: 0, quote: '案号003' },
    { index: 1, value: '001', source: 0, quote: '案号001' },
  ];
  const hits = evidence(JSON.stringify(rows), src, ['案号', '年']);
  assert.equal(hits.length, 1);
  assert.match(hits[0].location, /2/);
  assert.equal(grouped([...hits, { ...hits[0], value: '002' }])[0].conflict, true);
});
test('document specific ranking and strict roles', () => {
  assert.ok(rank('撤回起诉', '和解协议.pdf') > rank('撤回起诉', '其他.pdf'));
  assert.equal(roleAt('被申请人：【姓名】'), '被申请人');
  assert.equal(roleAt('申请人（签名或者盖章）'), '');
});
