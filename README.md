<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> 折纸工坊 · Origami Workbench</h1>

<p align="center">画出折痕，看看纸会怎么折，再把每一步排成一份可以打印的图解。</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">在线试用</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Portable.exe">Windows 便携版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Setup.exe">安装版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip">旧版入门资料包</a> ·
  <a href="README.en.md">English</a>
</p>

![在折纸工坊里旋转观察三浦折，目标折叠比例为 50%](docs/start/miura.gif)

**试试图中的三浦折**　解压[旧版入门资料包](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip)，打开 `miura.cp`。点「计算平折」，再进「三维模拟」载入当前折痕。把目标折叠调到 50%，拖动模型就能换个角度看。[查看折痕图与平折结果](docs/start/miura-flat.png)

## 第一次用，从一张正方形开始

打开「使用教程」，找到 **认识折叠和预折的区别**，点 **开始教程**。在主图的 200 × 200 方纸上做两次谷折，看看哪一次会让纸保持折起。

1. **预折。** 选「谷线」「预折」「线段」，从左上角画到右下角。从头看完本步动画，等播放自然结束后关闭，再点「下一步」。纸重新展开，留下折痕。
2. **折叠。** 选「谷线」「折叠」「线段」，从左下角画到右上角。同样从头看完本步动画并关闭，点「下一步」。按提示点主图左上半边，进入第 3 步，观察两层纸叠成的三角形。
3. **换一边固定。** 删除第 3 步，回到第 2 步点「固定纸面」，改选主图右下半边。再点「下一步」，比较两次三角形的位置。

[预折与折叠图文教程](docs/start/first-fold.md) · [旧版对折示例 PDF](docs/start/first-fold.pdf) · [绘图工具与快捷键](docs/使用教程.md)

## 从树形找折痕图，或自己设计基形

**0.13.53-tauri.137** 新增两种从骨架出发的设计方法。网页版按需加载本站资源，检索和计算都在本机完成。

| 想做什么 | 在哪里试 |
|:--|:--|
| 按分叉和枝长比例找相近的基形 | [创作工具 → 22.5° 树形图](docs/创作工具-22.5度树形图.md)　从「四等尖」开始，选一张候选图，点「核验原图」。用「只补未定」保留已定山谷。若无解，可试「重配山谷」，允许调整已有山谷方向。整纸层序核验通过后，可在山谷副本中查看正反面和最厚层数。 |
| 根据骨架生成折痕和三维纸面 | [基础形设计 → 立体骨架 · COrigami](docs/COrigami基础形设计使用指南.md)　画一个三叉，点「生成基形」。拖动骨长滑块或纸瓣分界，等「试算预览」出现再比较。松开确认，Esc 取消。在「配纸」对照请求枝宽、基形横跨和布局占纸。[高级选项](docs/COrigami高级选项.md)列出 63 项，含固定项。 |

树形图库有 7,422 份本地候选，默认检索其中 7,322 份。匹配分数只表示树形相似程度。请另存 `.explori.json` 保留目标树和山谷副本，或用 `.design.json` 保留 COrigami 骨架和整形步骤。

## 试试创作工具

除「22.5° 树形图」外，还可以从「创作工具」进入以下五种工具。

| 工具 | 可以先试什么 |
|---|---|
| [立方体凸出](docs/创作工具-立方体凸出与折纸迷宫.md) | 打开「小汽车」，切到「折后纸面」分批看车顶和车轮怎样成形。左键加块、右键删除，点侧面接出悬挑 |
| [折纸迷宫](docs/创作工具-立方体凸出与折纸迷宫.md) | 输入 `123` 或自己画墙，旋转查看立体迷宫，导出带折角的 FOLD |
| [横向四字生成](docs/四位数字折纸.md) | 输满四位自动出图。试试 `1234`，切换 24 和 25 等分，比较最厚层数 |
| [汉字网格](docs/汉字网格.md) | 选中单字，点「送到立体凸出」，在「立方体凸出」调节浮雕高度。部分字形仍待复核，建议逐字检查 |
| [向心翻色板](docs/向心翻色板.md) | 在 16 × 16 棋盘上逐格翻色，追踪每个像素的原纸位置、折痕和纸层。白面朝上打线 |

