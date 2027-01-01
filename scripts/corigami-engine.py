"""Build or verify the small, offline bp_pipeline payload from pinned sources."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile


def bundle() -> tuple[bytes, bytes]:
    vendor = Path(__file__).resolve().parents[1] / "vendor" / "corigami"
    lock = json.loads((vendor / "source-lock.json").read_text(encoding="utf-8"))
    dest = io.BytesIO()
    with zipfile.ZipFile(dest, mode="w") as z:
        for name, entry in sorted(lock["files"].items()):
            source = (vendor / name).resolve()
            if not source.is_relative_to(vendor.resolve()):
                raise ValueError(f"Invalid source path {name}")
            data = source.read_bytes().replace(b"\r\n", b"\n")
            if hashlib.sha256(data).hexdigest() != entry["sha256"]:
                raise ValueError(f"Unexpected COrigami source change in {name}")
            if not name.startswith("src/bp_pipeline/") or name.endswith(".md"):
                continue
            record = zipfile.ZipInfo(name[4:], date_time=(2026, 1, 1, 0, 0, 0))
            record.create_system = 3
            record.external_attr = 0o100644 << 16
            z.writestr(record, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    notice = (
        "COrigami / bp_pipeline. Copyright 2026 Google LLC.\n"
        f"Source: {lock['repository']} at {lock['commit']}\n"
        "Adapted for Zhezhi Workbench. Local changes: allow unbounded interactive "
        "packing and solving when no explicit budget is requested. Pocket "
        "level shifters inherit the caller's time limit. Bootstrap "
        "adapted from docs/editor/js/py_worker.js for same-origin offline loading.\n"
        "The Flat-Folder port by Jason S. Ku is under the MIT license below.\n"
        "COrigami non-software material, including adapted examples, is licensed "
        "under Creative Commons Attribution 4.0 International.\n"
        "https://creativecommons.org/licenses/by/4.0/\n"
        "This adaptation is not an official Google product.\n\n"
    ) + (vendor / "LICENSE").read_text(encoding="utf-8")
    return dest.getvalue(), notice.encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / "public" / "corigami"
    code, notice = bundle()
    for name, data in [("bp_pipeline.zip", code), ("LICENSE.txt", notice)]:
        path = output / name
        if args.check:
            if name.endswith(".zip"):
                with zipfile.ZipFile(path) as actual, zipfile.ZipFile(io.BytesIO(data)) as expected:
                    if actual.namelist() != expected.namelist() or any(
                        actual.read(k) != expected.read(k) for k in actual.namelist()
                    ):
                        raise ValueError(f"Rebuild {name}")
            elif path.read_bytes().replace(b"\r\n", b"\n") != data:
                raise ValueError(f"Rebuild {name}")
        else:
            path.write_bytes(data)
        print(name, path.stat().st_size, hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()

