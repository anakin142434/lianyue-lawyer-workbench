"""Versioned standard texts; a missing explicit library is an error, never a silent fallback."""
import json
import os
import re
from pathlib import Path
from document_model import file_hash, text_hash

DEFAULT_LIBRARY = Path(__file__).resolve().parents[1] / 'references' / 'standard_clauses.json'


class ClauseRepository:
    def __init__(self, path=None):
        self.path = Path(path or os.environ.get('CONTRACT_REVIEW_CLAUSE_LIBRARY') or DEFAULT_LIBRARY).resolve()
        raw = self.path.read_text(encoding='utf-8-sig')
        if self.path.suffix.lower() == '.json':
            data = json.loads(raw)
            self.version = data['version']
            self.clauses = data['clauses']
        else:
            self.version = 'external-' + text_hash(raw)[:12]
            self.clauses = {}
            for match in re.finditer(r'^###\s+([A-D]\d+)\s+([^\n]+)\n(.*?)(?=^###\s|\Z)', raw, re.M | re.S):
                body = '\n'.join(line[1:].lstrip() for line in match[3].splitlines() if line.startswith('>')).strip()
                if body:
                    self.clauses[match[1]] = {'title': match[2], 'text': body, 'types': ['*']}
        if not self.clauses:
            raise ValueError('条款库没有可解析条款 [F08]')
        self.sha256 = file_hash(self.path)
        for key, item in self.clauses.items():
            if not re.fullmatch(r'[A-D]\d+', key) or not isinstance(item.get('text'), str) or not item['text'].strip():
                raise ValueError(f'无效条款库条目: {key} [F08]')

    def resolve(self, rule, contract_type):
        selected = []
        for key in rule.get('clause', []):
            item = self.clauses.get(key)
            if item and ('*' in item.get('types', ['*']) or contract_type in item['types']):
                selected.append({'id': key, **item})
        if selected:
            revised = '\n\n'.join(x['text'] for x in selected)
            source = {'kind': 'standard_library', 'file': str(self.path), 'version': self.version,
                      'file_sha256': self.sha256, 'clause_ids': [x['id'] for x in selected],
                      'text_sha256': text_hash(revised)}
        else:
            revised = rule.get('revised', '')
            source = {'kind': 'engine_fallback', 'version': '3.4.1', 'clause_ids': [],
                      'reason': '条款库未覆盖此风险或不适用当前类型', 'text_sha256': text_hash(revised)}
        return revised, source, selected
