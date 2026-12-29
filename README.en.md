<h1 align="center"><img src="docs/start/workbench.png" width="32" height="32" alt=""> Origami Workbench</h1>

<p align="center">Draw a crease pattern, inspect the folded paper in 3D, and lay out a printable diagram one step at a time.</p>

<p align="center">
  <strong><a href="https://kk-aau.github.io/origami-workbench/">Try it online</a></strong> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Portable.exe">Windows portable</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Setup.exe">Installer</a> ·
  <a href="https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip">Legacy starter kit</a> ·
  <a href="README.md">简体中文</a>
</p>

![Rotating a Miura fold in the 3D simulator with the fold target set to 50%](docs/start/miura.gif)

**Try the Miura fold above.** Unzip the [legacy starter kit](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip) and open `miura.cp` in the app. Click **计算平折** (calculate flat fold), switch to **三维模拟** (3D simulation), and load the current creases with **载入当前折痕**. Set the fold target to 50% and drag to orbit. [Compare the crease pattern with the flat fold](docs/start/miura-flat.png).

## Your first fold

Open **使用教程** (Tutorials), find **认识折叠和预折的区别** (Folding and precreasing), and click **开始教程** (Start tutorial). Try two valley folds on the 200 × 200 square in the main view.

1. **Precrease.** Select **谷线** (Valley), **预折** (Precrease), and **线段** (Segment). Draw from top left to bottom right. Watch the step animation from the beginning, let it finish, close it, and click **下一步** (Next step). The sheet opens again, leaving a crease.
2. **Fold.** Select **谷线**, **折叠** (Fold), and **线段**. Draw from bottom left to top right. Again, watch the entire step animation and close it. Click **下一步**. When prompted, click inside the upper-left half in the main view and proceed to step 3. Note where the triangle sits.
3. **Switch sides.** Delete step 3, return to step 2, click **固定纸面** (Fix face), and select the lower-right half. Click **下一步** again and compare the positions of the two triangles.

[Follow the screenshots](docs/start/first-fold.en.md) · [Earlier two-step sample PDF](docs/start/first-fold.pdf) · [Drawing tools and shortcuts (Chinese)](docs/使用教程.md)

## Try the creation tools

Open **创作工具** (Creation tools) and choose one of five tools. The web edition computes locally in the browser.

| Tool | First exercise |
|---|---|
| [Cube extrusion](docs/创作工具-立方体凸出与折纸迷宫.md) | Open 小汽车 (Car) and select 折后纸面 (Folded paper) to inspect the roof and wheels in stages. Left-click to add a block, right-click to remove one, or click a side to build an overhang. |
| [Origami maze](docs/创作工具-立方体凸出与折纸迷宫.md) | Type `123` or draw walls, rotate the maze, then export a FOLD file with target angles. |
| [Four digits](docs/四位数字折纸.md) | Enter `2027` to compare layer thickness at different grid sizes. Open 同图换字 to find digits that share a crease pattern. |
| [Chinese character grid](docs/汉字网格.md) | Trace a glyph, join points into polygons, adjust strokes in sixteenths of a cell and save the result in your own library. |
| [Pixel board](docs/向心翻色板.md) | Flip individual pixels on a 16 × 16 grid and trace them to the unfolded paper. Mark the white side facing up. |

Layer counts use an ideal, zero-thickness flat fold. Save the complete design to preserve layer order. CP files store the creases and paper boundary. [FlatFold Atlas](https://github.com/kk-aau/flatfold-atlas) documents design methods, limits and examples in Chinese.

## From design to instructions

| Crease patterns and flat folds | Printable diagrams |
|:--|:--|
| [![Miura crease pattern and its flat-folded model](docs/start/miura-flat.png)](docs/start/miura-flat.png) | [![Two steps of a diagonal fold in the print preview](docs/start/layout.png)](docs/start/first-fold.pdf) |
| Draw mountain and valley creases on a crease pattern (CP), then inspect the faces and layer order. | Add arrows, captions, and close-ups. Preview the layout and export a PDF or individual step images. |
| **Learn in the workspace** | **Design an interactive walkthrough** |
| [![Precreasing the first diagonal](docs/start/draw.png)](docs/start/first-fold.en.md) | [![The authoring window connects paper corners, a highlight, a prompt, a pointer and a drawing check](docs/start/author.png)](docs/start/author.png) |
| Use the actual tools to draw and select faces. The guide checks the result before it asks you to continue. | Record actions in the desktop app, then edit the prompts, pointer guidance and completion checks as nodes. |

Flat folding checks how the layers stack when pressed flat. The 3D view helps you explore shape changes. Complex models can still have unresolved layer conflicts or intersecting faces. Check critical folds on paper.

## Choose an edition

| What you want to do | Where to start |
|:--|:--|
| Edit a CP, try flat folding, animate a sequence or view it in 3D | [Open the web app](https://kk-aau.github.io/origami-workbench/). Projects stay in this browser. Download a backup before switching devices or clearing site data. |
| Work offline, design bases or tessellations, or plan precreases | [Get the Windows edition](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.136). Requires Windows 10 or 11 x64 and Microsoft Edge WebView2 Runtime. |

**0.13.53-tauri.136** · [Portable app](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Portable.exe) · [Installer](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/Zhezhi-Workbench-Tauri-0.13.53-tauri.136-Setup.exe) · [SHA256 checksums](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.136/SHA256SUMS.txt). The executables are unsigned. Tests, type checking and packaged-app acceptance were skipped for this build.

Save a full project as `.oriw`. Save editable precrease plans separately as `.precrease.json` and keep separate copies of tutorial drafts. The web app exports image-based PDFs at 300 dpi. Use SVG for vector crease patterns.

## Feedback and development

[Report a problem](https://github.com/kk-aau/origami-workbench/issues) with the version, steps, expected result and what happened. Remove personal information before sharing a file. The Chinese-speaking QQ group is **640671848**.

For the web app, install Node.js 24, then run `npm ci` and `npm run dev -- --mode web` from the repository root. Open `http://127.0.0.1:5173/origami-workbench/`. Run `npm run build:web` to build the static site in `build/web/`.

The desktop app uses Tauri, Rust, WebView2 and a local Python engine. For the complete corresponding source, choose the **Source.zip** or **Source.7z** attachment in the [release](https://github.com/kk-aau/origami-workbench/releases/tag/v0.13.53-tauri.136). The automatic repository archives omit the bundled dependencies. [Desktop build notes (Chinese)](MIGRATION.md) · [Packaging and verification (Chinese)](docs/打包与体积控制要求.md)

Thanks to [Oriedita](https://github.com/oriedita/oriedita) for drawing tool inspiration, [Rabbit Ear](https://github.com/rabbit-ear/rabbit-ear) for folding geometry, [Ori Studio](https://github.com/zacharyfmarion/ori-studio) and [Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) for simulation, and [Pleat](https://github.com/imagirom/pleat) for tessellation algorithms.

[GPL-3.0-only](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
