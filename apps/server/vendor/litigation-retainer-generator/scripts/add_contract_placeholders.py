#!/usr/bin/env python3
"""一次性模板维护（R-10 委托文书契约扩展）：把案号、逐人当事人明细、统一社会信用代码写入模板。

策略与 add_title_placeholders.py 一致：只在段落内 w:t 拼接文本上做替换，再把替换文本
最小化回写到被覆盖的 run（首个被覆盖 run 承载替换文本，其余只去掉被覆盖片段），不改标签结构。
逐人明细另需一个独立段落，故对 4 份授权委托书在「委 托 人/委托方」行后新增一个只含
{{PARTY_DETAILS}} 的段落；该段落的 XML 单独比对，去掉后其余结构指纹必须与打补丁前完全一致。

白名单与替换（每份文件必须命中预期次数，否则脚本失败退出）：

1. 民事委托代理合同 ×4：甲方因与…纠纷一案 → 插入 {{CASE_NO}}。
2. 民事授权委托书 ×4：…纠纷一案中 → 插入 {{CASE_NO}}；并在「委 托 方/人」行后
   新增一个 {{PARTY_DETAILS}} 段落（逐人结构化渲染槽位）。
3. 民事律师事务所函 ×4：…案件中 → 插入 {{CASE_NO}}。
4. 刑事辩护委托合同 / 刑事授权委托书：…一案 / …案件的 → 插入 {{CASE_NO}}。
5. 法定代表人身份证明 ×2：单位全称行补 {{CREDIT_CODE}}。

只允许改 word/document.xml，其余部件字节不变；--dry-run 只预检不落盘。
"""
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

SKILL_ROOT = Path(__file__).resolve().parent.parent
TEMPLATE_DIR = SKILL_ROOT / "assets" / "templates"

WT = re.compile(r"(<w:t(?:\s[^>]*)?>)(.*?)(</w:t>)", re.S)
PARA = re.compile(r"<w:p(?:\s[^>]*)?>.*?</w:p>", re.S)
PPR = re.compile(r"<w:pPr>.*?</w:pPr>", re.S)

# rel -> 文本替换列表（按顺序执行，每项必须恰好命中 1 次）
TEXT_TARGETS = {
    "个人-固定/01民事委托代理合同.docx": [("纠纷一案，现委托乙方律师", "纠纷一案（案号：{{CASE_NO}}），现委托乙方律师")],
    "个人-半风险/01民事委托代理合同.docx": [("纠纷一案，现委托乙方律师", "纠纷一案（案号：{{CASE_NO}}），现委托乙方律师")],
    "公司-固定/01民事委托代理合同.docx": [("纠纷一案，现委托乙方律师", "纠纷一案（案号：{{CASE_NO}}），现委托乙方律师")],
    "公司-半风险/01民事委托代理合同.docx": [("纠纷一案，现委托乙方律师", "纠纷一案（案号：{{CASE_NO}}），现委托乙方律师")],
    "个人-固定/02民事授权委托书.docx": [("一案中，作为我方", "一案（案号：{{CASE_NO}}）中，作为我方")],
    "个人-半风险/02民事授权委托书.docx": [("一案中，作为我方", "一案（案号：{{CASE_NO}}）中，作为我方")],
    "公司-固定/02民事授权委托书.docx": [("纠纷一案中，作为我方", "纠纷一案（案号：{{CASE_NO}}）中，作为我方")],
    "公司-半风险/02民事授权委托书.docx": [("纠纷一案中，作为我方", "纠纷一案（案号：{{CASE_NO}}）中，作为我方")],
    "个人-固定/04律师事务所函.docx": [("案件中", "（案号：{{CASE_NO}}）案件中")],
    "个人-半风险/04律师事务所函.docx": [("案件中", "（案号：{{CASE_NO}}）案件中")],
    "公司-固定/05律师事务所函.docx": [("案件中", "（案号：{{CASE_NO}}）案件中")],
    "公司-半风险/05律师事务所函.docx": [("案件中", "（案号：{{CASE_NO}}）案件中")],
    "刑事/01刑事辩护委托合同.docx": [("一案，委托乙方律师提供刑事法律服务", "一案（案号：{{CASE_NO}}），委托乙方律师提供刑事法律服务")],
    "刑事/02刑事授权委托书.docx": [("案件的犯罪嫌疑人（被告人）", "案件（案号：{{CASE_NO}}）的犯罪嫌疑人（被告人）")],
    "公司-固定/03法定代表人身份证明.docx": [("单位全称（盖章）：{{PLAINTIFF}}", "单位全称（盖章）：{{PLAINTIFF}}    统一社会信用代码：{{CREDIT_CODE}}")],
    "公司-半风险/03法定代表人身份证明.docx": [("单位全称（盖章）：{{PLAINTIFF}}", "单位全称（盖章）：{{PLAINTIFF}}    统一社会信用代码：{{CREDIT_CODE}}")],
}

