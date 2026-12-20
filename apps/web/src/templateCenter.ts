export function kindOf(name: string) {
  if (name === '申请书（申请诉讼财产保全用）') return 'preserve';
  if (name === '申请书（申请撤回起诉用）') return 'withdraw';
  return 'other';
}
export function fieldsFor(lines: string[], profile?: { caseNumber: string; court: string } | null) {
  return lines.flatMap((line, row) =>
    [...line.matchAll(/【[^【】\n]*】/g)].map((m) => {
      const label = m[0].slice(1, -1).trim();
      const after = line.slice(m.index! + m[0].length);
      const before = line.slice(0, m.index);
      const hint =
        label ||
        (/身份证号码[：:]$/.test(before)
          ? '身份证号码'
          : /^[年月日]/.test(after)
            ? after[0]
            : /被申请人$/.test(before)
              ? '被申请人姓名'
              : '待填写');
      let value = label === '法院全称' ? profile?.court : label === '案号' ? profile?.caseNumber : '';
      if (label === '案号' && before.endsWith('（') && after.startsWith('）'))
        value = value?.replace(/^（(.+)）$/, '$1');
      return { row, label: hint, value: value || '' };
    }),
  );
}
