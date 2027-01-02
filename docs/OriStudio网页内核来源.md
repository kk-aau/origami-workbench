# Ori Studio 网页内核来源与复建

2027-01-01 引入 [wiorigami/origami-workbench 的固定快照](https://github.com/wiorigami/origami-workbench/tree/5e7313e02f2e211e370fcf96de48cb8d4681866b)。下文路径均相对迁移项目根目录。快照提供四组 WebAssembly、桥接代码及检测界面参考。工坊在现有工程中接入独立的计算 Worker，调整任务取消、检测结果导入、异常处理和模型选择。已有桌面原生引擎的来源记录继续保留。

2027-01-02 补入[工坊 PR #2 的图像测量改动](https://github.com/wiorigami/origami-workbench/blob/2996dcd4f5153f9188b54067c240beea7edf32e4/src/workers/cpDetectWeb.worker.ts#L104-L120)。工坊在已有检测 Worker 内调用同一 WASM 的 `cp_detect_measure_source_image`，按 1024 像素矫正图中的 32 至 992 像素纸边取样。测量异常时保留原候选并提示。手动位移复算、内置模型的分块复核和可选补线由工坊实现。继续使用下述固定内核和自有权重。

## 源码和许可

| 部分 | 固定来源与适用范围 |
| --- | --- |
| 基础形设计 | [原有设计源码](../vendor/design/ori-studio/UPSTREAM.md)对应 Ori Studio 提交 `9d8604eeea18937aa1899877d1421149bc084b49`。TreeMaker 5.0.1 移植 treemaker-core 为 GPL-2.0-or-later，treemaker-fold 为 MIT OR Apache-2.0，Mu-Tsun Tsai 的 Box Pleating Studio 移植 oristudio-bp 为 MIT。`wasm/design-wasm` 适配层为 GPL-3.0-only。 |
| 自动预折 | [原有预折源码](../vendor/precrease/ori-studio/UPSTREAM.md)对应 Ori Studio 提交 `00b0028dd800deac6e9d142984cab81ce94bfb87`。oristudio-geometry、oristudio-precrease 为 MIT OR Apache-2.0。`wasm/precrease-wasm` 适配层为 GPL-3.0-only。 |
| ReferenceFinder | [Mu-Tsun Tsai 的分支](https://github.com/MuTsunTsai/reference-finder)经 Ori Studio 修改。使用预折目录内的 [C++ 源码和说明](../vendor/precrease/ori-studio/third_party/reference-finder/README.treemaker.md)。原作者为 Robert J. Lang，改动者包括 Mu-Tsun Tsai、Omri Shavit。`package.json` 标注 4.8.1、GPL-2.0，保留原始 GPL v2 文本。`wasm/rf-wasm/rf_query.cpp` 明示 GPL-2.0-only。 |
| 检测 CP | [快照中的检测工作区](https://github.com/wiorigami/origami-workbench/tree/5e7313e02f2e211e370fcf96de48cb8d4681866b/vendor/cp-detect/ori-studio)版本为 0.14.0。快照没有注明其对应的 Ori Studio 提交，不能由版本号推断。以 `vendor/cp-detect/ori-studio` 及其 Cargo.lock 为准。 |
| 运行时 | `onnxruntime-web`、`onnxruntime-common` 均为 1.26.0，Copyright (c) Microsoft Corporation。npm 包仅有许可标识和说明，已从 Microsoft 的 v1.26.0 标签补齐 [LICENSE](https://github.com/microsoft/onnxruntime/blob/v1.26.0/LICENSE) 和 [ThirdPartyNotices.txt](https://github.com/microsoft/onnxruntime/blob/v1.26.0/ThirdPartyNotices.txt)，原文在 `licenses/ori-web/onnxruntime/`。后者覆盖上游多个平台，不表示本应用包含列出的全部组件。 |

引入时逐文件核对 SHA256，已有设计目录 139 份、预折目录 137 份和检测目录 374 份文件均与该快照一致。`wasm/` 和 `src/wasm/` 的 25 份原始文件也已逐一比对。npm 从 onnxruntime-web 递归读取的 18 个锁定包（含自身和类型包）与快照的 `integrity` 一致。传递依赖单独保留各自的许可和包信息。`guid-typescript` 1.0.9 在 npm 包内声明 ISC，未附独立许可文件，保留其 package.json 与 README。

**检测内核。** 按 `wasm32-unknown-unknown` 的普通依赖及构建依赖核对，检测所用的八个本地 crate 均声明 MIT OR Apache-2.0，包括 oristudio-cp、oristudio-cp-compiler、oristudio-cp-eval、oristudio-cp-detect、oristudio-cp-detect-inspector、oristudio-cp-detect-wasm、treemaker-fold 和 treemaker-flatfold。保留 [Oriedita / Orihime 的移植声明](../vendor/cp-detect/ori-studio/crates/oristudio-cp/LICENSE)和 [Jason S. Ku 的 Flat-Folder 移植声明](../vendor/cp-detect/ori-studio/crates/treemaker-flatfold/LICENSE-MIT)。未单列原文的检测 crate 以各自 Cargo.toml 的许可标识为据。检测工作区还包含测试用的 treemaker-core，继承工作区的 GPL-2.0-or-later，未链接入检测 WASM。

**定位查询。** 网页预折在 Worker 中单独加载 `rf.js` 和 `rf.wasm`。Rust 规划器通过 JS 传入纸宽、纸高、搜索阶数、法向量两分量、直线距离、解数和误差限，取回 JSON 字符串。两个 WASM 模块各自分配内存。桌面原生定位程序继续通过标准输入输出通信，参见预折来源说明。保留 [上游 NOTICE](../vendor/precrease/ori-studio/NOTICE)、[许可说明](../vendor/precrease/ori-studio/LICENSING.md)、[原始 LICENSE](../vendor/precrease/ori-studio/third_party/reference-finder/LICENSE)、包元数据及源码。上游没有确认 ReferenceFinder 后续修改的 or-later 授权，工坊不把它改标为 GPLv3。模块的技术隔离本身不能证明各项许可兼容。

## 模型和运行资源

工坊的 `workbench-synthetic-v1` 从随机初始化开始训练。训练脚本用程序生成线稿及标注，未载入上游权重。工坊自有的训练脚本和新权重沿用项目 GPL-3.0-only 许可。训练和导出材料位于 `scripts/cp-model/`，运行目录为 `public/models/cp-detector/workbench-synthetic-v1/`。随模型保留清单、模型文件及对应说明。内置权重和原始权重不同，识别效果须分别验证。

原快照的 `pixel-vertex-synthetic-20260916` 清单仅提供身份、字节数、指纹和推理参数。[Ori Studio 的许可记录](https://github.com/zacharyfmarion/ori-studio/blob/main/LICENSING.md#what-is-covered)指出检测权重许可和训练数据来源仍需核实。不能从名称中的 synthetic 推断训练集或分发权限。网页、桌面和源码附件均排除这份权重。已获使用授权的用户可自行选择本地原文件。仅接受 1,553,712 字节、SHA256 为 `32f491d512975819e401ecd7b9f86c12296c2576fd23f7e95fee70d24173cc8b` 的文件。工坊不从外部站点获取或持久保存这份文件。

图像 Worker 使用 `onnxruntime-web/wasm` 单线程执行，配套 `ort-wasm-simd-threaded.wasm` 由 Vite 从已锁定的 npm 包引入。模型进入推理前按长度和 SHA256 核验。网页端需 HTTPS 或本机可信来源以使用 Web Crypto。部署要保留 Worker、JS、WASM、模型和清单，服务器应以 `application/wasm` 返回 WASM。

## 构建与复核

日常构建使用源码树内的已生成模块。Windows 先执行 `. ./scripts/toolchain-env.ps1`，使用 Node.js 24 和 `npm ci`。网页入口运行 `npm run build:web`，桌面前端运行 `npm run build`。这两项均无需重新训练模型或编译内核。桌面正式交付另按完整项目中的 `docs/打包与体积控制要求.md` 执行。

### 重建 Rust 模块

上游的三份 WASM 在 producers 段标明 rustc 1.96.0（ac68faa20）、wasm-bindgen 0.2.121（49457f2db）和 walrus 0.26.1。准备对应 Rust 工具链、`wasm32-unknown-unknown` 目标和精确版本的 wasm-bindgen CLI。在项目根目录的 Bash 环境中运行下列命令，工具链、缓存和临时路径沿用迁移版配置。显式指定独立目标目录，避免误用桌面端的 `CARGO_TARGET_DIR`。

```bash
set -euo pipefail
rebuild_wasm() {
  local root="$1" package="$2" name="$3" out="$4"
  local target=".runtime/ori-web-rebuild/$out"
  cargo +1.96.0 build --locked --release --target wasm32-unknown-unknown \
    --target-dir "$target" --manifest-path "$root/Cargo.toml" -p "$package"
  wasm-bindgen --target web --out-dir "src/wasm/$out" --out-name "$name" \
    "$target/wasm32-unknown-unknown/release/$name.wasm"
}
rebuild_wasm wasm/design-wasm zhezhi-design-wasm zhezhi_design_wasm design
rebuild_wasm wasm/precrease-wasm zhezhi-precrease-wasm zhezhi_precrease_wasm precrease
rebuild_wasm vendor/cp-detect/ori-studio oristudio-cp-detect-wasm oristudio_cp_detect_wasm cpdetect
```

`vendor/ori-web-dependencies/` 的 `crates.zip` 收录三处 Cargo.lock 对应目标的 99 个外部构建及普通依赖包，`packages.json` 记录文件校验值与锁文件，`NOTICES.txt` 保存上游许可。依赖变化时，准备好 Cargo 索引及包缓存，再使用 Python 3.11 或更高版本运行 `python scripts/ori-web-dependencies.py` 刷新三份文件。归档不包含 Rust 工具链或完整注册表索引。

### 重建 ReferenceFinder

在 Bash 环境初始化 Emscripten SDK，确认 `em++ --version` 并保留实际输出。运行 `bash wasm/rf-wasm/build.sh`。脚本使用 C++20，编译 `vendor/precrease/ori-studio/third_party/reference-finder/src/core` 中除 `main.cpp` 外的 24 个 C++ 源文件及 `wasm/rf-wasm/rf_query.cpp`，生成 `src/wasm/rf/rf.js` 和 `rf.wasm`。`rf.d.ts` 是配套声明，应随源文件保留。

引入时已核对 28 个项目头文件及所有构建输入。外部头文件仅涉及 C++ 标准库和 `emscripten/emscripten.h`。本机使用 MSVC、桌面版类型声明适配及测试用空导出宏独立编译链接，单位纸中线查询与原始 WASM 返回相同直线及零误差。该检查仅覆盖项目源码的编译链接和一组数值结果。快照未固定 Emscripten 版本，`rf.wasm` 也无 producers 段。尚未用 Emscripten 重编，不保证重建的四份 WASM 与下表逐字节相同。

### 引入时的 WASM 指纹

| `src/wasm/` 下的文件 | 字节数 | SHA256 |
| --- | ---: | --- |
| `design/zhezhi_design_wasm_bg.wasm` | 2,607,280 | `92ec65883de74c1d191896d0a0ad52ad16e0cd5978b74ab117bedc31a1b53073` |
| `precrease/zhezhi_precrease_wasm_bg.wasm` | 1,090,478 | `e8923adb3b3b99fd08d9668d9d79efaf4593517d74c0ad609c2a80253c366c6d` |
| `rf/rf.wasm` | 193,740 | `b23433c6ad33e55db50926ad2bd88c42622d92460b880b3831fe070ad905954e` |
| `cpdetect/oristudio_cp_detect_wasm_bg.wasm` | 4,651,263 | `23f951b8533804c493da63066d3704777552b2900463b16bd3512e04543f6e6c` |

重编后核对桥接文件、导出接口、运行结果和实际 SHA256。若确认采用新产物，同步更新 [运行资源锁](../scripts/ori-web-runtime.lock.json)及来源记录。目录指纹按[归档脚本](../scripts/ori-web-archive.mjs)计算。对相对于项目根目录的路径使用正斜杠并排序，每行写入路径、一个半角空格和文件的十六进制小写 SHA256。用 LF 连接各行，末尾不额外换行，取整段 UTF-8 文本的 SHA256。

网页对应源码与运行声明见 `origami-web-source.zip` 和 `legal/`。桌面版对应源码随同版本 Source ZIP 和 7z 独立提供。源码保留本说明、构建脚本、三个 Rust 工作区及锁文件、C++ 内核和适配器、生成模块、模型训练材料及各项许可。原始模型和个人样本均不属于交付内容。