层数来自零厚度纸的静态平折计算。保存完整设计可保留指定层序，单独导出的 CP 只记录折线和纸边。设计方法、反例与复核条件见独立维护的[折形谱 · FlatFold Atlas](https://github.com/kk-aau/flatfold-atlas)。

## 从设计到讲解

| 折痕图与平折 | 折序图解 |
|:--|:--|
| [![三浦折的山谷线与平折后的纸面并排显示](docs/start/miura-flat.png)](docs/start/miura-flat.png) | [![导出前预览对角折的两步图解](docs/start/layout.png)](docs/start/first-fold.pdf) |
| 在折痕图（CP）上画山折、谷折，计算平折后检查纸面与层序。 | 逐步添加箭头、文字和局部放大，预览排版后导出 PDF 或步骤图片。 |
| **跟着提示练习** | **制作交互教程** |
| [![沿第一条对角线预折](docs/start/draw.png)](docs/start/first-fold.md) | [![教学编排器连接纸角、高亮、文字、鼠标引导与画线检测](docs/start/author.png)](docs/start/author.png) |
| 在真实画布上画线、选面，软件根据操作结果给出下一条提示。 | 在独立编排器里录制操作，用节点调整提示、鼠标引导和完成条件。 |

平折计算和三维模拟回答不同的问题。前者用来检查压平后的纸层关系，后者用来观察形态变化。复杂模型仍可能出现层序冲突或穿插，建议用实纸复核。

## 选用网页版还是桌面版

| 使用场景 | 建议 |
|:--|:--|
| 试画折痕、计算平折、查看三维模型或播放折序动画 | [打开网页版](https://kk-aau.github.io/origami-workbench/)。工程保存在当前浏览器，换设备或清理站点数据前，请下载备份。 |
| 离线计算、用 TreeMaker 或方格法设计基础形、制作镶嵌、自动规划预折 | [下载桌面版](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.137)。支持 Windows 10 / 11 x64，需要系统预装 Microsoft Edge WebView2 运行时。安装版和便携版均内置完整离线计算引擎，无需另装 Python 或 Node.js。 |

**0.13.53-tauri.137**　[便携版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Portable.exe) · [安装版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Setup.exe) · [SHA256 清单](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/SHA256SUMS.txt) · [Gitee 历史版 .127](https://gitee.com/kk-Origami/origami-workbench/releases/tag/v0.13.53-tauri.127)。

**升级前**　保存并关闭旧版，备份工程、个人字库和数据目录。便携版请保留程序旁的 `Zhezhi-Tauri-Data`。建议用副本打开旧工程，确认无误后再覆盖原件。

**保存作品**　网页版 PDF 使用 300 dpi 图像页面，需要矢量折痕图时选 SVG。完整作品用 `.oriw` 备份。可编辑的预折方案另存为 `.precrease.json`，教学草稿也需单独保留。[网页版存储与导出说明](docs/网页版部署与使用.md)

## 反馈与开发

遇到问题可以[提交反馈](https://github.com/kk-aau/origami-workbench/issues)，或加入 QQ 交流群 **640671848**。请附版本、操作步骤以及预期和实际结果。分享工程前请移除个人信息。

网页开发使用 Node.js 24。在仓库根目录运行 `npm ci` 和 `npm run dev -- --mode web`，打开 `http://127.0.0.1:5173/origami-workbench/`。`npm run build:web` 生成静态站点。

桌面版采用 Tauri、Rust、WebView2 和本地 Python 计算引擎。[发行页](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.137)的同版附件 [Source.zip](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Source.zip) 或 [Source.7z](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.137/Zhezhi-Workbench-Tauri-0.13.53-tauri.137-Source.7z) 包含完整对应源码与配套依赖，任选一份即可。GitHub 自动生成的源码压缩包缺少这些依赖。[桌面开发说明](MIGRATION.md) · [构建与验收](docs/打包与体积控制要求.md)

感谢 [Oriedita](https://github.com/oriedita/oriedita)、[Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear)、[Ori Studio](https://github.com/zacharyfmarion/ori-studio)、[Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) 和 [Pleat](https://github.com/imagirom/pleat) 对绘图交互、几何计算、三维模拟和镶嵌设计的贡献。

[GPL-3.0-only](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