# rel -> 新增 {{PARTY_DETAILS}} 段落的锚点（插入到锚点段落之后）
PARTY_DETAILS_ANCHORS = {
    "个人-固定/02民事授权委托书.docx": "委 托 人：{{PLAINTIFF}}",
    "个人-半风险/02民事授权委托书.docx": "委 托 人：{{PLAINTIFF}}",
    "公司-固定/02民事授权委托书.docx": "委 托 方：{{PLAINTIFF}}",
    "公司-半风险/02民事授权委托书.docx": "委 托 方：{{PLAINTIFF}}",
}


def _parts(path):
    with zipfile.ZipFile(path) as archive:
        return archive.namelist(), {name: archive.read(name) for name in archive.namelist()}


def _fingerprint(contents):
    items = []
    for name in sorted(contents):
        if not (name.endswith(".xml") or name.endswith(".rels")):
            continue
        root = ElementTree.fromstring(contents[name])
        for element in root.iter():
            element.text = None
            element.tail = None
        items.append(name + "|" + ElementTree.tostring(root, encoding="utf-8").decode("utf-8"))
    return items


def distribute_replace(runs, span_start, span_end, replacement):
    """把拼接文本 [span_start, span_end) 换成 replacement，回写到 runs。"""
    new_runs = []
    placed = False
    for start, end, text in runs:
        if end <= span_start or start >= span_end:
            new_runs.append([start, end, text])
            continue
        head = text[: max(0, min(len(text), span_start - start))]
        tail = text[max(0, min(len(text), span_end - start)):]
        if not placed:
            new_runs.append([start, start + len(head) + len(replacement) + len(tail), head + replacement + tail])
            placed = True
        else:
            new_runs.append([start, start + len(head) + len(tail), head + tail])
    return new_runs


def _rebuild_paragraph(para, wts, new_texts):
    sub_pieces = []
    sub_last = 0
    for m, new_text in zip(wts, new_texts):
        sub_pieces.append(para[sub_last:m.start()])
        sub_pieces.append(m.group(1) + new_text + m.group(3))
        sub_last = m.end()
    sub_pieces.append(para[sub_last:])
    return "".join(sub_pieces)


def _paragraph_runs(wts):
    runs = [[0, 0, m.group(2)] for m in wts]
    pos = 0
    for run in runs:
        run[0], run[1] = pos, pos + len(run[2])
        pos = run[1]
    return runs


def replace_in_document(xml, needle, replacement):
    """在 document.xml 里按段落定位 needle 并替换一次；返回 (新 xml, 命中次数)。"""
    pieces = []
    last = 0
    hits = 0
    for pm in PARA.finditer(xml):
        para = pm.group(0)
        wts = list(WT.finditer(para))
        if not wts:
            continue
        concat = "".join(m.group(2) for m in wts)
        if needle not in concat:
            continue
        index = concat.index(needle)
        runs = distribute_replace(_paragraph_runs(wts), index, index + len(needle), replacement)
        pieces.append(xml[last:pm.start()])
        pieces.append(_rebuild_paragraph(para, wts, [run[2] for run in runs]))
        last = pm.end()
        hits += 1
    pieces.append(xml[last:])
    return "".join(pieces), hits


