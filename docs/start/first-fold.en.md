# Your first fold, from a square to a printable diagram

[Back to the English README](../../README.en.md) · [简体中文](first-fold.md) · [Open the web app](https://kk-aau.github.io/origami-workbench/) · [Sample PDF](first-fold.pdf)

**[Download the bilingual starter kit · 1.7 MiB](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip)**. Unzip it to read the seven-page guide offline, open `miura.cp` and inspect the sample diagram in `first-fold.pdf`.

This exercise folds a square diagonally into a two-layer triangle. The main view shows the folded paper. The crease pattern (CP) shows where the same crease lies on the unfolded sheet.

Both the web and Windows editions include this exercise. The screenshots are from the web app. The Chinese labels below match the buttons on screen.

## Open a practice project

Select **使用教程** (Tutorials) on the left. Find **完成第一次对折** (Your first fold) and click **进入第一次对折** (Start your first fold). The exercise keeps its own project and progress. If you have tried it before, it may resume where you left off.

![The first fold card at the top of the tutorial directory](directory.png)

## 1. Draw the diagonal

Click **线段** (Line segment). The exercise starts with **谷线** (Valley) selected in blue and the angle set to **180°**. Click the top-left corner of the square, then the bottom-right corner.

![The pointer marks the upper-left corner and a guide leads to the opposite corner](draw.png)

When the diagonal appears, click **继续** (Continue) on the lesson card. If you placed an arrow, undo it and select **线段**. An arrow illustrates the movement. The solver needs a crease.

## 2. Choose the stationary face

Click **左右对照** (Side by side) at the top. In the right pane, select **操作后 CP1** (CP after this step). This pattern includes your new diagonal. Click the dot inside the upper-right triangle, away from the edges.

![The highlighted point inside the upper-right face of CP1](select-face.png)

Click **固定纸面** (Fix face) to keep that triangle in place. In a narrow window, open **样式** (Style) to find it. The nearby **固定朝向** locks the viewing direction. Once the card confirms your selection, click **继续**.

![Fix face is highlighted in the upper toolbar](fix-face.png)

## 3. Generate the second step

Click **下一步** (Next step) below the main view and wait for the calculation. The lower-left triangle folds onto the upper-right triangle. On the right, the CP still shows a square because it represents the unfolded sheet.

![The folded triangle on the left and the unfolded square on the right](triangle.png)

Click **继续** to finish. Stay in the practice project if you want to export your diagram.

## 4. Print or share the result

Select each step to add a title and description below the tools. The example uses “Diagonal valley fold” and “Flatten the crease” in Chinese. Click **导出图解** (Export diagram) and open **PDF 图解** (PDF diagram).

On **封面** (Cover), hide the main image and clear **首页显示 CP** (Show CP on first page). Under **排版** (Layout), choose A4 landscape and set the first page to two columns and one row. Check the preview, then select **导出 PDF** (Export PDF).

[View the actual PDF](first-fold.pdf).

![Print layout for the two steps of the diagonal fold](layout.png)

In the web app, wait for the browser download to finish. On Windows, choose a destination in the save dialog. You can now click **返回工作区** (Return to workspace).

## Try a Miura fold

1. Locate `miura.cp` in the extracted starter kit. You can also [view the file in the repository](miura.cp).
2. In **折痕编辑** (Crease editor), open the file. A 300 × 300 mm square has 58 segments in this example, including 20 boundary segments and 38 crease segments.
3. Click **计算平折** (Calculate flat fold). Open **三维模拟** (3D simulation) and select **载入当前折痕** (Load current creases). Set the target to 50%, choose **红蓝** (Red/blue), and drag to rotate the view.

![Miura crease pattern next to the flat-folded result](miura-flat.png)

## Design your own sequence

On Windows, **基础形设计** (Base design) creates a pattern from a tree or a box-pleating layout. You can send a copy to the editor and keep your editable design as `.design.json`.

If you already have a CP, use **自动预折** (Automatic precreasing) to plan the preliminary folds and unfolds. Save the plan as `.precrease.json`, convert it to a draft sequence, then add the steps that collapse the model into its final shape.

[Back to the English README](../../README.en.md) · [Drawing tools and file formats (Chinese)](../使用教程.md)

### Check the starter kit

Compare the SHA256 of the downloaded ZIP with the value below. The archive also includes `SHA256SUMS.txt` for the individual files.

```text
34f6f1bfae3ea16ff47b195541255d6bd139825089765f5a43815ece4d32a59f
```
