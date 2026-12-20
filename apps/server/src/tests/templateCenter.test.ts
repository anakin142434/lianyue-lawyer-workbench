import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { parseTemplate, renderTemplate, installTemplate, library } from '../modules/drafting/templates.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const key = 'word/document.xml';
const doc = (content: string) =>
  Buffer.from(
    zipSync({
      [key]: strToU8(
        '<w:document><w:body><w:p><w:r><w:t>' + content + '</w:t></w:r></w:p></w:body></w:document>',
      ),
    }),
  );
const sample = doc('申请人：【姓</w:t></w:r><w:r><w:t>名】，被申请人：【姓名】，日期：【　】年');
test('recognize split Word runs, repeated names and unnamed dates independently', () => {
  const lines = parseTemplate(sample);
  assert.equal(lines[0], '申请人：【姓名】，被申请人：【姓名】，日期：【　】年');
  const out = renderTemplate(sample, ['甲 & 乙', '丙', '2026']);
  const xml = strFromU8(unzipSync(out)[key]);
  assert.match(xml, /内部草稿/);
  assert.match(xml, /甲 &amp; 乙/);
  assert.match(xml, /丙/);
  assert.doesNotMatch(xml, /【/);
  assert.throws(() => renderTemplate(sample, []));
});
test('local library deduplicates by file, rejects invalid templates and paths', () => {
  const root = mkdtempSync(join(tmpdir(), 'ly7-library-'));
  for (let n = 0; n < 2; n++) installTemplate(root, '示例.docx', '示例', sample);
  assert.equal(library(root).length, 1);
  assert.throws(() => installTemplate(root, '../模板.docx', '测试', sample));
  assert.throws(() => parseTemplate(doc('已填好的正文')));
});
test('replace natural-person row with multiple verified parties, escape XML and retain draft watermark', () => {
  const out = renderTemplate(doc('申请人：【姓名】'), [''], {
    '0': ['甲 & 乙有限公司，住所地：示例路', '示例自然人'],
  });
  const xml = strFromU8(unzipSync(out)[key]);
  assert.match(xml, /申请人：甲 &amp; 乙有限公司/);
  assert.match(xml, /申请人：示例自然人/);
  assert.match(xml, /内部草稿/);
  assert.throws(() => renderTemplate(doc('事实：【内容】'), [''], { '0': ['不准替换'] }));
});
