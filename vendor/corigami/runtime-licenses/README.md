# 基础形工作区的离线 Python 运行时

本目录保存随运行环境分发的许可、版权声明和 wheel 元数据。应用用户无需安装 Python、Node 或浏览器插件。计算使用同源 Worker，运行时由应用本地提供。下文命令用于开发和复核，均从 `workbench-tauri/` 执行。

## 组件与来源

| 组件 | 版本与来源 | 许可文件 |
| --- | --- | --- |
| Pyodide、Hiwire | [Pyodide 0.28.0](https://github.com/pyodide/pyodide/tree/0.28.0)、[Hiwire 6a1e672](https://github.com/hoodmane/hiwire/tree/6a1e67280a15d929ebeceee54a6358c9c8d5f697) | `Pyodide-LICENSE.txt`，MPL 2.0 |
| Python 解释器与标准库 | [CPython 3.13.2](https://github.com/python/cpython/tree/v3.13.2) | `CPython-LICENSE.txt` 及 libexpat、libffi、libmpdec、HACL、zlib 声明 |
| WebAssembly 运行支持 | [Emscripten 4.0.9](https://github.com/emscripten-core/emscripten/tree/4.0.9) | `Emscripten-LICENSE.txt` |
| 数值计算 | [NumPy 2.2.5](https://github.com/numpy/numpy/tree/v2.2.5) | `numpy-2.2.5.dist-info/`、`numpy/` 和 `NumPy-*.txt`，含 LAPACK Lite、Dragon4、libdivide |
| 图算法 | [NetworkX 3.4.2](https://github.com/networkx/networkx/tree/networkx-3.4.2) | `networkx-3.4.2.dist-info/` |
| XML 处理 | [lxml 5.4.0](https://github.com/lxml/lxml/tree/lxml-5.4.0)，链接 libxml2 2.9.10、libxslt 1.1.33 | `lxml-5.4.0.dist-info/`、ElementTree 和两项链接库声明。XSL 资源中的原始声明随 wheel 保留 |
| 类型校验 | pydantic 2.10.6、pydantic-core 2.27.2、annotated-types 0.7.0、typing-extensions 4.14.0 | 各自的 `*.dist-info/` 含原始许可和 METADATA |

全部原件 URL、输入与输出 SHA256 见源码附件的 `scripts/corigami-runtime.lock.json`。从 [COrigami 6d59e2a 的 py_worker.js](https://github.com/google-deepmind/origami-design/blob/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d/docs/editor/js/py_worker.js) 取 Pyodide 版本和四个直接包名。上游业务代码及其许可另外维护。

## 本地修订

- `public/corigami/runtime/` 含 12 项运行文件，共 19,758,626 字节。Pyodide 核心 WASM、Emscripten 脚本、标准库和 7 个 wheel 均为上游原件。开发时已将 5 个核心输入与 npm 的 [pyodide-0.28.0.tgz](https://registry.npmjs.org/pyodide/-/pyodide-0.28.0.tgz) 逐文件比对。原始锁中 `info.version` 为 `0.28.0.dev0`，原样保留。JS 加载器和实际解释器报告的版本均为 `0.28.0`。
- `scripts/corigami-runtime.py` 的 `local_loader` 给出对 MPL 2.0 文件 `pyodide.js` 的完整修改。将回退地址限定到传入的本地 `indexURL`，移除未分发的调试映射引用，WASM 实例化失败时将异常传给调用方，避免初始化永久等待。上游源码见上表，变更脚本随对应源码附件提供。
- 仅保留直接包和所需的传递依赖。NetworkX 的 METADATA 未声明强制依赖。保留 NumPy，移除 Pyodide 通用锁中额外的 decorator、setuptools、matplotlib 及其仅供这些包使用的依赖，共少载入 13 个 wheel、10,923,248 字节。此运行环境只面向工坊计算，不提供 Matplotlib 绘图或在线安装。
- 独立 Worker 的响应头需允许 `script-src 'self' 'wasm-unsafe-eval'` 和 `connect-src 'self'`，主页面保持原策略。以 `application/wasm` 传输 WASM，以 JavaScript MIME 传输脚本。仅在 Worker 启动后加载这些资产。

## 核验、重建与测试

使用 Python 3.11 或更高版本的标准库即可执行维护脚本。已检入运行文件的开发构建无需安装步骤。原件缓存在 `.toolchain/corigami-runtime-0.28.0/`。

```powershell
. ./scripts/toolchain-env.ps1
python -B scripts/corigami-runtime.py --check
python -B scripts/corigami-runtime.py --offline
python -B scripts/corigami-runtime.py --install
```

以上是三种独立操作。`--check` 默认离线校验 12 个运行文件及 33 份原始声明和元数据。`--offline` 从已核验的完整缓存重建。`--install` 仅在原件缺失或校验不符时联网下载，逐项匹配 SHA256 后重建。重建器拒绝额外运行资产，不会清除用户文件。

Edge 探针单独执行。使用已有的 Playwright 模块，或通过环境变量 `CORIGAMI_PLAYWRIGHT` 指定其绝对目录。运行 `node --test scripts/corigami-runtime.test.mjs`。测试在本机随机端口启动临时服务，检查启动前无运行资产请求、受限 CSP 和损坏 WASM 能报告失败、正常启动恰好加载 12 项本地文件、四个直接依赖能真实运算，且全程无外部请求。探针不替代业务计算或桌面实包验收。
