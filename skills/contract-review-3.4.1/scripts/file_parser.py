#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
文件解析器（整合版）
支持：TXT/MD、DOCX、PDF（图片 OCR 需本机安装 pytesseract + tesseract，可选）。

设计原则：
- 优雅降级：优先 pdfplumber，失败回退 pypdf/PyPDF2；不因缺少可选库而整体失败。
- 仅读取，不修改任何文件。
"""

import os
from typing import List


def _parse_txt(file_path: str) -> str:
    for encoding in ("utf-8-sig", "gbk", "big5"):
        try:
            with open(file_path, "r", encoding=encoding) as f:
                return f.read()
        except UnicodeDecodeError:
            continue
    raise ValueError(f"无法识别文件编码: {file_path}")


def _parse_docx(file_path: str, view='final') -> str:
    from document_model import load_docx
    _, blocks = load_docx(file_path, view)
    return "\n".join(b['text'] for b in blocks if b['text'].strip())


def _extract_pdf_text(file_path: str) -> str:
    # 优先 pdfplumber（版面还原更好）；任何解析异常都降级到下一方案
    try:
        import pdfplumber
        with pdfplumber.open(file_path) as pdf:
            pages = [page.extract_text() or "" for page in pdf.pages]
        text = "\n".join(p for p in pages if p.strip())
        if text.strip():
            return text
    except ImportError:
        pass
    except Exception:
        pass
    # 回退 pypdf / PyPDF2
    try:
        try:
            from pypdf import PdfReader
        except ImportError:
            from PyPDF2 import PdfReader
        with open(file_path, "rb") as f:
            reader = PdfReader(f)
            text = "\n".join((page.extract_text() or "") for page in reader.pages)
        if text.strip():
            return text
        raise ValueError("PDF 未提取到文本（可能是扫描件）")
    except Exception as e:
        raise ValueError(f"PDF 解析失败（文件可能损坏或为扫描件）: {e}")


def _parse_image(file_path: str) -> str:
    try:
        import pytesseract
        from PIL import Image
    except ImportError:
        raise ImportError("解析图片需要 OCR 支持: pip install pytesseract Pillow，并安装 tesseract（含 chi_sim 语言包）")
    with Image.open(file_path) as img:
        return pytesseract.image_to_string(img, lang="chi_sim+eng", timeout=60)


def parse_any_file(file_path: str) -> str:
    """按扩展名解析文件并返回文本。仅支持本地文件，只读。"""
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"文件不存在: {file_path}")
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".doc":
        raise ValueError("暂不支持旧版二进制 .doc 格式，请先在 Word 中另存为 .docx 或 .pdf 后重试")
    if ext in (".txt", ".md", ".markdown"):
        return _parse_txt(file_path)
    if ext == ".docx":
        return _parse_docx(file_path)
    if ext == ".pdf":
        return _extract_pdf_text(file_path)
    if ext in (".jpg", ".jpeg", ".png", ".bmp"):
        return _parse_image(file_path)
    # 未知扩展名：检测 OLE 魔数（旧版 Office 文件被改了扩展名的情况）
    with open(file_path, "rb") as f:
        if f.read(8) == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
            raise ValueError(f"检测到旧版 Office 二进制格式（{ext}），请先另存为 .docx 后重试")
    raise ValueError(f'不支持的扩展名: {ext}')
