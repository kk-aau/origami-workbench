# ExplOri 225 建库源码及复建

工坊在开发阶段从网格拓扑计算树形、折痕及检索向量。应用端读取本机预生成的索引和图案分片，无需运行这里的 Python、C++、CBC、Z3 或上游服务器。下述路径均以迁移版根目录为起点。

## 归档内容

| 项目 | 来源和处理 |
| --- | --- |
| 固定提交 | [theplantpsychologist/SEARCH-22.5](https://github.com/theplantpsychologist/SEARCH-22.5/tree/973360013b949d43438fea848bce9a04d52b67e6)，提交 `973360013b949d43438fea848bce9a04d52b67e6`，上游 pyproject.toml 标记 search22_5 0.1.0 |
| 上游许可 | [原始 LICENSE](LICENSE) 为 GNU General Public License 第 3 版全文，保留原有文字与代码中的权利信息。该提交目录中未见单独的 NOTICE |
| 数值内核 | `src/core/math225_core.cpp`、`src/engine/` 中的六个模块及 `database/tilings/build_topologies.py`。后者由 topology2tiling 导入 |
| 特征公式参照 | `database/tilings/faiss_cache.py` 原样保留，用于核对 compute_wks_signature 和索引的 float32 转换。工坊按该公式直接计算 64 维 CWKS，无需执行该参照脚本或读取其数据库。其非建库依赖和所引用的上游数据库构建模块未收入本目录 |
| 校验记录 | [source-lock.json](source-lock.json) 的 files 包含 10 份上游原文件。取回时逐份核对 Git blob 标识与字节数，保留原始换行，未改动文件内容。再次构建前按 SHA256 复核。其他文件为工坊新增的构建资料、许可证记录和本地计算数据 |
| 工坊脚本 | [prepare.py](../../scripts/explori/prepare.py) 校验、安装隔离依赖并编译扩展。[build_catalog.py](../../scripts/explori/build_catalog.py) 取样或重放，构造 CP、折叠并提取树，排除铰链循环、川崎错误和无效树，按正方形对称去重。[pack.py](../../scripts/explori/pack.py) 生成目录、向量、图案分片和复算输入 |
| 数据来源 | `library/tilings.jsonl.gz` 由工坊 pack.py 的 `--sources` 选项生成，以逐行 JSON 保存已选拓扑、求解得到的四维有理坐标、随机种子和标识。构造时未下载上游数据库、训练数据或权重，不需要加载 pickle |

## 开发环境

| 组件 | 锁定方式 |
| --- | --- |
| 主机 | 实测 Windows x64、项目 `.venv` CPython 3.11.3、pip 22.3.1，基础 Python 安装提供 include/Python.h 与 libs/python311.lib。使用项目便携 MSVC 14.44.35207 和 Windows SDK 10.0.26100.0，入口为 `.toolchain/msvc/setup_x64.bat` |
| 已有包 | 使用项目 [requirements-lock.txt](../../requirements-lock.txt) 的版本，其中 PuLP 3.3.2、NumPy 2.3.5、SciPy 1.17.1、NetworkX 3.5 等与上游示例环境有差异。source-lock.json 的 projectPackages 记录实际复核版本。CBC 取自 PuLP 的 solverdir/cbc/win/i64，cbc.exe 及同目录 coin-license.txt 的 SHA256 均已锁定 |
| 额外建库依赖 | [requirements-win311.txt](requirements-win311.txt) 锁定 8 个 wheel 的版本与 SHA256。以 wheel 的 METADATA 和许可文件为依据，原文见 [build-licenses](build-licenses)。z3-solver 4.16.0.0 的 wheel 仅标明 MIT，另从 [Z3 z3-4.16.0 的 LICENSE.txt](https://github.com/Z3Prover/z3/blob/z3-4.16.0/LICENSE.txt) 取得原文并记录哈希 |
| 隔离范围 | 缓存放在 `.toolchain/explori-0101/wheels`，依赖和编译结果位于 `.toolchain/explori-0101/catalog/`。不向项目原有环境或全局安装写入包。源码目录不存放 wheel、扩展二进制和运行缓存 |

## 本机复建

以下命令在 PowerShell 中逐条运行。遇到非零退出码应先处理错误。仅准备开发环境时需要本地 Python 和 MSVC。缓存已齐时可跳过联网命令。

```powershell
$py = ".\.venv\Scripts\python.exe"
& $py -I -B -X utf8 scripts/explori/prepare.py --source-only
# 仅在缺少 wheel 时从 PyPI 联网获取，安装前逐个核对 SHA256
& $py -I -B -X utf8 scripts/explori/prepare.py --download
# 以下步骤离线执行。扩展已就绪时可直接从 --check 开始
& $py -I -B -X utf8 scripts/explori/prepare.py --build
& $py -I -B -X utf8 scripts/explori/prepare.py --check
```

**重建已选库**时使用新的输出目录。重放读取保留的精确布局，重新构造折痕、折叠、提取树和向量，逐项核对候选标识。下例把产物写入隔离目录并与应用中的实际文件逐一比较。

```powershell
$run = ".runtime/explori-replay"
& $py -B -X utf8 scripts/explori/build_catalog.py --replay vendor/explori/library/tilings.jsonl.gz --out "$run/generated" --workers 2
& $py -B -X utf8 scripts/explori/pack.py "$run/generated" --out "$run/assets" --sources "$run/archive"
$manifest = Get-Content -Raw -Encoding UTF8 public/explori/catalog.json | ConvertFrom-Json
foreach ($file in @("catalog.json", $manifest.index.file) + @($manifest.chunks.file)) {
    $original = (Get-FileHash -LiteralPath "public/explori/$file" -Algorithm SHA256).Hash
    $rebuilt = (Get-FileHash -LiteralPath "$run/assets/$file" -Algorithm SHA256).Hash
    if ($original -ne $rebuilt) { throw "文件内容有差异 $file" }
}
$inputHash = (Get-FileHash -LiteralPath vendor/explori/library/tilings.jsonl.gz).Hash
if ($inputHash -ne (Get-FileHash -LiteralPath "$run/archive/tilings.jsonl.gz").Hash) {
    throw "复建归档有差异，请进一步比较解压后的 JSONL"
}
```

**从拓扑新建小样本**可单独验证求解路径。下例生成 4 条记录，用独立目录保存复算输入。实际建库可按需调整网格、种子、采样数和并行度。新取样包含整数规划求解，求解器版本、机器与时序可能改变所选方案。

```powershell
$trial = ".runtime/explori-trial"
& $py -B -X utf8 scripts/explori/build_catalog.py --out "$trial/grid" --grids 2 --count 4 --workers 1
& $py -B -X utf8 scripts/explori/pack.py "$trial/grid" --out "$trial/index" --sources "$trial/sources"
& $py -B -X utf8 scripts/explori/build_catalog.py --replay "$trial/sources/tilings.jsonl.gz" --out "$trial/replay" --workers 1
& $py -B -X utf8 scripts/explori/pack.py "$trial/replay" --out "$trial/index2"
```

## 本次取样与复核

按下表顺序合并各批次。比较折痕时，将相对纸心的坐标乘以 10¹⁰ 后取整，再按正方形的八种旋转与镜像比较带类型的线段集合。这样纸张中线上的正零与负零具有相同表示。每组同形图案保留首次出现的候选、原始坐标与标识。独立复核各批次的同形关系后，已核对保留的标识和出现顺序。

| 批次 | 拓扑任务数 | 额外参数 | 合并后新增 |
| --- | ---: | --- | ---: |
| initial | 1,054 | 默认网格和对称类别 | 353 |
| low | 5,795 | `--grids 2 3` | 2,448 |
| sparse | 8,265 | `--grids 4 5 --max-edges 19` | 660 |
| sym | 11,155 | `--grids 3 --symmetries book diag --complete-small` | 2,459 |
| unconstrained | 4,462 | `--grids 3 --symmetries none --max-edges 12 --seed 2250102` | 1,502 |

从头取样时，逐批以 `build_catalog.py --out <批次目录> --count 20000 --max-jobs <拓扑任务数>` 加上表内参数运行，默认种子为 2250101。book、diag、none 分别表示中线镜像、对角镜像、不加对称约束。五批完成后，用 `build_catalog.py --out <新的合并目录> --merge <initial目录> <low目录> <sparse目录> <sym目录> <unconstrained目录>` 合并，再用上文 pack.py 命令生成分片和归档。

去重后共 7,422 条。解压后的 JSONL 的 SHA256 为 `9ad5ec137d5c8b714a56eb6432c20d85e8b06c9ec0a74d497d62169136ecf06f`。已逐项比对归档与检索目录中的标识、网格和对称类别，检查特征向量的单调性、116 个分片的字节数及哈希。全量重放后，目录、向量和图案分片共 118 个运行资源以及独立的四维布局归档均与本次项目文件逐字节相同。

## 验证边界

- 本机从 8 个拓扑任务取得 4 个候选，重放前后 catalog.json、vectors.bin、patterns-0000.bin 逐字节一致。另以相同树调用上游原版 float32 建库公式，4 组各 64 项结果逐项相等。替换临时副本中的 C++ 源文件会触发哈希校验失败。
- 本地数据为候选样本，未穷举全部拓扑或全部布局。上游求解函数包含 MILP 和 DFS 的时间参数。数值内核的 Fraction 用 int64_t 存储，部分比较使用浮点数，编译时第 779 行存在 size_t 转 int 的 C4267 警告。尚未验证其他编译器、Python 版本或跨机器逐字节一致性。
- cp_to_fold 沿共享边反射几何，未证明固定山谷、全局层序、连续折叠或厚纸实折。例子为 N=2 对角对称的中点菱形拓扑 0521，川崎检查无误，但中心四条线均标为 m，若全部指定为山折则不满足前川条件。h 表示上游添加的铰线。不能把这些类型当作已经求解的山谷指令。
- 以上记录供本地复建及来源核对。发布前仍须按项目交付流程核对实际分发文件、许可和对应源码。本文未作发布或商业使用判断。

