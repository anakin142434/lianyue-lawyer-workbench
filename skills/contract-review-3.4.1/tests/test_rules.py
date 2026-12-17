"""Behavior regressions for F01/F04-F10/F13-F19. Synthetic data only."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import risk_engine as e
import compare as compare_module
import report_writer as rw
import corpus_refresh as cr
from clause_repository import ClauseRepository
from safe_io import write_text,preflight
from document_model import text_hash

BASE='本合同为服务合同。甲方应支付费用，时间金额另行商议。乙方按约提供服务。'
def ids(text,**kw):
    return {r['id'] for r in e.analyze(text,**kw)['risks']}


class Rules(unittest.TestCase):
    def test_F01_bundle_failure_rolls_back(self):
        from safe_io import publish_bundle
        with tempfile.TemporaryDirectory() as td:
            root=Path(td); source=root/'staged.txt'; source.write_text('new',encoding='utf-8')
            first=root/'first.txt'; second=root/'second.txt'
            import shutil
            real_copy=shutil.copyfile
            def fail_second(src,dst):
                if first.exists(): raise OSError('simulated disk failure')
                return real_copy(src,dst)
            with mock.patch('shutil.copyfile',side_effect=fail_second):
                with self.assertRaises(OSError): publish_bundle({first:source,second:source})
            self.assertFalse(first.exists()); self.assertFalse(second.exists())

    def test_F15_cli_word_bundle_and_no_overwrite(self):
        from docx import Document
        with tempfile.TemporaryDirectory() as td:
            root=Path(td); source=root/'contract.docx'; doc=Document()
            doc.add_paragraph(BASE+'乙方对任何损失概不负责。'); doc.save(source)
            report=root/'review.json'
            args=[sys.executable,str(Path(e.__file__)),'--file',str(source),'--mode','partial','--fix-items','excessive_exemption','--emit-docx','--out',str(report)]
            run=subprocess.run(args,capture_output=True,text=True,encoding='utf-8')
            self.assertEqual(run.returncode,0,run.stdout+run.stderr)
            data=json.loads(report.read_text(encoding='utf-8'))['data']
            self.assertEqual(data['emitted']['redline']['applied'],1)
            for kind in ('redline','clean'):
                self.assertEqual(Path(data['emitted'][kind]['path']).parent,root)
                self.assertTrue(Path(data['emitted'][kind]['path']).is_file())
            before={p.name:p.read_bytes() for p in root.iterdir()}
            again=subprocess.run(args,capture_output=True,text=True,encoding='utf-8')
            self.assertNotEqual(again.returncode,0)
            self.assertEqual(before,{p.name:p.read_bytes() for p in root.iterdir()})

    def test_F06_semicolon_does_not_share_guards(self):
        self.assertIn('payment_vague',ids('甲方应支付货款，时间金额另行商议；钥匙押金10元。'))

    def test_F04_money_units(self):
        for text,ratio,hit in [('本合同总价款100万元。违约金5000元。','0.005',False),('本合同总价款100000元。违约金5万元。','0.5',True),('本合同总价款1亿元。违约金500万元。','0.05',False),('本合同总价款1,000,000元。违约金500,000元。','0.5',True)]:
            with self.subTest(text=text):
                self.assertEqual(e.penalty_metrics(text)[0]['ratio'],ratio)
                self.assertEqual('penalty_high' in ids(text),hit)

    def test_F04_zero_and_multiple_totals(self):
        for text in ['合同总价0元。违约金100元。','合同总价10元。合同总价20元。违约金10元。']:
            self.assertIsNone(e.penalty_metrics(text)[0]['ratio'])

    def test_F04_multiple_penalties(self):
        self.assertEqual(len(e.penalty_metrics('合同总价100元。违约金20元。违约金50元。')),2)

    def test_F05_no_legal_threshold_or_fixed_rewrite(self):
        r=next(r for r in e.analyze('合同总价100万元。违约金50万元。')['risks'] if r['id']=='penalty_high')
        self.assertIn('业务筛选',r['category']); self.assertTrue(r['manual_only'])
        self.assertNotIn('10%-20%',json.dumps(r,ensure_ascii=False))
        self.assertNotIn('损失的30%为上限',json.dumps(r,ensure_ascii=False))

    def test_F06_unrelated_guards(self):
        for text,extra,rid in [('本劳动合同约定离职后不得从事同类竞争业务。','设备保修12个月。','non_compete'),('本合同甲方应支付货款，时间金额另行商议。','钥匙押金10元。','payment_vague'),('双方争议提交甲方所在地人民法院解决。','本合同履行地为上海。','jurisdiction_risk')]:
            with self.subTest(rule=rid):
                self.assertIn(rid,ids(text,my_role='乙方'))
                self.assertIn(rid,ids(text+extra,my_role='乙方'))

    def test_F06_payment_positive_and_missing_fields(self):
        self.assertNotIn('payment_vague',ids('甲方应在10日内支付货款10000元。'))
        for t in ['甲方支付货款10000元。','甲方应在10日内支付货款。']:
            self.assertIn('payment_vague',ids(t))

    def test_F06_compete_positive_and_fields(self):
        good='本劳动合同竞业限制期限12个月，甲方按月支付经济补偿，限制范围为指定行业。'
        self.assertNotIn('non_compete',ids(good))
        for t in ['竞业限制12个月。','竞业限制由甲方按月支付经济补偿。']:
            self.assertIn('non_compete',ids(t))

    def test_F07_role_independent_termination(self):
        t='本合同约定仅甲方可无理由单方解除，乙方不得解除。'
        for role in ['通用','甲方','乙方']:
            self.assertIn('termination_imbalance',ids(t,my_role=role))

    def test_F07_jurisdiction_role_pair(self):
        t='本合同争议提交甲方所在地人民法院解决。'
        self.assertIn('jurisdiction_risk',ids(t,my_role='乙方'))
        self.assertNotIn('jurisdiction_risk',ids(t,my_role='甲方'))

    def test_F08_library_exact_source(self):
        r=next(r for r in e.analyze(BASE)['risks'] if r['id']=='notice_delivery')
        self.assertEqual(r['revised'],ClauseRepository().clauses['A1']['text'])
        self.assertEqual(r['revision_source']['text_sha256'],text_hash(r['revised']))

    def test_F08_missing_configured_library_fails(self):
        with self.assertRaises(FileNotFoundError):
            e.analyze(BASE,clause_library='certainly-missing-library.json')

    def test_F08_external_markdown(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'lib.md'; p.write_text('### A1 通知\n\n> 外部标准通知正文。\n',encoding='utf-8')
            r=next(r for r in e.analyze(BASE,clause_library=str(p))['risks'] if r['id']=='notice_delivery')
            self.assertEqual(r['revised'],'外部标准通知正文。')

    def test_F09_direct_api_masking_and_source_hash(self):
        text='本合同个人信息联系电话13812345678。身份证11010119900307777X。'
        r=e.analyze(text)
        self.assertNotIn('13812345678',json.dumps(r,ensure_ascii=False))
        self.assertNotIn('11010119900307777X',json.dumps(r,ensure_ascii=False))
        self.assertEqual(r['source_text_sha256'],text_hash(text))

    def test_F09_compare_masking_without_losing_diff(self):
        r=compare_module.compare('电话13812345678','电话13912345678')
        self.assertEqual(r['changed_blocks'],1)
        for text in [json.dumps(r),compare_module.render_markdown(r)]:
            self.assertNotIn('13812345678',text)

    def test_F09_corpus_no_body_prefixes(self):
        result=cr.extract_clause_headings('甲方测试张三\n金额100000元\n第二条 违约责任')
        self.assertEqual(result,['违约责任'])

    def test_F10_risk_only_no_revision_anywhere(self):
        r=e.analyze(BASE,mode='risk-only')
        self.assertTrue(all('revised' not in x and x['fix_scope']=='out' for x in r['risks']))
        for rendered in [rw.render_markdown(r),rw.render_html(r)]:
            self.assertNotIn('修订建议全文',rendered)

    def test_F10_partial_boundary(self):
        r=e.analyze(BASE,mode='partial',fix_items='A1')
        for x in r['risks']:
            self.assertEqual('revised' in x,x['id']=='notice_delivery')
        self.assertIn('按要求保留区',rw.render_markdown(r))

    def test_F13_common_types(self):
        for text,typ in [('本合同为买卖合同。','买卖与担保类'),('本合同为技术服务合同。','服务与承揽类'),('本合同为借款合同。','借贷与债权债务类'),('本合同为承揽合同。','服务与承揽类')]:
            self.assertEqual(e.guess_contract_type('',text),typ)
        self.assertIn('命中',e.analyze('本合同为买卖合同。')['type_note'])

    def test_F13_invalid_type_fails(self):
        with self.assertRaises(ValueError):
            e.analyze(BASE,type_override='不存在类型')

    def test_F13_multiple_candidates_visible(self):
        self.assertGreaterEqual(len(e.analyze('买卖合同与技术服务合同混合。')['type_candidates']),2)

    def test_F14_diff_counts(self):
        r=compare_module.compare('第一条\n原行一\n原行二\n原行三','第一条\n新行一\n新行二')
        self.assertEqual((r['removed_lines'],r['added_lines'],r['changed_blocks']),(3,2,1))
        self.assertEqual(compare_module.compare('同一行','同一行')['changed_blocks'],0)

    def test_F15_warnings_in_all_reports(self):
        r=e.analyze(BASE,mode='partial',fix_items='INVALID')
        with tempfile.TemporaryDirectory() as td:
            rw.render_docx(r,Path(td)/'r.docx')
            from file_parser import parse_any_file
            outputs=[rw.render_markdown(r),rw.render_html(r),parse_any_file(str(Path(td)/'r.docx'))]
            for warning in r['fix_warnings']:
                for output in outputs:
                    self.assertIn(warning,output)

    def test_F15_cli_json_and_error_exit(self):
        script=Path(e.__file__)
        env={**os.environ,'PYTHONIOENCODING':'utf-8','PYTHONDONTWRITEBYTECODE':'1'}
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'result.json'
            ok=subprocess.run([sys.executable,str(script),'--text',BASE,'--out',str(p)],capture_output=True,env=env)
            self.assertEqual(ok.returncode,0,ok.stdout); self.assertTrue(p.is_file())
            bad=subprocess.run([sys.executable,str(script),'--file',str(Path(td)/'missing.docx')],capture_output=True,env=env)
            self.assertNotEqual(bad.returncode,0)

    def test_F01_source_and_existing_result_protected(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'original.txt'; p.write_text(BASE,encoding='utf-8')
            with self.assertRaises(ValueError):
                write_text(p,'bad',[p])
            with self.assertRaises(FileExistsError):
                write_text(p,'bad')
            self.assertEqual(p.read_text(encoding='utf-8'),BASE)
            write_text(Path(td)/'new.txt','good',[p])

    def test_F01_preflight_duplicate(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'new.txt'
            with self.assertRaises(ValueError):
                preflight([p,p])

    def test_F01_atomic_rollback(self):
        from safe_io import atomic_output
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'new.txt'
            with self.assertRaises(RuntimeError):
                with atomic_output(p) as temp:
                    Path(temp).write_text('partial'); raise RuntimeError('test')
            self.assertFalse(p.exists()); self.assertEqual(list(Path(td).iterdir()),[])

    def test_F17_manifest_recursion_exclusion(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td); (root/'child').mkdir()
            (root/'child'/'sample.txt').write_text(BASE,encoding='utf-8')
            current=root/'current.txt'; current.write_text(BASE,encoding='utf-8')
            with self.assertRaises(ValueError):
                cr.scan_directory(td)
            r=cr.scan_directory(td,['.'],[current])
            self.assertEqual(len(r['records']),1)
            self.assertNotIn('sample.txt',json.dumps(r,ensure_ascii=False))
            self.assertNotIn('甲方',json.dumps(r,ensure_ascii=False))

    def test_F17_path_escape(self):
        with tempfile.TemporaryDirectory() as td:
            with self.assertRaises(ValueError):
                cr.collect_sources(td,['..'])

    def test_F18_law_status_not_asserted(self):
        r=e.analyze('本合同甲方处理用户数据和个人信息。')
        data=next(x for x in r['risks'] if x['id']=='personal_data')
        self.assertEqual(data['legal_review']['status'],'pending_review')
        self.assertEqual(data['legal_review']['sources'][0]['status'],'source_missing')
        self.assertNotIn('第13',rw.render_markdown(r))

    def test_scoring_and_fast_mode(self):
        for depth in ['快速','标准','全面']:
            r=e.analyze(BASE,depth=depth)
            self.assertEqual(r['risk_score'],min(100,sum(e.SEVERITY_WEIGHT[x['severity']] for x in r['risks'])))
            if depth=='快速': self.assertEqual(r['low'],0)

    def test_fix_item_parsing_and_rule_completeness(self):
        self.assertEqual(e.parse_fix_items('Ｂ１')[0],{'penalty_high','breach_vague'})
        self.assertEqual(len(e._build_rules()),21)
        self.assertTrue(all(set(x.get('clause',[]))<=e.CLAUSE_IDS for x in e._build_rules()))


if __name__=='__main__':
    unittest.main(verbosity=2)
