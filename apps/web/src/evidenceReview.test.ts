import test from 'node:test';
import assert from 'node:assert/strict';
import { category, review } from './evidenceReview';

test('按文件名分类，混合或未知类型留待确认', () => {
  assert.equal(category('合同/付款回单.pdf'), '付款凭证');
  assert.equal(category('合同及判决书.doc'), '待分类');
  assert.equal(category('附件.pdf'), '待分类');
  assert.equal(category('营业执照.png'), '身份证明');
});
const hit = (index: number, value: string, source = 0) => ({
  index,
  value,
  source,
  quote: value,
  location: '材料',
});
test('按位置分隔角色，同值保留来源和原始索引，差异优先', () => {
  const rows = review(
    ['', '9', '', ''],
    [hit(0, '甲'), hit(1, '8'), hit(0, '甲', 1), hit(2, '乙')],
    () => false,
  );
  assert.deepEqual(
    rows.map((r) => r.state),
    ['有差异', '待补充', '待核对', '待核对'],
  );
  assert.deepEqual(rows[2].options, [['甲', [0, 2]]]);
});
test('多人和摘录不误报，单值字段提示差异', () => {
  const hits = [0, 1, 2].flatMap((i) => [hit(i, '甲'), hit(i, '乙')]);
  assert.deepEqual(
    review(['', ''], hits, (i) => i === 0).map((r) => r.state),
    ['有差异', '待核对', '事实摘录'],
  );
});
test('空结果区分已有内容和缺项', () => {
  assert.deepEqual(
    review(['原值', ''], [], () => false).map((r) => r.state),
    ['待补充', '已有填写'],
  );
});
test('整段身份不逐字段误报差异', () => {
  assert.equal(review(['甲、乙'], [hit(0, '甲'), hit(0, '乙')], () => true, [true])[0].state, '整段核对');
});
