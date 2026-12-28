# 折形谱 · FlatFold Atlas

从一幅双色图案出发，怎样安排纸边、改变折向、减少叠层，最终验证折出来的图案？

《折形谱》把这些设计判断整理成可逐条修订的平面折纸方法库。可以直接阅读，也可以作为 Codex 的项目技能 `$flat-origami-design` 使用。

**[浏览方法目录](references/catalog.md) · [阅读技能入口](SKILL.md) · [新增或修订方法](references/maintenance.md)**

## 从一个问题开始

| 你遇到的情况 | 建议先看 |
|---|---|
| 看得懂成品，却不知道斜折从哪里来 | [读参考图](methods/read-crease-pattern.md) · [七段转向](methods/seven-crease-junction.md) |
| 想折汉字、数字或符号，一个色块要靠多片纸拼出 | [目标色区](methods/target-mask.md) · [纸边与折返](methods/boundary-route.md) |
| 有一处过厚，想改折法并保住其他笔画 | [追踪厚区](methods/thickness.md) · [局部替换](methods/local-slant.md) · [横纵插带](methods/strip-graft.md) |
| 要判断斜线是不是 22.5° | [内部转向](methods/inner-bisector.md) · [纸角反折](methods/corner-bisector.md) |
| 一格能翻，整块棋盘能否独立翻色 | [独立翻片](methods/independent-pixels.md) · [显色与层序](methods/flat-verification.md) |

### 例子 · 怎样选 2027 的等分

同一幅 15 × 5 的数字图案，用一张正方形双色纸。有没有更薄的结果，取决于你关心平均厚度还是手上最难压平的那一小块。

| 每边等分 | 平均层数 | 最厚处 | 打线方法 |
|---|---:|---:|---|
| 20 | 5.33 | 14 层 | 五等分后连续对折两次 |
| 21 | 5.88 | 12 层 | 三等分后逐份七等分 |
| 22 | 6.45 | 12 层 | 十一等分后逐份对折 |

三组数据来自折纸工坊的静态平折复核，详见[验证入口与局限](references/workbench.md)。21 等分局部更薄，平均层数却比 20 等分高。实际纸厚、折叠步骤和实纸手感需要另验。

## 在一个项目里使用

在目标项目根目录执行以下命令。若已有同名目录，先核对它的来源。

```sh
git clone https://github.com/kk-aau/flatfold-atlas.git .agents/skills/flat-origami-design
```

仓库名是 `flatfold-atlas`，技能标识是 `flat-origami-design`。可以显式调用，也可以按描述自动选择。发现机制见 [Codex 技能文档](https://developers.openai.com/codex/skills/)。

> 用 $flat-origami-design 分析这张双面异色的数字 CP。保留正方纸，标出最厚区来自哪里，再判断能否靠局部转向减层。

本仓库提供方法、维护工具和验证案例。折纸工坊的生成器、布局数据和用户工程由各自项目管理。没有工坊源码也可以查阅方法、运行目录校验和独立测试。调用技能不会自动安装应用、改写工程或推送到 GitHub。

## 维护与复核

使用 Python 3.10 或更高版本，在本仓库根目录运行。以下检查只使用标准库。

```sh
python -B scripts/methods.py check
python -B -m unittest discover -s tests
```

新增方法先登记为候选。补齐前提、做法、反例和证据，再按[维护规范](references/maintenance.md)更新状态。用 `python -B scripts/methods.py index` 重建目录，运行检查并审阅差异。保留原有方法的标识和修订历史。公开提交请用匿名化输入或经授权的材料。
