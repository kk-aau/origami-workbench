<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> 折纸工坊 · Origami Workbench</h1>

<p align="center">画出折痕，看看纸会怎么折，再把每一步排成一份可以打印的图解。</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">在线试用</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Portable.exe">Windows 便携版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Setup.exe">安装版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip">入门资料包</a> ·
  <a href="README.en.md">English</a>
</p>

![在折纸工坊里旋转观察三浦折，目标折叠比例为 50%](docs/start/miura.gif)

**试试图中的三浦折**　解压[入门资料包](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip)，打开 `miura.cp`。点「计算平折」，再进「三维模拟」载入当前折痕。把目标折叠调到 50%，拖动模型就能换个角度看。[查看折痕图与平折结果](docs/start/miura-flat.png)

## 第一次用，从一张正方形开始

打开「使用教程」，在「完成第一次对折」卡片上点 **进入第一次对折**。练习使用独立工程，可以放心试错。

1. **画谷折线。** 选「线段」，保持「谷线」和 180°，依次点纸张左上角和右下角，点教学卡上的「继续」。
2. **指定哪一边不动。** 点「左右对照」→「操作后 CP1」，选右上三角形内的圆点，点「固定纸面」，再点「继续」。
3. **看折叠结果。** 点主图下方的「下一步」。两层纸叠成三角形后，点「继续」完成练习。

[第一次对折图文教程](docs/start/first-fold.md) · [查看这次对折导出的 PDF](docs/start/first-fold.pdf) · [绘图工具与快捷键](docs/使用教程.md)

## 从设计到讲解

| 折痕图与平折 | 折序图解 |
|:--|:--|
| [![三浦折的山谷线与平折后的纸面并排显示](docs/start/miura-flat.png)](docs/start/miura-flat.png) | [![导出前预览对角折的两步图解](docs/start/layout.png)](docs/start/first-fold.pdf) |
| 在折痕图（CP）上画山折、谷折，计算平折后检查纸面与层序。 | 逐步添加箭头、文字和局部放大，预览排版后导出 PDF 或步骤图片。 |
| **跟着提示练习** | **制作交互教程** |
| [![第一次对折练习标出左上角起笔点](docs/start/draw.png)](docs/start/first-fold.md) | [![教学编排器连接纸角、高亮、文字、鼠标引导与画线检测](docs/start/author.png)](docs/start/author.png) |
| 在真实画布上画线、选面，软件根据操作结果给出下一条提示。 | 在独立编排器里录制操作，用节点调整提示、鼠标引导和完成条件。 |

平折计算和三维模拟回答不同的问题。前者用来检查压平后的纸层关系，后者用来观察形态变化。复杂模型仍可能出现层序冲突或穿插，建议用实纸复核。

## 选用网页版还是桌面版

| 使用场景 | 建议 |
|:--|:--|
| 试画折痕、计算平折、查看三维模型或播放折序动画 | [打开网页版](https://kk-aau.github.io/origami-workbench/)。工程保存在当前浏览器，换设备或清理站点数据前，请下载备份。 |
| 离线使用、设计基础形与镶嵌、自动规划预折或照片转折图 | [下载桌面版](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.127)。支持 Windows 10 / 11 x64，需要系统已安装 Microsoft Edge WebView2 运行时。 |

**0.13.53-tauri.127**　[便携版 · 68.0 MiB](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Portable.exe) 和 [安装版 · 68.5 MiB](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Setup.exe) 任选一个。程序未签名，可对照 [SHA256 校验清单](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/SHA256SUMS.txt) 核验。 [Gitee 备用下载](https://gitee.com/kk-Origami/origami-workbench/releases/tag/v0.13.53-tauri.127)

**保存作品**　网页版 PDF 使用 300 dpi 图像页面，需要矢量折痕图时选 SVG。完整作品用 `.oriw` 备份。可编辑的预折方案另存为 `.precrease.json`，教学草稿也需单独保留。[网页版存储与导出说明](docs/网页版部署与使用.md)

## 反馈与开发

遇到问题可以[提交反馈](https://github.com/kk-aau/origami-workbench/issues)，或加入 QQ 交流群 **640671848**。请附版本、操作步骤以及预期和实际结果。分享工程前请移除个人信息。

网页开发使用 Node.js 24。在仓库根目录运行 `npm ci` 和 `npm run dev -- --mode web`，打开 `http://127.0.0.1:5173/origami-workbench/`。`npm run build:web` 生成静态站点。

桌面版采用 Tauri、Rust、WebView2 和本地 Python 计算引擎。[发行页](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.127)的 **Source.zip** 和 **Source.7z** 包含完整对应源码与配套依赖，任选一份即可。 [桌面开发说明](MIGRATION.md) · [构建与验收](docs/打包与体积控制要求.md)

感谢 [Oriedita](https://github.com/oriedita/oriedita)、[Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear)、[Ori Studio](https://github.com/zacharyfmarion/ori-studio)、[Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) 和 [Pleat](https://github.com/imagirom/pleat) 对绘图交互、几何计算、三维模拟和镶嵌设计的贡献。

[GPL-3.0-only](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
