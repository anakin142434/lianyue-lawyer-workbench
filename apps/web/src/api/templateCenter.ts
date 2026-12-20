import { req } from './client';
const base = '/api/drafting/templates';
export type Item = { id: string; name: string; category: string; count: number };
export const templateCenter = {
  list: () => req<Item[]>(base),
  read: (id: string) => req<{ lines: string[] }>(base + '/' + id),
  add(file: File, category: string) {
    const body = new FormData();
    body.append('file', file);
    return req<{ added: boolean }>(base + '?category=' + encodeURIComponent(category), {
      method: 'POST',
      body,
    });
  },
  async word(item: Item, values: string[], parties: Record<string, string[]> = {}) {
    const r = await fetch(base + '/' + item.id + '/word', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Litigation-Workbench': '1',
        'X-Litigation-Direct-User': '1',
      },
      body: JSON.stringify({ values, parties }),
    });
    if (!r.ok) throw Error('生成失败，请检查模板及字段。');
    return new File([await r.blob()], item.name + '-内部草稿.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  },
};
