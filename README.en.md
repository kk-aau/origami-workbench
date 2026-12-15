<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> Origami Workbench</h1>

<p align="center">Draw a crease pattern, inspect the folded paper in 3D, and lay out a printable diagram one step at a time.</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">Try it online</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Portable.exe">Windows portable</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Setup.exe">Installer</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip">Starter kit</a> ·
  <a href="README.md">简体中文</a>
</p>

![Rotating a Miura fold in the 3D simulator with the fold target set to 50%](docs/start/miura.gif)

**Try the Miura fold above.** Unzip the [starter kit](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip) and open `miura.cp` in the app. Click **计算平折** (calculate flat fold), switch to **三维模拟** (3D simulation), and load the current creases with **载入当前折痕**. Set the fold target to 50% and drag to orbit. [Compare the crease pattern with the flat fold](docs/start/miura-flat.png).

## Your first fold

The interface is in Chinese. The [illustrated guide](docs/start/first-fold.en.md) pairs the labels you see on screen with English instructions. Open **使用教程** (tutorials) and select **进入第一次对折** (start your first fold). This exercise uses a separate practice project.

1. **Draw a valley fold.** Select **线段** (segment). Keep **谷线** (valley) at 180°. Click the top-left corner of the square, then the bottom-right corner. Click **继续** (continue) on the lesson card.
2. **Choose which side stays still.** Click **左右对照** (side-by-side view), then **操作后 CP1** (the crease pattern after this step). Click the dot inside the upper-right triangle, then **固定纸面** (fix face) and **继续**.
3. **Fold the paper.** Click **下一步** (next step) below the main view. Once the two layers form a triangle, click **继续** to finish.

[Follow the screenshots](docs/start/first-fold.en.md) · [Open the sample PDF](docs/start/first-fold.pdf) · [Drawing tools and shortcuts (Chinese)](docs/使用教程.md)

## From design to instructions

| Crease patterns and flat folds | Printable diagrams |
|:--|:--|
| [![Miura crease pattern and its flat-folded model](docs/start/miura-flat.png)](docs/start/miura-flat.png) | [![Two steps of a diagonal fold in the print preview](docs/start/layout.png)](docs/start/first-fold.pdf) |
| Draw mountain and valley creases on a crease pattern (CP), then inspect the faces and layer order. | Add arrows, captions, and close-ups. Preview the layout and export a PDF or individual step images. |
| **Learn in the workspace** | **Design an interactive walkthrough** |
| [![A highlighted starting corner in the first practice project](docs/start/draw.png)](docs/start/first-fold.en.md) | [![The authoring window connects paper corners, a highlight, a prompt, a pointer and a drawing check](docs/start/author.png)](docs/start/author.png) |
| Use the actual tools to draw and select faces. The guide checks the result before it asks you to continue. | Record actions in the desktop app, then edit the prompts, pointer guidance and completion checks as nodes. |

Flat folding checks how the layers stack when pressed flat. The 3D view helps you explore shape changes. Complex models can still have unresolved layer conflicts or intersecting faces. Check critical folds on paper.

## Choose an edition

| What you want to do | Where to start |
|:--|:--|
| Edit a CP, try flat folding, animate a sequence or view it in 3D | [Open the web app](https://kk-aau.github.io/origami-workbench/). Projects stay in this browser. Download a backup before switching devices or clearing site data. |
| Work offline, design bases or tessellations, plan precreases or trace a photo | [Get the Windows edition](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.127). Requires Windows 10 or 11 x64 and Microsoft Edge WebView2 Runtime. |

**0.13.53-tauri.127** · Choose the [portable app (68.0 MiB)](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Portable.exe) or the [installer (68.5 MiB)](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Zhezhi-Workbench-Tauri-0.13.53-tauri.127-Setup.exe). Both executables are unsigned. [Verify the SHA256 checksums](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/SHA256SUMS.txt).

Save a full project as `.oriw`. Save editable precrease plans separately as `.precrease.json` and keep separate copies of tutorial drafts. The web app exports image-based PDFs at 300 dpi. Use SVG for vector crease patterns.

## Feedback and development

[Report a problem](https://github.com/kk-aau/origami-workbench/issues) with the version, steps, expected result and what happened. Remove personal information before sharing a file. The Chinese-speaking QQ group is **640671848**.

For the web app, install Node.js 24, then run `npm ci` and `npm run dev -- --mode web` from the repository root. Open `http://127.0.0.1:5173/origami-workbench/`. Run `npm run build:web` to build the static site in `build/web/`.

The desktop app uses Tauri, Rust, WebView2 and a local Python engine. For the complete corresponding source, choose the **Source.zip** or **Source.7z** attachment in the [release](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.127). The automatic repository archives omit the bundled dependencies. [Desktop build notes (Chinese)](MIGRATION.md) · [Packaging and verification (Chinese)](docs/打包与体积控制要求.md)

Thanks to [Oriedita](https://github.com/oriedita/oriedita) for drawing tool inspiration, [Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear) for folding geometry, [Ori Studio](https://github.com/zacharyfmarion/ori-studio) and [Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) for simulation, and [Pleat](https://github.com/imagirom/pleat) for tessellation algorithms.

[GPL-3.0-only](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
