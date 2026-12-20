import { FileTarget } from './FileTarget';
import React, { useState, useEffect, useRef } from 'react';
import { styleApi, draftingApi } from '../../api';
import {
  empty,
  features,
  topic,
  ranked,
  category,
  buildStyle,
  clean,
  type Profile,
  type Sample,
} from '../../personalStyle';

const rosterKey = 'drafting.style.authors.v1';
type Author = { id: string; name: string };
function authors(): Author[] {
  const raw = localStorage.getItem(rosterKey);
  if (raw) return JSON.parse(raw);
  const initial = [{ id: crypto.randomUUID(), name: '我的风格' }];
  localStorage.setItem(rosterKey, JSON.stringify(initial));
  return initial;
}
type Props = { kind: string; context: string; edits: string; apply: (styles: string[]) => void };
export function PersonalStyle(props: Props) {
  const [list, set] = useState(authors);
  const [owner, select] = useState(() => localStorage.getItem(rosterKey + '.active') || list[0].id);
  function switchTo(id: string) {
    select(id);
    localStorage.setItem(rosterKey + '.active', id);
    props.apply([]);
  }
  return (
    <details className="ps-box">
      <summary>个人写作风格 · {list.find((x) => x.id === owner)?.name}</summary>
      <select aria-label="风格作者" value={owner} onChange={(e) => switchTo(e.target.value)}>
        {list.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => {
          const name = prompt('新作者代号（仅在当前浏览器区分使用者）')?.trim();
          if (!name || list.some((a) => a.name === name)) return;
          const id = crypto.randomUUID();
          const next = [...list, { id, name }];
          localStorage.setItem(rosterKey, JSON.stringify(next));
          set(next);
          switchTo(id);
        }}
      >
        新增作者
      </button>
      <small>同一浏览器可切换作者，不提供账号访问控制。请在自己的浏览器配置中使用。</small>
      <Library key={owner + props.kind} owner={owner} {...props} />
    </details>
  );
}
function Library({ owner, kind, context, edits, apply }: Props & { owner: string }) {
  const [profile, set] = useState(empty),
    [version, rev] = useState(0),
    [pending, busy] = useState(false),
    [note, notify] = useState(''),
    [files, scan] = useState<File[]>([]),
    [picked, pick] = useState<number[]>([]),
    [samples, stage] = useState<Sample[]>([]),
    [proposed, propose] = useState<string[]>([]),
    [text, write] = useState(''),
    [enabled, toggle] = useState(true),
    [older, view] = useState<Profile>(),
    [paused, pause] = useState(false);
  const current = useRef(true);
  const style = buildStyle(profile, context);
  const selected = JSON.stringify(paused ? [] : style);
  const callback = useRef(apply);
  callback.current = apply;
  useEffect(() => {
    callback.current(JSON.parse(selected));
  }, [selected]);
  function open(p: Profile, n: number) {
    set(p);
    rev(n);
    toggle(p.enabled);
    write(p.phrases.join('\n'));
    view(undefined);
    stage([]);
    propose([]);
    pause(false);
  }
  useEffect(() => {
    current.current = true;
    busy(true);
    styleApi
      .read(owner, kind)
      .then((r) => {
        if (current.current) open(r.profile, r.latest);
      })
      .catch(() => notify('无法读取个人库，请重新打开。'))
      .finally(() => {
        if (current.current) busy(false);
      });
    return () => {
      current.current = false;
    };
  }, [owner, kind]);
  const phrases = [
    ...new Set(
      text
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  const extra = features(edits).filter((s) => !profile.phrases.includes(s));
  const choices = [...new Set([...proposed, ...extra])].filter((x) => !phrases.includes(x));
  function choose(files: File[]) {
    const valid = files.filter(
      (f) =>
        !/(^|\/)[.~]/.test(f.webkitRelativePath || f.name) &&
        /\.(docx?|pdf|txt|md)$/i.test(f.name) &&
        f.size <= 12582912,
    );
    scan(valid);
    pick([]);
    notify(
      '发现 ' +
        valid.length +
        ' 份可用文件，跳过 ' +
        (files.length - valid.length) +
        ' 份。请只勾选本人同类成稿。',
    );
  }
  async function run(fn: () => Promise<void>) {
    busy(true);
    notify('');
    try {
      await fn();
    } catch (e) {
      notify(e instanceof Error ? e.message : '操作失败');
    } finally {
      busy(false);
    }
  }
  async function analyze() {
    const next = [...samples],
      errors: string[] = [];
    for (const i of picked) {
      const f = files[i];
      if (!current.current) return;
      try {
        const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
        const fingerprint = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join(
          '',
        );
        if ([...next, ...profile.samples].some((s) => s.fingerprint === fingerprint)) continue;
        const { text } = await (/\.doc$/i.test(f.name)
          ? styleApi.legacy(f)
          : draftingApi.upload(new File([f], 'sample.' + f.name.split('.').pop(), { type: f.type })));
        const tags = features(text);
        if (!tags.length) throw Error();
        next.push({ fingerprint, topic: topic(text), phrases: tags });
      } catch {
        errors.push(f.name);
      }
    }
    stage(next);
    propose([...new Set([...proposed, ...next.flatMap((x) => x.phrases)])]);
    notify(
      '待确认 ' +
        next.length +
        ' 份，重复样本自动跳过。' +
        (errors.length ? '未读出可用写法：' + errors.join('、') : ''),
    );
  }
  async function learn() {
    const payload = phrases.join('\n');
    if (!confirm('以下是发给当前模型的全部样本片段，可能使用云端。请确认已脱敏且获授权：\n\n' + payload))
      return;
    const result = await draftingApi.assist('learn', payload, '仅提炼文风，逐行返回。');
    propose([
      ...proposed,
      ...clean(result.text)
        .split('\n')
        .map((x) => x.trim())
        .filter((x) => x.length >= 3 && x.length <= 120 && !x.includes('□')),
    ]);
    notify('AI 建议已加入候选，请逐条审阅。');
  }
  async function save() {
    if (phrases.length > 50 || phrases.some((x) => x.length > 120 || clean(x) !== x || x.includes('□')))
      throw Error('请清除专名、数字、遮盖符等敏感内容，每行最多120字，共50条。');
    const chosen = samples
      .map((x) => ({ ...x, phrases: x.phrases.filter((s) => phrases.includes(s)) }))
      .filter((x) => x.phrases.length);
    const next = { enabled, phrases, samples: [...profile.samples, ...chosen] };
    if (
      !confirm(
        '确认已去除当事人、金额、案号、日期、法条等个案信息？将保存至本机「' +
          kind +
          '」风格库，保留历史版本。\n\n' +
          phrases.join('\n'),
      )
    )
      return;
    const r = await styleApi.save(owner, kind, version, next);
    open(next, r.latest);
    scan([]);
    pick([]);
    notify('已保存 V' + r.latest + '。仅保存经确认的措辞、偏好和范本特征。');
  }
  return (
    <fieldset disabled={pending}>
      <b>
        {kind} · V{version} · {profile.samples.length} 份范本
      </b>
      <small>
        {profile.enabled && !paused ? '自动应用 ' + style.length + ' 条' : '已停用'} · 仅影响起草与润色
      </small>
      {style.length > 0 && (
        <>
          <button onClick={() => pause(!paused)}>{paused ? '恢复本次参考' : '本次不使用'}</button>
          <details>
            <summary>本次匹配的写法</summary>
            {style.map((x) => (
              <p key={x}>{x.split('｜')[1]}</p>
            ))}
          </details>
        </>
      )}
      {profile.samples.length > 0 && (
        <details>
          <summary>同类范本推荐</summary>
          {ranked(profile, context)
            .slice(0, 3)
            .map((s) => (
              <p key={s.fingerprint}>
                {s.topic} · {s.fingerprint.slice(0, 6)}
                <br />
                {s.phrases.join(' / ')}
              </p>
            ))}
        </details>
      )}
      <h4>导入同类成稿</h4>
      <div className="ps-upload">
        <label>
          扫描文件夹
          <input
            type="file"
            hidden
            multiple
            {...{ webkitdirectory: '' }}
            onChange={(e) => {
              choose(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
        </label>
        <FileTarget title="选择文件" accept=".doc,.docx,.pdf,.txt,.md" onFiles={choose}>
          选择文件
        </FileTarget>
      </div>
      <small>先按文件名分类，勾选后才读正文。每份 ≤ 12 MiB，建议使用脱敏成稿。扫描件请先识别。</small>
      {files.length > 0 && (
        <>
          <div className="ps-scroll">
            {files.map((f, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={picked.includes(i)}
                  onChange={() => pick(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}
                />{' '}
                {category(f.name)} · {f.webkitRelativePath || f.name}
              </label>
            ))}
          </div>
          <button disabled={!picked.length} onClick={() => run(analyze)}>
            本机分析所选 {picked.length} 份
          </button>
        </>
      )}
      {choices.length > 0 && (
        <>
          <h4>候选措辞与修改习惯</h4>
          <small>点击加入下方待审清单。自动遮盖可能遗漏姓名，请逐行检查。</small>
          <div className="ps-scroll">
            {choices.map((x) => (
              <button key={x} onClick={() => write([...phrases, x].join('\n'))}>
                ＋ {x}
              </button>
            ))}
          </div>
        </>
      )}
      <h4>个人画像与常用措辞</h4>
      <textarea
        aria-label="个人画像与常用措辞"
        rows={5}
        value={text}
        placeholder="每行一项。可手写，或从候选中添加。"
        onChange={(e) => write(e.target.value)}
      />
      <button
        disabled={!phrases.length || phrases.some((x) => clean(x) !== x || x.includes('□'))}
        onClick={() => run(learn)}
      >
        预览并请 AI 提炼
      </button>
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />{' '}
        同类文书自动应用
      </label>
      <button className="ps-save" onClick={() => run(save)}>
        确认并保存新版本
      </button>
      {version > 0 && (
        <>
          <select
            aria-label="历史风格"
            defaultValue=""
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!n) return view(undefined);
              run(async () => view((await styleApi.read(owner, kind, n)).profile));
            }}
          >
            <option value="">查看历史版本</option>
            {Array.from({ length: version }, (_, i) => (
              <option key={i} value={version - i}>
                V{version - i}
              </option>
            ))}
          </select>
          {older && (
            <>
              <pre>{older.phrases.join('\n')}</pre>
              <button
                onClick={() =>
                  run(async () => {
                    if (!confirm('将历史风格另存为新版本？')) return;
                    const r = await styleApi.save(owner, kind, version, older);
                    open(older, r.latest);
                  })
                }
              >
                恢复为新版本
              </button>
            </>
          )}
        </>
      )}
      <small>{pending ? '处理中…' : note}</small>
    </fieldset>
  );
}
