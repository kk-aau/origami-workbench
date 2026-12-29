<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> 折纸工坊 · Origami Workbench</h1>

<p align="center">画出折痕，看看纸会怎么折，再把每一步排成一份可以打印的图解。</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">在线试用</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Portable.exe">Windows 便携版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Setup.exe">安装版</a> ·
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

## 试试创作工具

从「创作工具」选择下面的五种设计工具。网页计算在当前浏览器中完成。

| 工具 | 可以先试什么 |
|---|---|
| [立方体凸出](docs/创作工具-立方体凸出与折纸迷宫.md) | 打开「小汽车」，切到「折后纸面」分批看车顶和车轮怎样成形。左键加块、右键删除，点侧面接出悬挑 |
| [折纸迷宫](docs/创作工具-立方体凸出与折纸迷宫.md) | 输入 `123` 或自己画墙，旋转查看立体迷宫，导出带折角的 FOLD |
| [横向四字生成](docs/四位数字折纸.md) | 输入 `2027`，比较不同等分下的纸层厚度。展开「同图换字」看看哪组数字可以共用一张折痕图 |
| [汉字网格](docs/汉字网格.md) | 叠加临摹底稿，连点成面，按原格的 1/16 调整字形，保存到个人字库 |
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
| 离线使用、设计基础形与镶嵌、自动规划预折 | [下载桌面版](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.136)。支持 Windows 10 / 11 x64，需要系统已安装 Microsoft Edge WebView2 运行时。 |

**0.13.53-tauri.136**　[便携版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Portable.exe) · [安装版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Setup.exe) · [SHA256 清单](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/SHA256SUMS.txt) · [Gitee 历史版 .127](https://gitee.com/kk-Origami/origami-workbench/releases/tag/v0.13.53-tauri.127)。本版未签名，打包时跳过测试、类型分析及实包验收。

**保存作品**　网页版 PDF 使用 300 dpi 图像页面，需要矢量折痕图时选 SVG。完整作品用 `.oriw` 备份。可编辑的预折方案另存为 `.precrease.json`，教学草稿也需单独保留。[网页版存储与导出说明](docs/网页版部署与使用.md)

## 反馈与开发

遇到问题可以[提交反馈](https://github.com/kk-aau/origami-workbench/issues)，或加入 QQ 交流群 **640671848**。请附版本、操作步骤以及预期和实际结果。分享工程前请移除个人信息。

网页开发使用 Node.js 24。在仓库根目录运行 `npm ci` 和 `npm run dev -- --mode web`，打开 `http://127.0.0.1:5173/origami-workbench/`。`npm run build:web` 生成静态站点。

桌面版采用 Tauri、Rust、WebView2 和本地 Python 计算引擎。[发行页](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.136)的 **Source.zip** 和 **Source.7z** 包含完整对应源码与配套依赖，任选一份即可。 [桌面开发说明](MIGRATION.md) · [构建与验收](docs/打包与体积控制要求.md)

感谢 [Oriedita](https://github.com/oriedita/oriedita)、[Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear)、[Ori Studio](https://github.com/zacharyfmarion/ori-studio)、[Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) 和 [Pleat](https://github.com/imagirom/pleat) 对绘图交互、几何计算、三维模拟和镶嵌设计的贡献。

[GPL-3.0-only](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
