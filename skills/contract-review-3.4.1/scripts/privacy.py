"""Report masking; document edits retain original text internally (F09)."""
import re


def mask_sensitive(text):
    text = re.sub(r'(?<!\d)(\d{3})\d{10,11}(\d{3}[\dXx])(?![\dXx])', r'\1***********\2', text)
    text = re.sub(r'(?<!\d)(1\d{2})\d{4}(\d{4})(?!\d)', r'\1****\2', text)
    return re.sub(r'(?<!\d)(\d{4})\d{8,11}(\d{4})(?!\d)', r'\1********\2', text)


def sanitize(value):
    if isinstance(value, str):
        return mask_sensitive(value)
    if isinstance(value, dict):
        return {k: v if k.endswith(('sha256','text_hash')) else sanitize(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [sanitize(v) for v in value]
    return value
