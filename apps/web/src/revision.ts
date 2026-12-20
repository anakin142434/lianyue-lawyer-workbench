export function changed(before: string, after: string) {
  const a = Array.from(before),
    b = Array.from(after);
  let start = 0,
    end = 0;
  const limit = Math.min(a.length, b.length);
  while (start < limit && a[start] === b[start]) start++;
  while (end < limit - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return [
    a.slice(0, start).join(''),
    a.slice(start, a.length - end).join(''),
    b.slice(start, b.length - end).join(''),
    a.slice(a.length - end).join(''),
  ];
}
export function revision(base: string, from: number, to: number, text: string) {
  if (!text.trim() || text === base.slice(from, to)) throw Error('没有可用的修改，请调整要求后重试。');
  return { base, from, to, text };
}
