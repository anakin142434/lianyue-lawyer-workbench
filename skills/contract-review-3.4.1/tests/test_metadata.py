import json
import sys
import tempfile
import unittest
import subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from skill_selftest import metadata_errors,ROOT
from runtime_check import capabilities


class Metadata(unittest.TestCase):
    def test_F16_windows_powershell_launcher(self):
        with tempfile.TemporaryDirectory() as td:
            source=Path(td)/'contract.txt'; out=Path(td)/'review.json'
            source.write_text('本合同为服务合同。甲方应支付费用，时间金额另行商议。乙方按约提供服务。',encoding='utf-8')
            run=subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(ROOT/'scripts/run.ps1'),'--file',str(source),'--mode','risk-only','--out',str(out)],capture_output=True,text=True,encoding='utf-8',errors='replace')
            self.assertEqual(run.returncode,0,run.stdout+run.stderr)
            data=json.loads(out.read_text(encoding='utf-8'))
            self.assertTrue(data['success'])
            self.assertEqual(data['data']['review_mode'],'risk-only')

    def test_F16_required_runtime(self):
        self.assertTrue(capabilities()['docx'])
        self.assertTrue((ROOT/'requirements.txt').is_file())

    def test_F19_current_metadata_passes(self):
        self.assertEqual(metadata_errors(ROOT),[])

    def test_F19_version_mismatch_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)/ROOT.name; root.mkdir(); (root/'references').mkdir(); (root/'tests').mkdir()
            for file in ['SKILL.md','_meta.json','test-prompts.json','CHANGELOG.md','references/registry.md']:
                (root/file).write_bytes((ROOT/file).read_bytes())
            data=json.loads((root/'test-prompts.json').read_text(encoding='utf-8-sig'))
            data['version']='9.9.9'; (root/'test-prompts.json').write_text(json.dumps(data),encoding='utf-8')
            self.assertIn('版本不一致: scenarios',metadata_errors(root))

    def test_F19_risk_only_scenario_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)/ROOT.name; root.mkdir(); (root/'references').mkdir()
            for file in ['SKILL.md','_meta.json','test-prompts.json','CHANGELOG.md','references/registry.md']:
                (root/file).write_bytes((ROOT/file).read_bytes())
            data=json.loads((root/'test-prompts.json').read_text(encoding='utf-8-sig'))
            data['cases'][0].update(mode='risk-only',expect_revision=True)
            (root/'test-prompts.json').write_text(json.dumps(data),encoding='utf-8')
            self.assertIn('risk-only 场景与修订期望冲突',metadata_errors(root))


if __name__=='__main__':
    unittest.main(verbosity=2)
