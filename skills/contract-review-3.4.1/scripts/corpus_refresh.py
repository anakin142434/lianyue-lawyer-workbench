"""Explicitly selected corpus, outside the immutable skill package (F09/F17)."""
import argparse
import json
import re
import sys
from pathlib import Path
from datetime import datetime
from file_parser import parse_any_file
from document_model import file_hash, text_hash
from safe_io import write_text
from risk_engine import analyze, VERSION

HEADINGS=('当事人','标的','价款','付款','履行期限','交付','验收','保密','知识产权','违约责任','争议解决','通知送达','不可抗力','解除','转让','担保')
SKIP_DIRS={'.git','.codex','.workbuddy','.contract-review','__pycache__','node_modules','target','_build'}
SKILL_DIR=Path(__file__).resolve().parents[1]


def extract_clause_headings(text,max_items=40):
    # Output only fixed category labels. Never persist arbitrary line prefixes or filenames.
    return [h for h in HEADINGS if h in text][:max_items]


def collect_sources(directory,includes,exclude=()):
    root=Path(directory).resolve()
    if not root.is_dir() or not includes:
        raise ValueError('语料刷新需有效目录和明确纳入清单')
    excluded={Path(p).resolve() for p in exclude}
    paths=set()
    for raw in includes:
        selected=(root/raw).resolve()
        if not selected.is_relative_to(root) or not selected.exists():
            raise ValueError('纳入清单包含越界或不存在的路径')
        for path in selected.rglob('*') if selected.is_dir() else [selected]:
            path=path.resolve()
            if not path.is_relative_to(root) or not path.is_file() or any(path==x or path.is_relative_to(x) for x in excluded):
                continue
            if any(p in SKIP_DIRS or p.startswith('.') for p in path.relative_to(root).parts):
                continue
            if path.suffix.lower() not in ('.txt','.md','.docx','.pdf') or re.search('审查报告|审查修订版|审查清洁版',path.stem):
                continue
            paths.add(path)
    return sorted(paths)


def scan_directory(directory,includes=None,exclude=()):
    records=[]; errors=[]
    for path in collect_sources(directory,includes,exclude):
        source_id=text_hash(str(path.relative_to(Path(directory).resolve())))
        try:
            text=parse_any_file(str(path))
            if len(text.strip())<30:
                raise ValueError('文本过短')
            r=analyze(text,mode='risk-only',filename=path.name)
            records.append({'source_id':source_id,'source_sha256':file_hash(path),
                            'type':r['contract_type'],'chars':len(text),'clause_headings':extract_clause_headings(text),
                            'risk_score':r['risk_score'],'risk_ids':[x['id'] for x in r['risks']]})
        except Exception as exc:
            errors.append({'source_id':source_id,'error_type':type(exc).__name__})
    return {'schema_version':'2.0','engine_version':VERSION,'generated_at':datetime.now().isoformat(),
            'records':records,'errors':errors}


def main(argv=None):
    ap=argparse.ArgumentParser(description='按清单刷新项目语料（不写技能目录）')
    ap.add_argument('directory'); ap.add_argument('--manifest',required=True,help='JSON 相对路径数组，文件或目录')
    ap.add_argument('--exclude-current',action='append',default=[])
    ap.add_argument('--out')
    args=ap.parse_args(argv)
    try:
        includes=json.loads(Path(args.manifest).read_text(encoding='utf-8-sig'))
        if not isinstance(includes,list) or not all(isinstance(x,str) for x in includes):
            raise ValueError('manifest 必须为相对路径字符串数组')
        excluded=[str((Path(args.directory)/x).resolve()) for x in args.exclude_current]
        sources=collect_sources(args.directory,includes,excluded)
        target=Path(args.out).resolve() if args.out else Path(args.directory).resolve()/'.contract-review'/f"corpus_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}.json"
        if target.is_relative_to(SKILL_DIR):
            raise ValueError('项目语料不得写入技能发布目录')
        data=scan_directory(args.directory,includes,excluded)
        write_text(target,json.dumps(data,ensure_ascii=False,indent=2),[*sources,args.manifest])
        print(json.dumps({'success':not data['errors'],'output':str(target),'records':len(data['records']),'errors':len(data['errors'])},ensure_ascii=False))
        return 1 if data['errors'] else 0
    except Exception as exc:
        print(json.dumps({'success':False,'error_type':type(exc).__name__},ensure_ascii=False))
        return 1


if __name__=='__main__':
    sys.exit(main())