def insert_party_details_paragraph(xml, anchor):
    """在包含 anchor 的段落之后插入一个 {{PARTY_DETAILS}} 段落（正文 12 磅）。"""
    pieces = []
    last = 0
    hits = 0
    inserted = []
    for pm in PARA.finditer(xml):
        para = pm.group(0)
        concat = "".join(m.group(2) for m in WT.finditer(para))
        if anchor not in concat:
            continue
        ppr = PPR.search(para)
        new_para = (
            "<w:p>"
            + (ppr.group(0) if ppr else "")
            + '<w:r><w:rPr><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>'
            + '<w:t xml:space="preserve">{{PARTY_DETAILS}}</w:t></w:r>'
            + "</w:p>"
        )
        pieces.append(xml[last:pm.end()])
        pieces.append(new_para)
        inserted.append(new_para)
        last = pm.end()
        hits += 1
    pieces.append(xml[last:])
    return "".join(pieces), hits, inserted


def patch_docx(path: Path, rel: str, dry_run: bool = False):
    names, contents = _parts(path)
    xml = contents["word/document.xml"].decode("utf-8")
    if "{{CASE_NO}}" in xml or "{{PARTY_DETAILS}}" in xml:
        return {"patched": False, "message": f"跳过（已打过补丁）：{rel}"}

    for needle, replacement in TEXT_TARGETS.get(rel, []):
        xml, hits = replace_in_document(xml, needle, replacement)
        if hits != 1:
            raise SystemExit(f"❌ {rel}: 替换「{needle}」命中 {hits} 次，预期 1 次")

    inserted = []
    anchor = PARTY_DETAILS_ANCHORS.get(rel)
    if anchor:
        xml, hits, inserted = insert_party_details_paragraph(xml, anchor)
        if hits != 1:
            raise SystemExit(f"❌ {rel}: 锚点「{anchor}」命中 {hits} 次，预期 1 次")

    # 结构证明：去掉新增段落后的 document.xml 与原模板除文字外完全一致
    reverted = dict(contents)
    reverted_xml = xml
    for paragraph in inserted:
        reverted_xml = reverted_xml.replace(paragraph, "", 1)
    reverted["word/document.xml"] = reverted_xml.encode("utf-8")
    if _fingerprint(reverted) != _fingerprint(contents):
        raise SystemExit(f"❌ {rel}: 非文字结构发生变化")

    if not dry_run:
        contents["word/document.xml"] = xml.encode("utf-8")
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            for name in names:
                archive.writestr(name, contents[name])
    return {"patched": True, "message": ("预检通过：" if dry_run else "✔ ") + rel}


def main():
    dry_run = "--dry-run" in sys.argv
    touched = 0
    for rel in sorted(set(TEXT_TARGETS) | set(PARTY_DETAILS_ANCHORS)):
        path = TEMPLATE_DIR / rel
        if not path.is_file():
            raise SystemExit(f"❌ 模板不存在：{path}")
        result = patch_docx(path, rel, dry_run=dry_run)
        print(result["message"])
        if not result["patched"]:
            continue
        touched += 1
        _, contents = _parts(path)
        text = re.sub(r"<[^>]+>", "", contents["word/document.xml"].decode("utf-8"))
        expected = set()
        if rel in TEXT_TARGETS:
            expected.add("{{CASE_NO}}" if "CASE_NO" in str(TEXT_TARGETS[rel]) else "{{CREDIT_CODE}}")
        if rel in PARTY_DETAILS_ANCHORS:
            expected.add("{{PARTY_DETAILS}}")
        missing = sorted(item for item in expected if item not in text)
        if missing:
            raise SystemExit(f"❌ {rel}: 占位符未落位 {missing}")
    print(f"\n共处理 {touched} 份模板。")
    if dry_run:
        raise SystemExit("dry-run 结束")


if __name__ == "__main__":
    main()
