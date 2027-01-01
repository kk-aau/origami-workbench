"""核验或重建 COrigami 的本地 Pyodide。只用 Python 标准库，默认不联网。"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
LOCK = json.loads(Path(__file__).with_suffix(".lock.json").read_bytes())
CACHE = ROOT / ".toolchain" / "corigami-runtime-0.28.0"
RUNTIME = ROOT / "public" / "corigami" / "runtime"
LICENSES = ROOT / "vendor" / "corigami" / "runtime-licenses"


def verify(data, expected, name):
    actual = sha256(data).hexdigest()
    if actual != expected:
        raise ValueError(f"{name} SHA256 校验失败，预期 {expected}，实际 {actual}")


def source(name, offline):
    spec = LOCK["sources"][name]
    path = CACHE / name
    if path.is_file():
        data = path.read_bytes()
        if sha256(data).hexdigest() == spec["sha256"]:
            return name, data
    if offline:
        raise ValueError(f"缺失或损坏的离线原件 {path}")
    with urlopen(spec["url"], timeout=120) as response:
        data = response.read()
    verify(data, spec["sha256"], name)
    path.write_bytes(data)
    return name, data


def local_loader(data):
    # Pyodide 0.28.0 默认设置远程回退地址，且实例化错误只写日志，
    # 导致 loadPyodide 的 Promise 永不返回。只修改这两处行为及调试映射。
    replacements = [
        ('n.setCdnUrl(`https://cdn.jsdelivr.net/pyodide/v${d.version}/full/`)',
         'n.setCdnUrl(i.indexURL)'),
        ('function Te(e){', 'function Te(e,fail){'),
        ('instantiateWasm:Te(e.indexURL)', 'instantiateWasm:Te(e.indexURL,err=>t.failWasm(err))'),
        ('console.warn("wasm instantiation failed!"),console.warn(o)', 'fail(o)'),
        ('let c=await _createPyodideModule(a);',
         'let c=await new Promise((resolve,reject)=>{a.failWasm=reject;'
         '_createPyodideModule(a).then(resolve,reject)});'),
        ('//# sourceMappingURL=pyodide.js.map', ''),
    ]
    js = data.decode("utf-8")
    for original, local in replacements:
        if js.count(original) != 1:
            raise ValueError(f"Pyodide 版本或替换位置异常 {original}")
        js = js.replace(original, local)
    return js.encode("utf-8")


def assemble(files):
    upstream = json.loads(files["pyodide-lock.json"])
    packages = {name: upstream["packages"][name] for name in LOCK["packages"]}
    # NetworkX 3.4.2 的 wheel 没有强制依赖。工坊只用图算法和 NumPy，
    # 无需 Pyodide 通用发行版额外提供的绘图、字体及打包工具。
    packages["networkx"]["depends"] = ["numpy"]
    upstream["packages"] = packages
    runtime = {
        "pyodide.js": local_loader(files["pyodide.js"]),
        "pyodide-lock.json": json.dumps(upstream, separators=(",", ":")).encode(),
        "pyodide.asm.js": files["pyodide.asm.js"],
        "pyodide.asm.wasm": files["pyodide.asm.wasm"],
        "python_stdlib.zip": files["python_stdlib.zip"],
    }
    notices = {}
    for name, data in files.items():
        if name.endswith(".txt"):
            notices[name] = data
        elif name.endswith(".c"):
            notices[name[:-2] + "-LICENSE.txt"] = data.split(b"#include", 1)[0].rstrip() + b"\n"
    for name, pkg in packages.items():
        for dep in pkg["depends"]:
            if dep.replace("_", "-") not in packages:
                raise ValueError(f"{name} 缺失依赖 {dep}")
        file = pkg["file_name"]
        verify(files[file], pkg["sha256"], file)
        runtime[file] = files[file]
        with ZipFile(BytesIO(files[file])) as wheel:
            for member in wheel.namelist():
                if Path(member).name.upper().startswith(("LICENSE", "COPYING", "NOTICE", "METADATA")):
                    notices[member] = wheel.read(member)
    return runtime, notices


def check(directory, hashes, contents=None):
    if contents is not None and contents.keys() != hashes.keys():
        raise ValueError(f"{directory} 重建清单不匹配 {contents.keys() ^ hashes.keys()}")
    for name, digest in hashes.items():
        data = contents[name] if contents is not None else (directory / name).read_bytes()
        verify(data, digest, name)
    if directory == RUNTIME and directory.exists():
        extra = {p.name for p in directory.iterdir()} - hashes.keys()
        if extra:
            raise ValueError(f"存在未锁定的运行文件 {sorted(extra)}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--check", action="store_true", help="逐文件校验运行时与许可（默认）")
    modes.add_argument("--install", action="store_true", help="使用缓存，按需下载后重建")
    modes.add_argument("--offline", action="store_true", help="仅从已校验的原件缓存重建")
    args = parser.parse_args()
    if args.install or args.offline:
        CACHE.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(max_workers=6) as pool:
            files = dict(pool.map(lambda name: source(name, args.offline), LOCK["sources"]))
        runtime, notices = assemble(files)
        # 预先校验全部输出，避免下载或构造失败时覆盖既有运行环境。
        check(RUNTIME, LOCK["runtime"], runtime)
        check(LICENSES, LOCK["licenses"], notices)
        for directory, outputs in ((RUNTIME, runtime), (LICENSES, notices)):
            for name, data in outputs.items():
                dest = directory / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.is_file() or dest.read_bytes() != data:
                    dest.write_bytes(data)
    check(RUNTIME, LOCK["runtime"])
    check(LICENSES, LOCK["licenses"])
    size = sum((RUNTIME / name).stat().st_size for name in LOCK["runtime"])
    print(f"Pyodide {LOCK['version']} 已核验 {len(LOCK['runtime'])} 个文件，共 {size:,} 字节，"
          f"另含 {len(LOCK['licenses'])} 份许可与元数据")


if __name__ == "__main__":
    main()
