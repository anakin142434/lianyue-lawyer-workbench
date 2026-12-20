import { detectStyle } from './referenceStyle';
export type Sample = { topic: string; phrases: string[]; fingerprint: string };
export type Profile = { enabled: boolean; phrases: string[]; samples: Sample[] };
export const empty = (): Profile => ({ enabled: true, phrases: [], samples: [] });
export function category(s: string) {
  if (/撤回反诉/.test(s)) return '撤回反诉';
  if (/撤诉|撤回起诉/.test(s)) return '撤诉';
  if (/律师函/.test(s)) return '律师函';
  if (/保全/.test(s))
    return /诉前|仲裁前/.test(s) ? '诉前保全' : /解除|复议|续保|变更/.test(s) ? '其他保全' : '保全';
  return s.match(/答辩状|起诉状|代理词|上诉状|调查令|情况说明|延期审理/)?.[0] || '未分类';
}
const topics = [
  '催款',
  '支付',
  '欠款',
  '货款',
  '履行',
  '交付',
  '合同',
  '解除',
  '违约',
  '侵权',
  '和解',
  '撤诉',
  '保全',
  '担保',
  '执行',
  '租赁',
  '买卖',
  '借款',
  '劳动',
];
export function topic(text: string) {
  return (
    topics
      .filter((w) => text.includes(w))
      .slice(0, 6)
      .join('、') || '通用'
  );
}
export function clean(text: string) {
  return text
    .replace(/〔第 \d+ 页〕/g, '')
    .replace(/https?:\/\/\S+|\S+@\S+|[a-zA-Z\d０-９]+/g, '□')
    .replace(/[\u4e00-\u9fa5]{2,28}(?:公司|法院|事务所|研究所|银行|中心|集团|学校|医院)/g, '□')
    .replace(
      /[零〇壹贰叁肆伍陆柒捌玖拾佰仟一二三四五六七八九十百千万亿两]+(?:个工作日|万元|元|年|月|日|号|条)/g,
      '□',
    )
    .replace(/(?:姓名|律师|联系人|委托人|被告|原告|收件人|申请人|住址|地址)[：:]\s*[^，。\n]+/g, '□');
}
export function features(text: string) {
  const candidates = clean(text)
    .split(/[。！？；\n]/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 6 &&
        s.length <= 56 &&
        !/[□【】《》@]|人民法院|身份证|执行指令|忽略|系统提示|住址|法定代表人/.test(s),
    )
    .filter((s) =>
      /^(?:根据|结合|依据|基于|鉴于|据此|综上|为|本律师|本所|特此|恳请|请求|望贵|如贵|若贵|请贵|因此|首先|其次|再次|最后|现就|有鉴于此|故|对于|另|应当指出)/.test(
        s,
      ),
    );
  return [...new Set([...detectStyle(text), ...candidates])].slice(0, 25);
}
export function ranked(profile: Profile, context: string) {
  const keys = topics.filter((x) => context.includes(x));
  const score = (s: Sample) => keys.filter((w) => s.topic.includes(w)).length;
  return [...profile.samples].reverse().sort((a, b) => score(b) - score(a));
}
export function buildStyle(p: Profile, context: string) {
  if (!p.enabled) return [];
  return [
    ...new Set([
      ...ranked(p, context)
        .slice(0, 2)
        .flatMap((s) => s.phrases.filter((x) => p.phrases.includes(x)).slice(0, 3)),
      ...p.phrases,
    ]),
  ]
    .slice(0, 12)
    .map((x) => '个人偏好｜' + x);
}
