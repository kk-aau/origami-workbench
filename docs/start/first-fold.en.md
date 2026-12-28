# Folding and precreasing

[Back to the English README](../../README.en.md) · [简体中文](first-fold.md) · [Open the web app](https://kk-aau.github.io/origami-workbench/) · [Earlier two-step sample PDF](first-fold.pdf)

Open **使用教程** (Tutorials), find **认识折叠和预折的区别** (Folding and precreasing), and click **开始教程** (Start tutorial), then **进入正式学习** (Start learning). Try two valley folds on the 200 × 200 square in the main view.

![Lesson and start button](directory.png)

## 1. Watch the sheet reopen

**Precrease.** Select **谷线** (Valley), **预折** (Precrease), and **线段** (Segment). Draw from top left to bottom right. Click **步骤动画** (Step animation), then **播放** (Play). Let it finish, close the window, and click **下一步** (Next step). The sheet opens again, leaving a crease.

![Precrease from top left to bottom right](draw.png)

If you missed the start, click **重播** (Replay). Let the animation finish on its own, then click **×** at the top right. Do this for both animations.

## 2. Keep the sheet folded

**Fold.** Select **谷线**, **折叠** (Fold), and **线段**. Draw from bottom left to top right. Again, watch the entire step animation and close it. Click **下一步**. When prompted, click inside the upper-left half in the main view and proceed to step 3. Note where the triangle sits.

![Choose the upper-left half in the main view](select-face.png)

Click inside the triangle, away from the edges and creases. Follow the prompt to advance and wait for the calculation. Note the position of the triangle and click **确认并继续** (Continue) before deleting this step.

![The first triangle stays on the upper-left side](triangle-upper.png)

## 3. Compare the two sides

**Switch sides.** Delete step 3, return to step 2, click **重选固定纸面** (Choose a different fixed face), and select the lower-right half. Click **下一步** again and compare the positions of the two triangles.

![Switch to the lower-right half in step 2](fix-face.png)

The crease stays the same. First the lower-right half folds onto the upper left. Then the upper-left half folds onto the lower right. The fixed half stays in place.

![Step 3 recalculated with the triangle at bottom right](triangle.png)

## Legacy files and two-step print example

The starter kit and PDF show the earlier two-step exercise. For the current lesson, allow room for three steps in the layout.

**[Download the legacy bilingual starter kit · 1.7 MiB](https://github.com/kk-aau/origami-workbench/releases/download/v0.13.53-tauri.127/Origami-Workbench-Quickstart-zh-CN-en.zip)**. Unzip it to read the seven-page guide offline, open `miura.cp` and inspect the sample diagram in `first-fold.pdf`.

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
