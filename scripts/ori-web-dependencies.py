"""Refresh only when the WASM dependency graph changes (Python 3.11+, Cargo).

Use scripts/toolchain-env.ps1 on Windows. The regular web build just verifies
the frozen files and never runs Cargo or downloads dependencies.
"""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
import tomllib
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "vendor/ori-web-dependencies"
REGISTRY = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo")) / "registry/cache"
TARGET = "wasm32-unknown-unknown"
PROJECTS = {
    "wasm/design-wasm": "zhezhi-design-wasm",
    "wasm/precrease-wasm": "zhezhi-precrease-wasm",
    "vendor/cp-detect/ori-studio": "oristudio-cp-detect-wasm",
}


def dependencies():
    result = {}
    for directory, package in PROJECTS.items():
        tree = subprocess.check_output([
            "cargo", "tree", "--locked", "--target", TARGET, "-e", "normal,build",
            "--manifest-path", directory + "/Cargo.toml", "-p", package,
            "--prefix", "none", "--format", "{p}",
        ], cwd=ROOT, encoding="utf-8")
        lock = directory + "/Cargo.lock"
        packages = tomllib.loads((ROOT / lock).read_text("utf-8"))["package"]
        locked = {(p["name"], p["version"]): p for p in packages}
        for line in tree.splitlines():
            name, version, *_ = line.split()
            item = locked[name, version.removeprefix("v")]
            if "source" not in item:
                continue  # Local sources are frozen separately in wasm/ and vendor/.
            if item["source"] != "registry+https://github.com/rust-lang/crates.io-index":
                raise ValueError(f"Unexpected registry: {item}")
            filename = f'{name}-{item["version"]}.crate'
            record = result.setdefault(filename, {"sha256": item["checksum"], "locks": set()})
            if record["sha256"] != item["checksum"]:
                raise ValueError(f"Conflicting checksums for {filename}")
            record["locks"].add(lock)
    return result


def collect():
    records = dependencies()
    archive, notices = io.BytesIO(), io.BytesIO()
    with zipfile.ZipFile(archive, "w") as bundle:
        for filename, record in sorted(records.items()):
            raw = next((b for path in REGISTRY.glob("*/" + filename)
                        if hashlib.sha256(b := path.read_bytes()).hexdigest() == record["sha256"]), None)
            if raw is None:
                raise ValueError(f"Missing or damaged Cargo package: {filename}")
            bundle.writestr(zipfile.ZipInfo(filename), raw)
            record["locks"] = sorted(record["locks"])
            with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as crate:
                base = filename.removesuffix(".crate") + "/"
                metadata = tomllib.loads(crate.extractfile(base + "Cargo.toml").read().decode())["package"]
                license_id = metadata.get("license") or metadata["license-file"]
                licenses = sorted(f.name for f in crate if f.isfile() and (
                    re.match(r"^(licen[sc]e|notice|copying|copyright|authors|third.party)", Path(f.name).name, re.I)
                    or f.name == base + metadata.get("license-file", "")))
                if not licenses:
                    raise ValueError(f"No license material found: {filename}")
                record["license"] = license_id
                url = f'https://crates.io/crates/{metadata["name"]}/{metadata["version"]}'
                notices.write(f"\n==== {url} ({license_id}) ====\n".encode())
                for name in licenses:
                    notices.write(f"\n---- {name} ----\n".encode())
                    notices.write(crate.extractfile(name).read() + b"\n")
    OUT.mkdir(exist_ok=True)
    (OUT / "crates.zip").write_bytes(archive.getvalue())
    (OUT / "NOTICES.txt").write_bytes(notices.getvalue())
    data = {"target": TARGET, "packages": records}
    (OUT / "packages.json").write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
    print(f"Collected {len(records)} verified crates for {TARGET}")


if __name__ == "__main__":
    collect()
