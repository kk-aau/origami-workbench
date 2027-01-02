<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> 折纸工坊 · Origami Workbench</h1>

<p align="center">画出折痕，看看纸会怎么折，再把每一步排成一份可以打印的图解。</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">在线试用</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Portable.exe">Windows 便携版</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Setup.exe">安装版</a> ·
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

## 从骨架、线稿或已有折痕图开始

网页版和 Windows 版都能在本机完成以下操作。[跟着例子试一次](docs/基础形、预折与图像识别.md)

| 手里的材料 | 在哪里试 |
|:--|:--|
| 树形骨架 | **基础形设计 → 树形基础形**　打开「树形示例」，改一根枝的长度，点「优化布局」。检查路径约束，再点「生成折痕图」。 |
| 方格上的纸瓣 | **基础形设计 → 方格 / Box Pleating**　打开「方格示例」，移动一个纸瓣，检查相邻纸瓣和河道能否构造。保留设计工程，以便下次调整布局。 |
| 正方形折痕线稿 | **折痕编辑 → 我的折痕 → 从图像检测 CP**　对齐纸张四角后用内置模型检测。若出现「试算补线」，逐条核对橙色标记和山谷方向。只有选中补线版本再导入，才会带入这些线。选「检查并修复」可对照半透明底图改线。 |
| 已有折痕图（CP） | **自动预折 → 采用当前 CP**　也可打开 CP 文件。点「开始规划」，逐步查看纸角和纸边如何对齐。保存 `.precrease.json` 后可转成折序草稿。压折后纸会展开，最后的收拢步骤需自行设计。 |

### 用同一个三叉比较布局

在[基础形设计 → 立体骨架 · COrigami](docs/COrigami基础形设计使用指南.md)里打开「三叉」，从撤销、重做右侧选择布局，点「生成基形」。

- **自动布局（COrigami）** 在紧凑和堆叠两种方法中选择。也可直接指定 **紧凑布局** 或 **堆叠布局**。在原稿里对照折痕图和三维基形，拖动纸瓣分界试算，松开确认，Esc 取消。[高级选项](docs/COrigami高级选项.md)
- **自动布局（treemaker）** 从同一骨架另建可编辑的二维树形副本，优化布局并尝试生成折痕。网页版打开新设计标签，Windows 版打开新文档。可在副本里调整节点和路径约束，原稿的枝宽、手改和三维整形都保留。导出前沿黑边核对实际纸形。[布局与投影说明](docs/COrigami基础形设计使用指南.md#选择布局方法)

树形和方格设计也可以点「转为立体骨架副本」继续整形。保存 `.design.json` 可保留 COrigami 骨架和整形步骤。

## 试试创作工具

想找现成的基形，打开[创作工具 → 22.5° 树形图](docs/创作工具-22.5度树形图.md)。从「四等尖」开始，选一张候选图，点「核验原图」。默认检索 7,422 份本地候选中的 7,322 份，分数只表示树形相似程度。用「只补未定」保留已定山谷，或用「重配山谷」重新分配。另存 `.explori.json` 保留目标树和山谷副本。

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
| 在线画折痕、设计基础形、识别线稿或规划预折 | [打开网页版](https://kk-aau.github.io/origami-workbench/)。首次使用时按需加载程序和模型，图片和工程留在本机。换浏览器或清理站点数据前，请下载备份。 |
| 离线工作、制作镶嵌或使用依赖本机引擎的高级构造 | [下载桌面版](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.138)。支持 Windows 10 / 11 x64，需要系统预装 Microsoft Edge WebView2 运行时。安装版和便携版均内置完整离线计算引擎，无需另装 Python 或 Node.js。 |

**0.13.53-tauri.138**　[便携版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Portable.exe) · [安装版](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Setup.exe) · [SHA256 清单](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/SHA256SUMS.txt) · [Gitee 历史版 .127](https://gitee.com/kk-Origami/origami-workbench/releases/tag/v0.13.53-tauri.127)。

**升级前**　保存并关闭旧版，备份工程、个人字库和数据目录。便携版请保留程序旁的 `Zhezhi-Tauri-Data`。建议用副本打开旧工程，确认无误后再覆盖原件。

**保存作品**　网页版 PDF 使用 300 dpi 图像页面，需要矢量折痕图时选 SVG。完整作品用 `.oriw` 备份。可编辑的预折方案另存为 `.precrease.json`，教学草稿也需单独保留。[网页版存储与导出说明](docs/网页版部署与使用.md)

## 反馈与开发

遇到问题可以[提交反馈](https://github.com/kk-aau/origami-workbench/issues)，或加入 QQ 交流群 **640671848**。请附版本、操作步骤以及预期和实际结果。分享工程前请移除个人信息。

网页开发使用 Node.js 24。在仓库根目录运行 `npm ci` 和 `npm run dev -- --mode web`，打开 `http://127.0.0.1:5173/origami-workbench/`。`npm run build:web` 生成静态站点。

桌面版采用 Tauri、Rust、WebView2 和本地 Python 计算引擎。[发行页](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.138)的同版附件 [Source.zip](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Source.zip) 或 [Source.7z](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.138/Zhezhi-Workbench-Tauri-0.13.53-tauri.138-Source.7z) 包含完整对应源码与配套依赖，任选一份即可。GitHub 自动生成的源码压缩包缺少这些依赖。[桌面开发说明](MIGRATION.md) · [构建与验收](docs/打包与体积控制要求.md)

感谢 [Oriedita](https://github.com/oriedita/oriedita)、[Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear)、[Ori Studio](https://github.com/zacharyfmarion/ori-studio)、[Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) 和 [Pleat](https://github.com/imagirom/pleat) 对绘图交互、几何计算、三维模拟和镶嵌设计的贡献。

[GPL-3.0-only](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
