#!/usr/bin/env python3
"""Small checks for Python dependency capability reporting."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from unittest.mock import patch

import office_capabilities


def main() -> None:
    with (
        patch.object(office_capabilities.importlib.metadata, "version", return_value="1.2.3"),
        patch.object(office_capabilities.importlib, "import_module", return_value=object()),
    ):
        assert office_capabilities.package_status("demo", "demo") == {
            "status": "available",
            "version": "1.2.3",
        }

    with (
        patch.object(office_capabilities.importlib.metadata, "version", return_value="1.2.3"),
        patch.object(office_capabilities.importlib, "import_module", side_effect=ImportError("broken")),
    ):
        assert office_capabilities.package_status("demo", "demo") == {
            "status": "failed",
            "version": "1.2.3",
        }

    with patch.object(
        office_capabilities.importlib.metadata,
        "version",
        side_effect=office_capabilities.importlib.metadata.PackageNotFoundError,
    ):
        assert office_capabilities.package_status("demo", "demo") == {
            "status": "unavailable",
            "version": "",
        }

    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        office = office_capabilities.bundled_tool_candidates("office", str(root))[0]
        office.parent.mkdir(parents=True, exist_ok=True)
        office.write_text("", encoding="utf-8")
        raster = office_capabilities.bundled_tool_candidates("rasterizer", str(root))[0]
        raster.parent.mkdir(parents=True, exist_ok=True)
        raster.write_text("", encoding="utf-8")
        with patch.dict(os.environ, {"LIBREOFFICE_BIN": "", "PDFTOPPM_BIN": "", "LIANYUE_WORKBENCH_ROOT": ""}):
            assert office_capabilities.app_root_from(None) is None
            assert office_capabilities.app_root_from(str(root)) == str(root)
            office_bundled = office_capabilities.resolve_tool(
                None,
                ["soffice", "libreoffice"],
                app_root=str(root),
                env_var="LIBREOFFICE_BIN",
                bundled=office_capabilities.bundled_tool_candidates("office", str(root)),
            )
            assert office_bundled == (str(office), "bundled"), office_bundled
            raster_bundled = office_capabilities.resolve_tool(
                None,
                ["pdftoppm", "mutool"],
                app_root=str(root),
                env_var="PDFTOPPM_BIN",
                bundled=office_capabilities.bundled_tool_candidates("rasterizer", str(root)),
            )
            assert raster_bundled == (str(raster), "bundled"), raster_bundled
            custom = root / "custom-tool.exe"
            custom.write_text("", encoding="utf-8")
            with patch.dict(os.environ, {"LIBREOFFICE_BIN": str(custom)}):
                assert office_capabilities.resolve_tool(
                    None,
                    ["soffice", "libreoffice"],
                    app_root=str(root),
                    env_var="LIBREOFFICE_BIN",
                    bundled=office_capabilities.bundled_tool_candidates("office", str(root)),
                ) == (str(custom), "env")
            with patch.dict(os.environ, {"LIANYUE_WORKBENCH_ROOT": str(root)}):
                assert office_capabilities.app_root_from(None) == str(root)
            assert office_capabilities.resolve_tool(
                str(custom),
                ["soffice", "libreoffice"],
                app_root=str(root),
                env_var="LIBREOFFICE_BIN",
                bundled=office_capabilities.bundled_tool_candidates("office", str(root)),
            ) == (str(custom), "explicit")

    print("Python dependency capability imports: PASS")


if __name__ == "__main__":
    main()
