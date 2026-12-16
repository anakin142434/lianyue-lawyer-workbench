# -*- coding: utf-8 -*-
"""v0.136 G-01 回归夹具：模板漏掉必需槽位时必须失败，不得静默出件。

用法：python -B retainer_required_slots_check.py <vendor_dir> <work_dir>
输出：一行 JSON（ensure_ascii=False），供 apps/server 的 TS 用例断言。

- 对照场景：未改动模板 → success=True，且授权委托书里真的有逐人明细与证件号；
- 缺槽场景 1：个人-固定/02民事授权委托书.docx 删除 {{PARTY_DETAILS}} → success=False，
  错误信息指向 PARTY_DETAILS（不能再出件把当事人明细/证件号静默丢掉）；
- 缺槽场景 2：个人-固定/04律师事务所函.docx 删除 {{CASE_NO}} → success=False。
"""
import json
import os
import re
import shutil
import sys
import zipfile
from pathlib import Path

sys.dont_write_bytecode = True


def strip_slot(template_path: Path, slot: str) -> int:
    """从 docx 的全部 word/*.xml 中删除槽位文本，模拟模板维护误删。"""
    with zipfile.ZipFile(template_path, "r") as archive:
        contents = {name: archive.read(name) for name in archive.namelist()}
    removed = 0
    needle = slot.encode("utf-8")
    for name, data in list(contents.items()):
        if not (name.startswith("word/") and name.endswith(".xml")):
            continue
        if needle in data:
            removed += data.count(needle)
            contents[name] = data.replace(needle, b"")
    if removed:
        with zipfile.ZipFile(template_path, "w", zipfile.ZIP_DEFLATED) as archive:
            for name, data in contents.items():
                archive.writestr(name, data)
    return removed


def run_case(generate, template_dir: Path, work: Path, label: str, argv: list) -> dict:
    generate.TEMPLATE_DIR = template_dir
    out_dir = work / ("out-" + label)
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True, exist_ok=True)
    previous = os.getcwd()
    os.chdir(out_dir)
    try:
        result = generate.main(["--quiet"] + argv)
    finally:
        os.chdir(previous)
    files = result.get("files") or {}
    return {
        "label": label,
        "success": bool(result.get("success")),
        "errors": result.get("errors") or [],
        "files": {name: path for name, path in files.items()},
        # v0.139 V-01：缺槽位必须结构化回传，服务端据此返回 400 而不是 500。
        "errorKind": result.get("error_kind"),
        "missingSlots": result.get("missing_slots") or [],
        "template": result.get("template"),
        "code": result.get("code"),
    }


def docx_text(path: str) -> str:
    with zipfile.ZipFile(path, "r") as archive:
        return re.sub(r"<[^>]+>", "", archive.read("word/document.xml").decode("utf-8"))


def main() -> int:
    vendor = Path(sys.argv[1]).resolve()
    work = Path(sys.argv[2]).resolve()
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(vendor))
    import generate  # noqa: E402  (路径注入后才可导入)

    base_templates = vendor / "assets" / "templates"
    pristine = work / "templates-pristine"
    broken_party = work / "templates-broken-party"
    broken_case_no = work / "templates-broken-case-no"
    for target in (pristine, broken_party, broken_case_no):
        shutil.copytree(base_templates, target)

    removed_party = strip_slot(broken_party / "个人-固定" / "02民事授权委托书.docx", "{{PARTY_DETAILS}}")
    removed_case_no = strip_slot(broken_case_no / "个人-固定" / "04律师事务所函.docx", "{{CASE_NO}}")

    civil_argv = [
        "--party-type", "individual",
        "--fee-type", "fixed",
        "--upfront-fee", "80000",
        "--case-no", "（2026）粤0305民初1234号",
        "--lawyer-1-name", "合成律师",
        "--party-1-name", "合成甲",
        "--party-1-type", "individual",
        "--party-1-id-no", "440300199001011234",
        "合成甲", "合成乙", "买卖合同纠纷", "80000元", "一审", "合成市合成区人民法院",
    ]

    pristine_result = run_case(generate, pristine, work, "pristine", civil_argv)
    missing_party = run_case(generate, broken_party, work, "missing-party", civil_argv)
    missing_case_no = run_case(generate, broken_case_no, work, "missing-case-no", civil_argv)

    authorization = next(
        (path for name, path in pristine_result["files"].items() if "授权委托书" in name),
        None,
    )
    pristine_text = docx_text(authorization) if authorization and Path(authorization).is_file() else ""

    report = {
        "removedPartyDetails": removed_party,
        "removedCaseNo": removed_case_no,
        "pristine": pristine_result,
        "missingPartyDetails": missing_party,
        "missingCaseNo": missing_case_no,
        "pristineHasPartyDetail": "440300199001011234" in pristine_text,
        "pristineHasCaseNo": "（2026）粤0305民初1234号" in pristine_text,
    }
    print(json.dumps(report, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
