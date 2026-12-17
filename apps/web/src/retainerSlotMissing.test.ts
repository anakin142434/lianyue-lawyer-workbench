import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ApiError, api } from './api';
import {
  RETAINER_TEMPLATE_SLOT_MISSING,
  describeRetainerGenerationError,
  retainerMissingSlotsTitle
} from './retainerGenerationError';

/**
 * V-01（v0.139）：400 RETAINER_TEMPLATE_SLOT_MISSING 必须显示模板名与缺失槽位清单，
 * 不能退化成泛化的「系统错误」。这里走真实 api.ts + 真实服务端响应体形状。
 */

function withFetch(mock: typeof fetch): { restore: () => void } {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  return { restore: () => { globalThis.fetch = original; } };
}

function readSource(relPath: string): string {
  return readFileSync(fileURLToPath(new URL(relPath, import.meta.url)), 'utf8');
}

const SLOT_MISSING_BODY = JSON.stringify({
  error: '委托文书模板缺少必需槽位，无法生成',
  code: 'RETAINER_TEMPLATE_SLOT_MISSING',
  template: '民事委托代理合同',
  missing: ['委托人名称', '承办律师执业证号', '诉讼请求金额']
});

const requestPayload = {
  lawyerIds: ['lawyer-1'],
  caseType: 'civil' as const,
  plaintiff: '张三',
  defendant: '李四',
  feeDesc: '壹万元',
  stage: '一审'
};

test('V-01 端到端：400 缺槽响应体的 template/missing 透传到 ApiError', async () => {
  const mock: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/api/ui-session')) {
      return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    assert.match(url, /\/retainer\/generate$/);
    return new Response(SLOT_MISSING_BODY, { status: 400, headers: { 'Content-Type': 'application/json' } });
  };
  const { restore } = withFetch(mock);
  try {
    let caught: unknown;
    try {
      await api.generateRetainerDocuments('case_1', requestPayload);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof ApiError, '应抛出 ApiError，实际：' + String(caught));
    assert.equal(caught.status, 400);
    assert.equal(caught.code, RETAINER_TEMPLATE_SLOT_MISSING);
    assert.equal(caught.template, '民事委托代理合同');
    assert.deepEqual(caught.missing, ['委托人名称', '承办律师执业证号', '诉讼请求金额']);

    const info = describeRetainerGenerationError(caught);
    assert.equal(info.kind, 'template_slot_missing');
    assert.equal(info.template, '民事委托代理合同');
    assert.deepEqual(info.missing, ['委托人名称', '承办律师执业证号', '诉讼请求金额']);
    assert.match(info.message, /民事委托代理合同/);
    assert.match(info.message, /委托人名称/);
    assert.match(info.message, /承办律师执业证号/);
    assert.doesNotMatch(info.message, /系统错误/, '缺槽不是泛化系统错误，必须说明具体槽位');
    assert.equal(retainerMissingSlotsTitle(info), '模板「民事委托代理合同」缺少以下必需槽位');
  } finally {
    restore();
  }
});

test('V-01 分类：字符串数组外的脏值被过滤，不出现 [object Object]', () => {
  const info = describeRetainerGenerationError({
    status: 400,
    code: 'RETAINER_TEMPLATE_SLOT_MISSING',
    message: '模板缺槽',
    template: '授权委托书',
    missing: ['委托人名称', 42, '', '  ', '委托人名称', null]
  });
  assert.deepEqual(info.missing, ['委托人名称']);
  assert.equal(info.template, '授权委托书');
  assert.match(info.message, /授权委托书/);
});

test('V-01 兜底：缺模板名也能给出可读说明，不显示「系统错误」', () => {
  const info = describeRetainerGenerationError({
    status: 400,
    code: 'RETAINER_TEMPLATE_SLOT_MISSING',
    message: '模板缺槽',
    missing: ['委托人名称']
  });
  assert.equal(info.kind, 'template_slot_missing');
  assert.equal(info.template, '未标注模板');
  assert.match(info.message, /委托人名称/);
  assert.doesNotMatch(info.message, /系统错误/);
});

test('V-01 普通错误保持原样，不被误判为缺槽', () => {
  const info = describeRetainerGenerationError(Object.assign(new Error('磁盘写入失败'), { status: 500, code: 'RETAINER_WRITE_FAILED' }));
  assert.equal(info.kind, 'other');
  assert.deepEqual(info.missing, []);
  assert.match(info.message, /磁盘写入失败/);
});

test('V-01 装配：立案向导单独保存缺槽状态并逐条渲染缺失清单', () => {
  const wizard = readSource('./components/CaseIntakeWizard.tsx');
  assert.match(wizard, /describeRetainerGenerationError\(error\)/);
  assert.match(wizard, /setGenError\(info\)/);
  assert.match(wizard, /genError\.missing\.map\(\(slot\) => <li key=\{slot\}>\{slot\}<\/li>\)/);
  assert.match(wizard, /retainerMissingSlotsTitle\(genError\)/);
  assert.match(wizard, /role="alert"/);
});
