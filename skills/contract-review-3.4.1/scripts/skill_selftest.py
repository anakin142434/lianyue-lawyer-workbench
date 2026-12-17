"""Runtime health and resource consistency; supplements the Rust publication validator."""
import json
import ast
import re
import sys
from pathlib import Path
from runtime_check import capabilities

ROOT=Path(__file__).resolve().parents[1]


def metadata_errors(root):
    root=Path(root); errors=[]
    try:
        skill=(root/'SKILL.md').read_text(encoding='utf-8-sig')
        meta=json.loads((root/'_meta.json').read_text(encoding='utf-8-sig'))
        prompts=json.loads((root/'test-prompts.json').read_text(encoding='utf-8-sig'))
        registry=(root/'references/registry.md').read_text(encoding='utf-8-sig')
        change=(root/'CHANGELOG.md').read_text(encoding='utf-8-sig')
        v=meta['version']
        checks={'frontmatter':bool(re.search(r'^version:\s*'+re.escape(v)+r'\s*$',skill,re.M)),
                'directory':root.name=='contract-review-'+v,'scenarios':prompts.get('version')==v,
                'registry':v in registry.splitlines()[0],
                'changelog':re.search(r'^## \[([^]]+)\]',change,re.M).group(1)==v}
        errors.extend('版本不一致: '+k for k,ok in checks.items() if not ok)
        if len(prompts.get('cases',[]))!=4 or {c.get('round') for c in prompts['cases']}!={'起草','重写','修订','版本'}:
            errors.append('轮次场景不完整')
        for entry in prompts.get('cases',[]):
            if entry.get('mode')=='risk-only' and entry.get('expect_revision'):
                errors.append('risk-only 场景与修订期望冲突')
            target=entry.get('covered_by','').split('::')[0]
            if not (root/target).is_file():
                errors.append('场景回归目标不存在: '+target)
            else:
                method=entry.get('covered_by','').partition('::')[2]
                tree=ast.parse((root/target).read_text(encoding='utf-8-sig'))
                if not method or not any(isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)) and n.name==method for n in ast.walk(tree)):
                    errors.append('场景回归方法不存在: '+entry.get('covered_by',''))
        if not any(c.get('scenario')=='skill-version-mismatch' for c in prompts.get('cases',[])):
            errors.append('缺少技能版本不一致反例')
        for p in re.findall(r'`((?:references|scripts|knowledge_base)/[^`]+)`',skill):
            if not (root/p).exists(): errors.append('必读资源缺失: '+p)
    except Exception as exc:
        errors.append('元数据解析失败: '+str(exc))
    return errors


def main():
    import risk_engine as engine
    from clause_repository import ClauseRepository
    errors=metadata_errors(ROOT)
    rules=engine._build_rules()
    if len({r['id'] for r in rules})!=len(rules): errors.append('规则ID重复')
    for rule in rules:
        if not {'id','name','severity','recommendation','revised','legal_basis'}<=rule.keys(): errors.append('规则字段缺失')
        for pattern in rule.get('patterns',[])+rule.get('guards',[])+rule.get('require_absent',[]):
            try: re.compile(pattern)
            except re.error: errors.append('规则正则非法: '+rule['id'])
    if set(ClauseRepository().clauses)!=engine.CLAUSE_IDS: errors.append('内置条款库编号不完整')
    if not capabilities()['docx']: errors.append('主要 Word 功能缺少依赖；不允许以 SKIP 宣称健康')
    for err in errors: print('[FAIL] '+err)
    print(json.dumps({'success':not errors,'errors':len(errors),'runtime':capabilities()},ensure_ascii=False))
    return 1 if errors else 0


if __name__=='__main__':
    sys.exit(main())
