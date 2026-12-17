"""Report capabilities and fail if the requested feature cannot run."""
import argparse
import importlib.util
import importlib.metadata
import json
import shutil
import sys


def capabilities():
    modules={name:importlib.util.find_spec(name) is not None for name in ('docx','lxml','pdfplumber','pypdf','pytesseract','PIL')}
    versions={}
    for name in ('python-docx','lxml','pdfplumber','pypdf','Pillow'):
        try:
            versions[name]=importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            versions[name]=None
    return {'python':sys.executable,'python_version':sys.version.split()[0],
            'text':True,'docx':modules['docx'] and modules['lxml'],
            'pdf':modules['pdfplumber'] or modules['pypdf'],
            'ocr':modules['pytesseract'] and modules['PIL'] and bool(shutil.which('tesseract')),
            'versions':versions,'ocr_note':'还需安装 chi_sim/eng 语言包；本探测不保证所有语言可用'}


if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--require',choices=['text','docx','pdf','ocr'],default='docx')
    args=ap.parse_args(); result=capabilities(); print(json.dumps(result,ensure_ascii=False))
    sys.exit(0 if result[args.require] else 1)
