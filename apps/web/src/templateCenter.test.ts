import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldsFor, kindOf } from './templateCenter';
test('separate withdrawal, counterclaim and pre-action applications', () => {
  assert.equal(kindOf('申请书（申请撤回起诉用）'), 'withdraw');
  assert.equal(kindOf('申请书（申请撤回反诉用）'), 'other');
  assert.equal(kindOf('申请书（申请诉讼财产保全用）'), 'preserve');
  assert.equal(kindOf('申请书（诉前或者仲裁前申请财产保全用）'), 'other');
});
test('case number and court suggestions never prefill identity or deadline', () => {
  const f = fieldsFor(['申请人：【姓名】', '（【案号】）', '【法院全称】', '期限为【　】年'], {
    caseNumber: '（测试）01',
    court: '示例法院',
  });
  assert.deepEqual(
    f.map((x) => x.value),
    ['', '（测试）01', '示例法院', ''],
  );
});
