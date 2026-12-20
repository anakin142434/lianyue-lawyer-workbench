import { PersonalStyle } from './PersonalStyle';
import { ReferenceStyle } from './ReferenceStyle';
import { EvidencePanel, type Memory } from './EvidencePanel';
import { roleAt } from '../../templateEvidence';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, ArrowLeft, Download, Upload, Search } from 'lucide-react';
import type { CaseProfile } from '@litigation/shared';
import { templateCenter as api, draftingApi } from '../../api';
import type { Item } from '../../api/templateCenter';
import { kindOf, fieldsFor } from '../../templateCenter';
import { LetterWorkspace } from './LetterWorkspace';
import './templates.css';
const WordCopy = React.lazy(() => import('./WordCopy'));
const message = (e: unknown) => (e instanceof Error ? e.message : '请检查本机目录和模板');
const caption = (name: string) =>
  kindOf(name) === 'preserve'
    ? '诉中财产保全申请书'
    : kindOf(name) === 'withdraw'
      ? '撤诉申请书 · 撤回起诉'
      : name;
type Props = { current: CaseProfile | null; close: () => void };
export function TemplateCenter({ current, close }: Props) {
  const memory = React.useRef<Memory>({ scope: current?.caseId || '', entries: [] });
  const [library, set] = useState<Item[]>([]),
    [category, choose] = useState(''),
    [query, search] = useState(''),
    [pending, busy] = useState(false),
    [note, notify] = useState(''),
    [letter, openLetter] = useState(false),
    [form, open] = useState<{ item: Item; lines: string[] }>(),
    [custom, group] = useState('我的模板');
  async function load() {
    set(
      (await api.list()).sort(
        (a, b) => a.category.localeCompare(b.category, 'zh') || a.name.localeCompare(b.name, 'zh'),
      ),
    );
  }
  useEffect(() => {
    load().catch((e) => notify(message(e)));
  }, []);
  async function select(item: Item) {
    busy(true);
    notify('');
    try {
      open({ item, ...(await api.read(item.id)) });
    } catch (e) {
      notify(message(e));
    } finally {
      busy(false);
    }
  }
  async function upload(files: File[]) {
    if (
      !files.length ||
      !confirm(
        '确认将选中的 ' + files.length + ' 份空白 DOCX 保存至本机模板库？请确保已去除案件信息、批注及修订。',
      )
    )
      return;
    busy(true);
    let count = 0;
    const failures: string[] = [];
    try {
      for (const f of files) {
        try {
          if ((await api.add(f, custom.trim() || '我的模板')).added) count++;
        } catch (e) {
          failures.push(f.name + '：' + message(e));
        }
      }
      await load();
      choose('');
      search('');
      notify(
        '新增 ' +
          count +
          ' 份，跳过重复 ' +
          (files.length - count - failures.length) +
          ' 份。' +
          failures.join('；'),
      );
    } catch (e) {
      notify(message(e));
    } finally {
      busy(false);
    }
  }
  if (letter) return <LetterWorkspace current={current} close={() => openLetter(false)} />;
  const items = library.filter(
    (i) =>
      (!category || category === i.category) &&
      [caption(i.name), i.name, i.category].join(' ').includes(query.trim()),
  );
  const categories = [...new Set(library.map((i) => i.category))];
  const card = (i: Item) => (
    <button key={i.id} className="tc-card" disabled={pending} onClick={() => select(i)}>
      <FileText />
      <b>{caption(i.name)}</b>
      <small>
        {i.category} · {i.count} 个填空
      </small>
    </button>
  );
  return createPortal(
    <div role="dialog" aria-label="文书起草" className="tc">
      {form ? (
        <Fill memory={memory.current} {...form} current={current} close={() => open(undefined)} />
      ) : (
        <>
          <header>
            <button onClick={close} disabled={pending}>
              <ArrowLeft />
              返回工作台
            </button>
            <b>法律文书起草</b>
            <small>{current?.caseName || '临时起草'}　·　本机私有库</small>
          </header>
          <div className="tc-shell">
            <aside>
              <h3>模板分类</h3>
              {['', ...categories].map((c) => (
                <button key={c} className={category === c ? 'selected' : ''} onClick={() => choose(c)}>
                  {c || '全部模板'}
                  <small>{library.filter((i) => !c || i.category === c).length}</small>
                </button>
              ))}
            </aside>
            <main>
              <div className="tc-tools">
                <Search />
                <input
                  aria-label="搜索模板"
                  placeholder="搜索撤诉、保全、调查令…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <input
                  aria-label="导入分类"
                  title="导入分类"
                  value={custom}
                  onChange={(e) => group(e.target.value)}
                  maxLength={80}
                />
                <label>
                  <Upload />
                  批量导入
                  <input
                    hidden
                    type="file"
                    multiple
                    accept=".docx"
                    disabled={pending}
                    onChange={(e) => {
                      upload(Array.from(e.target.files || []));
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <small>支持带【字段名】或【　】的空白 DOCX，单份不超过 8 MiB。导入前可修改右侧分类名称。</small>
              {(pending || note) && <p role="status">{pending ? '正在读取模板…' : note}</p>}
              {!query && !category && (
                <>
                  <h3>常用文书</h3>
                  <div className="tc-cards">
                    <button className="tc-card" onClick={() => openLetter(true)}>
                      <FileText />
                      <b>律师函起草</b>
                      <small>材料梳理 · 金额核对 · AI 审阅</small>
                    </button>
                    {library.filter((i) => kindOf(i.name) !== 'other').map(card)}
                  </div>
                </>
              )}
              <h3>
                {category || '模板库'} · {items.length}
              </h3>
              <div className="tc-cards">{items.map(card)}</div>
              {!items.length && <p>没有匹配模板，请调整搜索条件或导入空白文书。</p>}
            </main>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
function Fill({
  item,
  lines,
  current,
  close,
  memory,
}: Props & { memory: Memory; item: Item; lines: string[] }) {
  const [styles, setStyles] = useState<string[]>([]);
  const [personal, setPersonal] = useState<string[]>([]);
  const fields = fieldsFor(lines, current);
  const [values, set] = useState(() => fields.map((f) => f.value)),
    [ok, confirmScope] = useState(false),
    [err, error] = useState(''),
    [word, show] = useState<File>(),
    [pending, busy] = useState(false),
    [tip, suggest] = useState<{ index: number; text: string }>();
  const kind = kindOf(item.name);
  const required = kind !== 'other';
  const [parties, replaceParties] = useState<Record<string, string[]>>({});
  const missing =
    values.filter((x, i) => !parties[fields[i].row] && !x.trim()).length +
    Object.values(parties)
      .flat()
      .filter((v) => !v.trim()).length;
  function apply(v: string[], ps: Record<string, string[]>) {
    set(v);
    replaceParties(ps);
    confirmScope(false);
    suggest(undefined);
  }
  function identities(row: number, names: string[]) {
    const next = { ...parties };
    if (names.length) next[row] = names;
    else delete next[row];
    apply(values, next);
  }
  const change = (i: number, v: string) => {
    set(values.map((x, j) => (i === j ? v : x)));
    confirmScope(false);
    suggest(undefined);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (values.some(Boolean)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [values]);
  async function assist(i: number) {
    if (!confirm('将本栏文字和已选风格说明发给已配置的模型润色，可能使用云端。确认已获授权？')) return;
    busy(true);
    error('');
    try {
      const result = await draftingApi.assist(
        'rewrite',
        values[i],
        '仅润色本段申请理由，不得增加事实或法律依据。',
        [...styles, ...personal],
      );
      suggest({ index: i, text: result.text });
    } catch (e) {
      error(message(e));
    } finally {
      busy(false);
    }
  }
  async function generate(edit: boolean) {
    busy(true);
    error('');
    try {
      if (
        Object.values(parties)
          .flat()
          .some((n) => !n.trim())
      )
        throw Error('请补齐新增的主体信息。');
      const file = await api.word(item, values, parties);
      if (edit) show(file);
      else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
    } catch (e) {
      error(message(e));
    } finally {
      busy(false);
    }
  }
  let cursor = 0;
  if (word)
    return (
      <React.Suspense fallback={<p>加载排版…</p>}>
        <WordCopy file={word} close={() => show(undefined)} />
      </React.Suspense>
    );
  return (
    <>
      <header>
        <button
          disabled={pending}
          onClick={() => {
            if (
              (!values.some(Boolean) && !Object.keys(parties).length) ||
              confirm('返回后本次填写不会保留，请先下载需要的草稿。确认返回？')
            )
              close();
          }}
        >
          <ArrowLeft />
          模板库
        </button>
        <b>{caption(item.name)}</b>
        <small>内部草稿 · 尚余 {missing} 项 · 不自动保存</small>
      </header>
      <div className="tc-shell tc-fill">
        <aside>
          <PersonalStyle
            kind={item.name}
            context={item.name + ' ' + values.join(' ')}
            edits={values.filter((_, i) => /理由|事实/.test(fields[i].label)).join('\n')}
            apply={setPersonal}
          />
          <ReferenceStyle
            selected={styles}
            onChange={(tags) => {
              setStyles(tags);
              suggest(undefined);
            }}
          />
          <EvidencePanel
            styles={[...styles, ...personal]}
            {...{
              name: item.name,
              scope: current?.caseId || '',
              lines,
              fields,
              values,
              parties,
              memory,
              apply,
            }}
          />
          <h3>填写前核对</h3>
          <p>{current?.caseName || '临时起草'}</p>
          <p>案号、法院如有预填，请与原件核对。相同字段分别填写。未填内容保留占位符。</p>
          {required && <p>单位或多人请切换整段身份填写，核对角色及证件信息。</p>}
          {kind === 'preserve' && (
            <p>仅限诉中财产保全。逐项核对金额、财产线索和担保。期限须手工确认，排版时删去不适用的措施。</p>
          )}
          {kind === 'withdraw' && (
            <p>仅用于撤回起诉，不适用于撤回反诉或上诉。部分撤诉须另行明确对象和范围。</p>
          )}
          {required && (
            <label>
              <input type="checkbox" checked={ok} onChange={(e) => confirmScope(e.target.checked)} />{' '}
              {kind === 'withdraw' ? '已核对委托人撤诉意愿、授权和范围' : '已核对保全对象、金额、措施与期限'}
            </label>
          )}
          <p>仅允许生成内部稿。排版页修改请另行下载。</p>
          <button
            className="selected"
            disabled={pending || !!tip || (required && !ok)}
            onClick={() => generate(true)}
          >
            Word 排版
          </button>
          <button disabled={pending || !!tip || (required && !ok)} onClick={() => generate(false)}>
            <Download />
            下载内部草稿
          </button>
          {err && <p role="alert">{err}</p>}
        </aside>
        <main>
          <div className="tc-sheet">
            <small>按原文填写 · 表格按单元格顺序显示 · 最终版式请看 Word</small>
            {lines.map((line, row) => {
              const role = roleAt(line);
              if (parties[row]) {
                cursor += fields.filter((f) => f.row === row).length;
                return (
                  <div className="tc-line" key={row}>
                    {parties[row].map((n, j) => (
                      <div key={j}>
                        {role} {j + 1} ·{' '}
                        {/公司|中心|企业|事务所|合作社|研究所|银行|学校|医院|协会|集团|组织/.test(n)
                          ? '单位（核对名称、信用代码、住所、负责人）'
                          : '个人或其他主体（请核对类型和身份）'}
                        <textarea
                          rows={2}
                          maxLength={1500}
                          placeholder="填写本主体完整身份信息，不含角色前缀"
                          value={n}
                          onChange={(e) =>
                            identities(
                              row,
                              parties[row].map((v, k) => (j === k ? e.target.value : v)),
                            )
                          }
                        />
                        <button
                          onClick={() => {
                            if (
                              confirm('移出本稿中的' + role + (j + 1) + '？') &&
                              confirm('再次确认移出该主体？原材料不变。')
                            )
                              identities(
                                row,
                                parties[row].filter((_, k) => k !== j),
                              );
                          }}
                        >
                          移出该主体
                        </button>
                      </div>
                    ))}
                    <button onClick={() => identities(row, [...parties[row], ''])}>＋ 增加{role}</button>
                  </div>
                );
              }
              return (
                <div key={row} className="tc-line">
                  {role && (
                    <div>
                      <button
                        onClick={() => {
                          let i = fields.findIndex((f) => f.row === row);
                          const existing = fields.some((f, k) => f.row === row && values[k]);
                          identities(row, [
                            existing
                              ? line
                                  .slice(role.length + 1)
                                  .replace(/【[^】]*】/g, () => values[i++] || '【待核实】')
                              : '',
                          ]);
                        }}
                      >
                        单位 / 多主体整段填写
                      </button>
                    </div>
                  )}
                  {line.split(/(【[^【】\n]*】)/g).map((part, n) => {
                    if (n % 2 === 0) return part;
                    const i = cursor++,
                      f = fields[i],
                      long = /理由|事实|依据|经过|事项|财产|说明/.test(f.label);
                    const props = {
                      disabled: pending,
                      'aria-label': f.label + ' ' + (i + 1),
                      placeholder: f.label,
                      value: values[i],
                      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                        change(i, e.target.value),
                    };
                    return long ? (
                      <div key={i}>
                        <textarea rows={3} {...props} />
                        {/理由|事实/.test(f.label) && (
                          <button disabled={!values[i].trim() || pending} onClick={() => assist(i)}>
                            AI 润色本段
                          </button>
                        )}
                        {tip?.index === i && (
                          <div className="tc-tip">
                            {tip.text}
                            <button onClick={() => change(i, tip.text)}>采纳</button>
                            <button onClick={() => suggest(undefined)}>拒绝</button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <input
                        key={i}
                        {...props}
                        style={{
                          width:
                            Math.max(5, Math.min(36, Math.max(values[i].length, f.label.length) + 2)) + 'em',
                        }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </main>
      </div>
    </>
  );
}
