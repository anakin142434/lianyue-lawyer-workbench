#!/usr/bin/env python3
"""Portable local capability probe. No downloads, uploads, or private path output."""

from __future__ import annotations

import argparse
import importlib
import importlib.metadata
import json
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from path_safety import redact_local_paths


APP_ROOT_ENV = "LIANYUE_WORKBENCH_ROOT"


def app_root_from(explicit: str | None = None) -> str | None:
    raw = str(explicit or "").strip() or os.environ.get(APP_ROOT_ENV, "").strip()
    return str(Path(raw).expanduser()) if raw else None


def bundled_tool_candidates(kind: str, app_root: str | None) -> list[Path]:
    if not app_root:
        return []
    root = Path(app_root)
    if kind == "office":
        name = "soffice.com" if os.name == "nt" else "soffice"
        return [root / "runtime" / "libreoffice" / "program" / name]
    if kind == "rasterizer":
        name = "pdftoppm.exe" if os.name == "nt" else "pdftoppm"
        return [
            root / "runtime" / "poppler" / "bin" / name,
            root / "tools" / "poppler" / "bin" / name,
        ]
    raise ValueError(f"unknown tool kind: {kind}")


def resolve_tool(
    explicit: str | None,
    names: list[str],
    *,
    app_root: str | None = None,
    env_var: str | None = None,
    bundled: list[Path] | None = None,
) -> tuple[str | None, str]:
    if explicit:
        path = Path(explicit).expanduser()
        return (str(path), "explicit") if path.is_file() else (None, "explicit")
    if env_var:
        raw = os.environ.get(env_var, "").strip()
        if raw:
            path = Path(raw).expanduser()
            return (str(path), "env") if path.is_file() else (None, "env")
    for candidate in bundled or []:
        if candidate.is_file():
            return str(candidate), "bundled"
    for name in names:
        found = shutil.which(name)
        if found:
            return found, "PATH"
    return None, "none"


def package_status(distribution: str, module: str) -> dict[str, str]:
    try:
        version = importlib.metadata.version(distribution)
    except importlib.metadata.PackageNotFoundError:
        return {"status": "unavailable", "version": ""}
    try:
        importlib.import_module(module)
    except Exception:
        return {"status": "failed", "version": version}
    return {"status": "available", "version": version}


def discover(explicit: str | None, names: list[str]) -> tuple[str | None, str]:
    if explicit:
        path = Path(explicit).expanduser()
        return (str(path), "explicit") if path.is_file() else (None, "explicit")
    for name in names:
        found = shutil.which(name)
        if found:
            return found, "PATH"
    return None, "none"


def safe_version(executable: str, arguments: list[str]) -> tuple[str, str]:
    try:
        completed = subprocess.run(
            [executable, *arguments],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return "failed", ""
    if completed.returncode != 0:
        return "failed", ""
    line = next((item.strip() for item in completed.stdout.splitlines() if item.strip()), "")
    if not line:
        return "unknown", ""
    return "available", redact_local_paths(line)[:200]


def tool_status(
    explicit: str | None,
    names: list[str],
    version_args: list[str],
    *,
    app_root: str | None = None,
    env_var: str | None = None,
    bundled: list[Path] | None = None,
) -> dict[str, str]:
    executable, discovery = resolve_tool(
        explicit, names, app_root=app_root, env_var=env_var, bundled=bundled
    )
    if not executable:
        return {"status": "unavailable", "tool": "none", "version": "", "discovery": discovery}
    status, version = safe_version(executable, version_args)
    return {
        "status": status,
        "tool": Path(executable).name,
        "version": version,
        "discovery": discovery,
    }


def probe(args: argparse.Namespace) -> dict[str, Any]:
    app_root = app_root_from(getattr(args, "app_root", None))
    office = tool_status(
        args.office_converter,
        ["soffice", "libreoffice"],
        ["--version"],
        app_root=app_root,
        env_var="LIBREOFFICE_BIN",
        bundled=bundled_tool_candidates("office", app_root),
    )
    rasterizer = tool_status(
        args.pdf_rasterizer,
        ["pdftoppm", "mutool"],
        ["-v"],
        app_root=app_root,
        env_var="PDFTOPPM_BIN",
        bundled=bundled_tool_candidates("rasterizer", app_root),
    )
    ffmpeg = tool_status(args.ffmpeg, ["ffmpeg"], ["-version"])
    ffprobe = tool_status(args.ffprobe, ["ffprobe"], ["-version"])
    video_status = "available" if ffmpeg["status"] == ffprobe["status"] == "available" else "unavailable"
    return {
        "schema_version": 1,
        "platform": {
            "system": platform.system(),
            "python": platform.python_version(),
            "arch": platform.machine(),
        },
        "capabilities": {
            "python_pillow": package_status("Pillow", "PIL.Image"),
            "python_docx": package_status("python-docx", "docx"),
            "office_to_pdf": office,
            "pdf_to_png": rasterizer,
            "video": {"status": video_status, "ffmpeg": ffmpeg, "ffprobe": ffprobe},
        },
        "network_required": False,
        "executable_paths_exposed": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="检测本地可移植运行能力；不下载工具、不读取案件材料")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    parser.add_argument("--app-root", help="目标软件根目录；解析其内置 LibreOffice 与 Poppler（也可用环境变量 LIANYUE_WORKBENCH_ROOT）")
    parser.add_argument("--office-converter", help="显式指定 soffice/libreoffice/soffice.com 可执行文件")
    parser.add_argument("--pdf-rasterizer", help="显式指定 pdftoppm/mutool 可执行文件")
    parser.add_argument("--ffmpeg", help="显式指定 ffmpeg")
    parser.add_argument("--ffprobe", help="显式指定 ffprobe")
    args = parser.parse_args()
    result = probe(args)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return
    for name, value in result["capabilities"].items():
        status = value.get("status", "unknown")
        print(f"{name}: {status}")


if __name__ == "__main__":
    main()
