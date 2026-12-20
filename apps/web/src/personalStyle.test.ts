import { test } from 'node:test';
import assert from 'node:assert/strict';
import { features, buildStyle, clean, category } from './personalStyle';
test('no identifying digits in proposed phrases, disabled profile stays empty', () => {
  const t = '根据委托人提供的证据材料及陈述，事实如下。示例公司应当支付938432元。';
  assert.ok(features(t).some((s) => s.includes('根据委托人')));
  assert.ok(!clean(t).includes('938432'));
  assert.equal(buildStyle({ enabled: false, phrases: ['事实如下'], samples: [] }, '').length, 0);
  assert.equal(category('撤回反诉申请书.docx') === category('撤诉申请书.docx'), false);
});
