import test from 'node:test';
import assert from 'node:assert/strict';
import { changed, revision } from './revision';
import { applySuggestion } from './drafting';
test('保留两端相同内容，突出增删改和 Unicode 字符', () => {
  assert.deepEqual(changed('甲方支付款项', '甲方给付款项'), ['甲方', '支', '给', '付款项']);
  assert.deepEqual(changed('同意', '不同意'), ['', '', '不', '同意']);
  assert.deepEqual(changed('请即付', '请付'), ['请', '即', '', '付']);
  assert.deepEqual(changed('😀甲', '😁甲'), ['', '😀', '😁', '甲']);
});
test('仅替换选段，拒绝空建议、无变化和过期原稿', () => {
  const p = revision('甲乙丙', 1, 2, '丁');
  assert.equal(applySuggestion('甲乙丙', p), '甲丁丙');
  assert.throws(() => applySuggestion('甲戊丙', p));
  for (const v of [' ', '乙']) assert.throws(() => revision('甲乙丙', 1, 2, v));
});
