"""Evidence and edit targets are separate. No substring guessing (F02/F10/F11)."""
import re
from document_model import load_docx, text_hash, file_hash


def build_revision_plan(source, result):
    if result.get('review_mode') not in ('full-fix','partial'):
        raise ValueError('仅风险提示或未指定模式的结果不得写回 [F10]')
    _, blocks = load_docx(source)
    blocks = [b for b in blocks if b['text'].strip()]
    text = '\n'.join(b['text'] for b in blocks)
    digest = file_hash(source)
    if result.get('source_text_sha256') != text_hash(text):
        raise ValueError('结果与原文文本指纹不匹配，需重新审查 [F02]')
    if result.get('source_file_sha256', digest) != digest:
        raise ValueError('原文件已改变，需重新审查 [F02]')
    offsets=[]; start=0
    for b in blocks:
        offsets.append((start,start+len(b['text']),b))
        start+=len(b['text'])+1
    entries=[]
    for risk in result.get('risks',[]):
        if risk.get('fix_scope')!='in':
            continue
        edits=[]
        issues=[]
        revised=risk.get('revised') or ''
        if not revised.strip():
            issues.append('修订文本缺失')
        if re.search(r'【[^】]*】|_{2,}',revised):
            issues.append('修订条款含待填写字段')
        if risk.get('manual_only'):
            issues.append('统计、比例或主体关系风险需逐项核对')
        if len(risk.get('standard_clauses',[]))>1:
            issues.append('多条标准条款组合需审核适用范围')
        if risk.get('missing'):
            edits.append({'action':'append'})
        else:
            for loc in risk.get('evidence_locations',[]):
                a,z=loc.get('start'),loc.get('end')
                if not isinstance(a,int) or not isinstance(z,int) or not 0<=a<z<=len(text) or text_hash(text[a:z])!=loc.get('text_hash'):
                    issues.append('证据区间或指纹无效'); continue
                target=next(((lo,b) for lo,hi,b in offsets if lo<=a<z<=hi),None)
                if not target:
                    issues.append('跨段落证据需要人工定位'); continue
                lo,b=target
                if any(max(a,other['start'])<min(z,other['end']) for r in result.get('risks',[])
                       if r.get('fix_scope')=='out' for other in r.get('evidence_locations',[])):
                    issues.append('目标与圈外风险共享句段，需缩小分析单元后再审查')
                # Match a whole sentence; no keyword-to-clause expansion in the writer.
                if (a>lo and text[a-1] not in '。！？；;\n') or (z<lo+len(b['text']) and text[z-1] not in '。！？；;\n'):
                    issues.append('目标不是完整句段'); continue
                if b['in_table']:
                    issues.append('表格内条款需人工处理')
                edits.append({'action':'replace','block_id':b['block_id'],'start':a-lo,'end':z-lo,
                              'text_sha256':loc['text_hash']})
            if not edits:
                issues.append('没有可验证的编辑目标')
        entries.append({'risk_id':risk['id'],'status':'needs_review' if issues else 'ready',
                        'reasons':issues,'edits':edits,'revised':revised,
                        'revision_source':risk.get('revision_source',{}),'reviewed':False})
    return {'schema_version':'2.0','source_file_sha256':digest,'source_text_sha256':text_hash(text),
            'review_mode':result['review_mode'],'entries':entries}


def validate_plan(source, result, supplied=None):
    base=build_revision_plan(source,result)
    if supplied is None:
        plan=base
    else:
        if any(supplied.get(k)!=base[k] for k in ('schema_version','source_file_sha256','source_text_sha256','review_mode')):
            raise ValueError('修订计划版本、原文或模式不匹配')
        original={e['risk_id']:e for e in base['entries']}
        selected=supplied.get('entries',[])
        if len({e.get('risk_id') for e in selected})!=len(selected):
            raise ValueError('修订计划含重复风险项')
        # Omitted items remain visible as skipped rather than silently disappearing.
        merged=[]
        for entry in selected:
            if entry.get('risk_id') not in original:
                raise ValueError('修订计划不得引入圈外条目')
            old=original[entry['risk_id']]
            if entry.get('edits')!=old['edits']:
                raise ValueError('编辑目标与证据不一致；修改目标需要重新形成分析结果')
            if entry.get('status')=='ready':
                if any('圈外' in reason or '无效' in reason or '不是完整' in reason for reason in old['reasons']):
                    raise ValueError('计划涉及圈外或无效位置，不能通过 reviewed 覆盖')
                if entry.get('reviewed') is not True:
                    raise ValueError('外部可执行计划须记录 reviewed=true')
                if not entry.get('revised','').strip() or re.search(r'【[^】]*】|_{2,}',entry['revised']):
                    raise ValueError('已核对计划仍缺少修订文本或有待填写字段')
                entry={**entry,'revision_source':{**old['revision_source'],'adaptation':'reviewed_plan',
                                                'text_sha256':text_hash(entry['revised'])}}
            merged.append(entry)
        for rid,old in original.items():
            if not any(e['risk_id']==rid for e in selected):
                merged.append({**old,'status':'needs_review','reasons':['未纳入本次已核对计划']})
        plan={**base,'entries':merged}
    # All overlapping edits are withheld, regardless of risk sorting.
    conflicts=set()
    for i,left in enumerate(plan['entries']):
        for right in plan['entries'][i+1:]:
            if left['status']!='ready' or right['status']!='ready':
                continue
            if any(a.get('action')==b.get('action')=='replace' and a['block_id']==b['block_id']
                   and max(a['start'],b['start'])<min(a['end'],b['end']) for a in left['edits'] for b in right['edits']):
                conflicts.update((left['risk_id'],right['risk_id']))
    for entry in plan['entries']:
        if entry['risk_id'] in conflicts:
            entry['status']='needs_review'
            entry['reasons']=['编辑区间重叠，需合并修订方案']
    return plan
