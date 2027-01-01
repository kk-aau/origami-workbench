"""Verify the vendored SEARCH-22.5 sources and prepare a private catalogue builder."""

import argparse
import hashlib
import importlib.metadata as metadata
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
VENDOR = ROOT / "vendor" / "explori"
REVISION = "973360013b949d43438fea848bce9a04d52b67e6"
TOOLS = ROOT / ".toolchain" / "explori-0101"
DEPS = TOOLS / "catalog" / "deps"
BUILD = TOOLS / "catalog" / "build"
WHEELS = TOOLS / "wheels"
LOCK = json.loads((VENDOR / "source-lock.json").read_text(encoding="utf-8"))
REQUIREMENTS = VENDOR / "requirements-win311.txt"
EXTENSION = DEPS / "src" / "engine" / "math225_core.cp311-win_amd64.pyd"


def check_file(path: Path, expected: str):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"SHA256 不符，停止使用 {path}")


def verify_source(source: Path = VENDOR):
    """Compare the selected source tree with the project's fixed source manifest."""
    if LOCK["commit"] != REVISION:
        raise ValueError("上游源码提交与建库版本不一致")
    for relative, entry in LOCK["files"].items():
        check_file(source / relative, entry["sha256"])
    for relative, expected in LOCK["buildLicenses"].items():
        check_file(VENDOR / relative, expected)
    pins = [f"{name}=={pkg['version']} --hash=sha256:{pkg['sha256']}"
            for name, pkg in LOCK["buildPackages"].items()]
    if REQUIREMENTS.read_text(encoding="utf-8").splitlines() != pins:
        raise ValueError("建库依赖清单与锁文件不一致")


def verify_versions(packages):
    for name, expected in packages.items():
        actual = metadata.version(name)
        if actual != expected:
            raise ValueError(f"{name} 需要 {expected}，当前为 {actual}")


def pip(action, *options):
    subprocess.run([
        sys.executable, "-I", "-B", "-X", "utf8", "-m", "pip", "--isolated", "--disable-pip-version-check",
        "--cache-dir", TOOLS / "pip", action, "--only-binary=:all:", "--no-deps",
        "--require-hashes", "-r", REQUIREMENTS, *options,
    ], check=True, cwd=BUILD)


def compile_extension():
    # Read the project's portable MSVC environment. Never run upstream installers.
    msvc = ROOT / ".toolchain" / "msvc"
    settings = subprocess.check_output(
        ["cmd.exe", "/d", "/u", "/c", "call setup_x64.bat && set"],
        cwd=msvc, encoding="utf-16le",
    )
    env = os.environ.copy()
    for line in settings.splitlines():
        name, _, value = line.partition("=")
        if name.upper() in ("INCLUDE", "LIB", "PATH"):
            env[name.upper()] = value
    compiler = shutil.which("cl.exe", path=env["PATH"])
    if not compiler or not Path(compiler).resolve().is_relative_to(msvc.resolve()):
        raise RuntimeError("未找到项目 MSVC x64 编译器")
    base = Path(sys.base_prefix)
    EXTENSION.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        compiler, "/nologo", "/utf-8", "/std:c++17", "/EHsc", "/O2", "/LD", "/MD",
        "/DNDEBUG", f"/I{base / 'include'}", f"/I{DEPS / 'pybind11/include'}",
        VENDOR / "src/core/math225_core.cpp", "/link", "/Brepro", f"/LIBPATH:{base / 'libs'}",
        f"/OUT:{EXTENSION.name}", "/IMPLIB:math225_core.lib",
    ], env=env, cwd=BUILD, check=True)
    (BUILD / EXTENSION.name).replace(EXTENSION)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="校验源码、环境并实际加载内核（默认）")
    mode.add_argument("--source-only", action="store_true", help="只校验上游源码和许可清单")
    mode.add_argument("--download", action="store_true", help="从 PyPI 下载并校验锁定的 wheel")
    mode.add_argument("--build", action="store_true", help="用缓存的 wheel 离线安装并编译扩展")
    args = cli.parse_args()
    verify_source()
    print(f"SEARCH-22.5 {REVISION} 源码校验通过", flush=True)
    if args.source_only:
        return
    if (sys.platform != "win32" or sys.version_info[:2] != (3, 11) or sys.maxsize <= 2**32
            or Path(sys.prefix).resolve() != (ROOT / ".venv").resolve()):
        cli.error("请使用项目 .venv 下的 Windows x64 Python 3.11")
    sys.dont_write_bytecode = True
    BUILD.mkdir(parents=True, exist_ok=True)
    os.environ.update(TEMP=str(BUILD), TMP=str(BUILD), MPLBACKEND="Agg",
                      MPLCONFIGDIR=str(BUILD / "mpl"), PYTHONDONTWRITEBYTECODE="1")
    if args.download:
        pip("download", "--index-url", "https://pypi.org/simple", "--dest", WHEELS)
    if args.download or args.build:
        for pkg in LOCK["buildPackages"].values():
            check_file(WHEELS / pkg["wheel"], pkg["sha256"])
    if args.download:
        return

    verify_versions(LOCK["projectPackages"])
    cbc = metadata.distribution("PuLP").locate_file("pulp/solverdir/cbc/win/i64")
    check_file(cbc / "cbc.exe", LOCK["cbc"]["sha256"])
    check_file(cbc / "coin-license.txt", LOCK["cbc"]["licenseSha256"])
    if args.build:
        pip("install", "--no-index", "--find-links", WHEELS, "--target", DEPS,
            "--no-compile", "--upgrade")
        compile_extension()
    sys.path[:0] = [str(VENDOR), str(DEPS)]
    verify_versions({name: pkg["version"] for name, pkg in LOCK["buildPackages"].items()})
    from src.engine import fold225, math225_core, tiling2cp, topology2tiling, tree
    if (Path(math225_core.__file__).resolve() != EXTENSION.resolve()
            or any(not Path(module.__file__).resolve().is_relative_to(VENDOR)
                   for module in (fold225, tiling2cp, topology2tiling, tree))):
        raise RuntimeError("建库模块来源与预期目录不一致")
    print(f"Python {sys.version.split()[0]}，依赖与内核加载通过")
    print(f"{EXTENSION.name} SHA256 {hashlib.sha256(EXTENSION.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()

