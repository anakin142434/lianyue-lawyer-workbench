#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
合同版本对比（整合版）
对比两份合同（txt/md/docx/pdf）的文本差异，输出 Markdown 差异报告：
- 统计新增/删除行数
- 按条款（第X条）归组差异，便于定位变更条款
- 完整 unified diff 附后

本地运行、只读、无网络。
"""

import argparse
import difflib
import json
import os
import re
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from file_parser import parse_any_file  # noqa: E402
from privacy import sanitize
from safe_io import write_text, preflight


_CLAUSE_RE = re.compile(r"第[一二三四五六七八九十百千\d]+条")


def _clause_of(line: str) -> str:
    m = _CLAUSE_RE.search(line)
    return m.group(0) if m else ""


def compare(old_text: str, new_text: str, context: int = 2) -> dict:
    old_lines = [l.rstrip() for l in old_text.splitlines() if l.strip()]
    new_lines = [l.rstrip() for l in new_text.splitlines() if l.strip()]

    sm = difflib.SequenceMatcher(None, old_lines, new_lines, autojunk=False)
    removed = sum(i2-i1 for tag, i1, i2, j1, j2 in sm.get_opcodes() if tag in ("delete", "replace"))
    added = sum(j2-j1 for tag, i1, i2, j1, j2 in sm.get_opcodes() if tag in ("insert", "replace"))

    # 归组：找出每个变更块涉及的条款号
    changed_clauses = []
    diff_blocks = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            continue
        old_seg = old_lines[i1:i2]
        new_seg = new_lines[j1:j2]
        anchor = ""
        for seg in (old_seg, new_seg):
            for l in seg:
                c = _clause_of(l)
                if c:
                    anchor = c
                    break
            if anchor:
                break
        if not anchor and i1 > 0:
            for l in reversed(old_lines[max(0, i1 - 15):i1]):
                c = _clause_of(l)
                if c:
                    anchor = c + "（附近）"
                    break
        entry = {"clause": anchor or "（未定位条款）", "tag": tag,
                 "removed": old_seg, "added": new_seg}
        diff_blocks.append(entry)
        if anchor and anchor not in changed_clauses:
            changed_clauses.append(anchor)

    diff = list(difflib.unified_diff(old_lines, new_lines, fromfile="旧版本",
                                     tofile="新版本", lineterm="", n=context))
    return sanitize({
        "old_lines": len(old_lines),
        "new_lines": len(new_lines),
        "changed_blocks": len(diff_blocks),
        "removed_lines": removed,
        "added_lines": added,
        "changed_clauses": changed_clauses,
        "blocks": diff_blocks,
        "unified_diff": "\n".join(diff),
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "disclaimer": "文本对比仅反映字面差异，条款语义变化需结合法律判断。",
    })


def render_markdown(r: dict) -> str:
    r = sanitize(r)
    lines = ["# 合同版本差异报告\n"]
    lines.append("## 概览\n")
    lines.append(f"- 旧版本有效行：{r['old_lines']}，新版本有效行：{r['new_lines']}")
    lines.append(f"- 变更块：{r['changed_blocks']} 个（新增约 {r['added_lines']} 行 / 删除约 {r['removed_lines']} 行）")
    if r["changed_clauses"]:
        lines.append(f"- 涉及条款：{'、'.join(r['changed_clauses'])}\n")
    lines.append("## 差异明细\n")
    tag_label = {"replace": "修改", "delete": "删除", "insert": "新增"}
    for b in r["blocks"]:
        lines.append(f"### [{tag_label.get(b['tag'], b['tag'])}] {b['clause']}")
        for l in b["removed"]:
            lines.append(f"- 「{l}」")
        for l in b["added"]:
            lines.append(f"+ 「{l}」")
        lines.append("")
    lines.append("## Unified Diff\n")
    lines.append("```diff\n" + (r["unified_diff"] or "（无差异）") + "\n```")
    lines.append(f"\n---\n*{r['disclaimer']}*")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser(description="合同版本对比（本地运行）")
    ap.add_argument("--old", required=True, help="旧版本合同文件（txt/md/docx/pdf）")
    ap.add_argument("--new", required=True, help="新版本合同文件（txt/md/docx/pdf）")
    ap.add_argument("--context", type=int, default=2, help="unified diff 上下文行数")
    ap.add_argument("--format", default="markdown", choices=["markdown", "json"])
    ap.add_argument("--out", default=None, help="输出文件路径（可选）")
    args = ap.parse_args()

    try:
        old_text = parse_any_file(args.old)
        new_text = parse_any_file(args.new)
        result = compare(old_text, new_text, args.context)
        if args.format == "json":
            output = json.dumps({"success": True, "data": result}, ensure_ascii=False, indent=2)
        else:
            output = render_markdown(result)
        if args.out:
            write_text(args.out, output, [args.old, args.new])
            print(json.dumps({"success": True, "output": os.path.abspath(args.out)}, ensure_ascii=False))
        else:
            # v3.3.2 深度审查修复（P3）：Windows 控制台默认 cp936，个别字符会 UnicodeEncodeError
            try:
                sys.stdout.reconfigure(encoding="utf-8")
            except Exception:
                pass
            print(output)
        return 0
    except Exception as e:
        print(json.dumps(sanitize({"success": False, "error": str(e)}), ensure_ascii=False))
        return 1


if __name__ == "__main__":
    sys.exit(main())
