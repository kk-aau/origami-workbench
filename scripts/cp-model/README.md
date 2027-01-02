# 工坊本地 CP 像素检测器

本目录的训练、导出、验证脚本与 `public/models/cp-detector/workbench-synthetic-v1/` 下的模型由折纸工坊项目按根目录 `LICENSE` 的 GPL-3.0-only 提供。模型从随机参数开始训练，全部图像与监督标签由 `train.py` 在内存中生成。训练未读取用户图片、外部数据集、其他模型权重或其预测结果。训练数据不依赖 QA 测试夹具。

应用仅加载清单和一个自包含 ONNX 文件。训练依赖、缓存和中间检查点不属于应用运行资源。Web 与 PC 使用相同的输入输出协议。

| 项目 | 约定 |
|---|---|
| 输入 | `image`，RGB Float32，取值 0 到 1，形状 1×3×512×512 |
| 输出 | `vertices`，Float32，形状 1×5×512×512 |
| 各通道 | 顶点 logit、水平偏移除以 3、垂直偏移除以 3、物理折痕 logit、辅助线 logit |
| 坐标 | 整数坐标为像素中心，1024 方图纸边内缩 32 像素，切块步长 384，单侧重叠上下文 64 |
| 标注 | 物理线段端点与几何交点、连续线段支撑区域、独立的浅灰和青色参考线 |
| 限制 | 黑白线稿缺少山谷色彩依据。原解码器另有青色筛选，辅助通道对浅灰线的响应不保证生成辅助边 |

## 重建

以下命令从迁移版根目录运行，适用于 PowerShell 7、Python 3.11 和支持 CUDA 12.8 的 NVIDIA GPU。验证环境为 Windows、Python 3.11.3、RTX 5070 Ti。大容量 PyTorch wheel 使用禁用 pip 缓存的单独安装命令，避免旧版 pip 把完整缓存读入内存。训练时仅 GPU 启用 bfloat16 自动混合精度。不同设备、库版本及 GPU 内核的舍入可能使重新训练的权重哈希变化。

```powershell
$root = Join-Path $PWD '.toolchain/wio-training'
$env:TEMP = $env:TMP = $env:TMPDIR = "$root/tmp"
$env:TORCH_HOME = $env:XDG_CACHE_HOME = $env:PIP_CACHE_DIR = $env:CUDA_CACHE_PATH = "$root/cache"
$env:PYTHONNOUSERSITE = $env:PYTHONDONTWRITEBYTECODE = '1'
$env:OMP_NUM_THREADS = '4'
New-Item -ItemType Directory -Force "$root/tmp","$root/cache" | Out-Null
python -B -m venv "$root/env"
$py = "$root/env/Scripts/python.exe"
& $py -m pip install --only-binary=:all: -r scripts/cp-model/requirements.txt
& $py -m pip install --no-cache-dir --no-deps torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
& $py -m pip check
& $py -u scripts/cp-model/train.py
```

若基于旧版 Anaconda 创建虚拟环境且出现 `onnxruntime_pybind11_state` 加载错误，可用下面的会话设置预加载系统的 MSVC 运行库。本机验证使用此设置，未修改系统或基础 Python。

```powershell
$env:PYTHONPATH = "$root/compat"
New-Item -ItemType Directory -Force $env:PYTHONPATH | Out-Null
Set-Content "$env:PYTHONPATH/sitecustomize.py" "import ctypes; ctypes.WinDLL(r'$env:SystemRoot/System32/msvcp140.dll')"
```

先导出到独立候选目录，核对 ONNX 结构、PyTorch 输出误差和验证集结果。只对选定模型运行留出集评测。也可对现有模型直接运行 `evaluate.py`，此时无需安装 PyTorch。替换模型时应同时更新清单并重新执行两端的完整导入测试。

```powershell
$candidate = '.runtime/wio-integrate-0101/training/candidate'
& $py scripts/cp-model/export.py --destination $candidate
& $py scripts/cp-model/evaluate.py $candidate
& $py scripts/cp-model/evaluate.py public/models/cp-detector/workbench-synthetic-v1 --holdout
```

## 训练与评估记录

训练采用 24 通道全卷积网络，首层以 2 像素步幅采样，中间使用空洞卷积扩大感受野，最后用 PixelShuffle 恢复四个子像素。每个批次即时随机生成线稿，混合旋转、分叉、随机相交、线宽、虚实线、色差、反锯齿与纸面噪声。两阶段均用 AdamW 配合 OneCycleLR，峰值学习率依次为 0.003 和 0.00038，随机种子依次为 471223 和 471224。第二阶段加入随机间距的短线网格和独立采样的纸边分支宽度。导出目标为 ONNX opset 17，清单记录模型字节数和 SHA256。

默认从随机初始化开始，第二阶段只读取本次第一阶段写出的 16,000 步检查点。本机使用 `--resume-refinement` 复用同一次原创训练的第一阶段检查点。训练代码未加载任何评估图片、QA 图、上游模型或上游模型输出。多轮比较使用常规验证与压力测试，留出集在选定最终候选后运行。最终权重来自第五轮候选，路径中的 `v1` 表示工坊模型的第一代接口。

验证程序独立用 NumPy 做 4 倍超采样和面积缩小，每幅 512 方图含 16 个相互隔离的区域，包含空白和带辅助线的负例。常规验证与留出样本的随机种子分别从 51248 和 581340 开始。评估先选取 3×3 局部峰值，再做三倍偏移修正、1 像素去重，按得分从高到低与真值做半径 2 像素的一对一匹配。平均误差只含已匹配顶点。清单阈值 0.55 通过常规验证选择，留出样本不用来选阈值或模型。

压力测试独立计数。单交点测试要求中心区域只有一个预测点且距真值不超过 2 像素。常规组线宽 0.5 至 6 像素、夹角 22.5° 至 90°，极粗组线宽 7 至 11 像素，小角组夹角 7° 或 11.25°。纸边测试分别覆盖多条线汇入同一纸边点及相距 7 至 20 像素的两个纸边点，每个区域的全部真值均须命中，且没有多余预测。此处只测像素模型，不代表照片裁切、连边、山谷判别或精确求解的端到端成功率。

| 实测项 | 结果 |
|---|---|
| 训练批次 | 16,000 + 5,000 步，每批 48 张 64×64 裁片，共 1,008,000 张 |
| 同一检查点重复导出 | SHA256 与清单一致，PyTorch / ONNX Runtime 最大绝对差约 0.000012 |
| 常规验证 64 个区域 | 852 个真值，852 个匹配，0 个误检，平均误差 0.153 像素 |
| 留出验证 96 个区域 | 1,278 个真值，1,278 个匹配，2 个误检，精确率 99.84%，召回率 100%，平均误差 0.145 像素 |
| 交点压力测试 | 常规 21/21，极粗 9/9，小角 14/20 |
| 纸边压力测试 | 多线汇入 61/64，相邻接触点 64/64 |

留出集的两个误检都出现在含青色辅助线的区域。小角度、粗线遮挡和多线汇入纸边仍可能漏点、拆点或偏移。训练与评估均使用合成线稿，没有用真实扫描件或用户照片测量泛化误差。
