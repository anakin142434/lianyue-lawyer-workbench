"""Offline provenance; snapshot existence is not a current-law or applicability certification."""
import re
from pathlib import Path
from document_model import file_hash

KB = Path(__file__).resolve().parents[1] / 'knowledge_base'
SOURCES = {
    '民法典': ('中华人民共和国民法典_20200528.txt', '2020-05-28', 'https://www.court.gov.cn/zixun/xiangqing/233181.html'),
    '劳动合同法': ('中华人民共和国劳动合同法_20121228.txt', '2012-12-28', 'https://flk.npc.gov.cn/'),
    '劳动法': ('中华人民共和国劳动法_20181229.txt', '2018-12-29', 'https://flk.npc.gov.cn/')
}


def legal_status(citation):
    citation = re.split('[：:]', citation, maxsplit=1)[0]
    names = re.findall(r'《([^》]+)》', citation)
    records = []
    for name in names:
        file, date, url = SOURCES.get(name, ('', '', ''))
        path = KB / file if file else None
        records.append({'law': name, 'citation_target': citation, 'snapshot_date': date,
                        'source_url': url, 'snapshot_file': file,
                        'snapshot_sha256': file_hash(path) if path and path.is_file() else None,
                        'status': 'snapshot_available' if path and path.is_file() else 'source_missing',
                        'verified_at': None, 'applicable_at': None})
    return {'status': 'pending_review', 'sources': records,
            'display': '法条条号、现行效力及个案适用待核验；本自动底稿不输出未经核验的法条结论。'}
