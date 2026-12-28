# 步骤 CP 应用返回串色与工作区显示偏好混用

2026-12-02 的[对边三维预览外观](ISSUE-20261202-05-seam-preview-paper.md)涉及同一工程的双面纸张外观，问题发生在临时切缝预览的绘制入口。

tauri.108 打包前的桌面复验还发现，分区后的灯光设置能实时预览，关闭窗口后却恢复默认。原键名把工作区放在版本号后面，桌面偏好服务只接收以 `.v1` 结尾的键。现把工作区放在版本号之前，例如 `zhezhi.simulation-preferences-diagram.v1`。旧版共用键继续用作各工作区的初值。分区键覆盖见 `tests/app/workspaceCanvasStyle.test.ts`，安装版和便携版的重开验收记录在该版本的发布证据目录。

| 项目 | 记录 |
|---|---|
| 触发 | 在折序工作区把步骤 CP 打开至折痕编辑，修改纸张正反面颜色或纹理，再点“应用并返回”。折序原有纸张外观会随之改变，折痕编辑的 CP 底纸也会铺上正面图案。 |
| 原因 | 折序把基本信息中的纸张外观附在外发 CP 上，返回时比较两个版本的纸张图案，并把编辑区的变化写入折序基本信息。CP 画布和矢量图也直接读取了折叠模型的正面材质。独立模拟和编辑器曾使用同一个纸张字段。 |
| CP 交接 | `src/app/diagramEditorCP.ts`、`diagramCPEditing.ts`、`src/components/DiagramWorkspace.tsx` 与 `src/App.tsx` 只向接收方传递 CP 的几何和绘图内容。返回和“采用编辑区 CP”沿用目标的现有纸色、纹理及上传图片。只有外观不同的正常 CP 返回保持源 CP 修订号，已有来源检查与关闭保护见[步骤 CP 应用返回](ISSUE-20261201-01-cp-apply-return.md)。 |
| CP 画布与平折 | CP 画布和 CP 图像导出保留素纸。编辑器通过工程的 `metadata.paperPatterns` 保存双面图案，平折图按材料正反与局部可见面绘制。纹理按展开纸张坐标随面旋转、翻面和遮挡。关键文件为 `CreaseCanvas.tsx`、`creasePatternSVG.ts`、`modelPaperPrint.ts`、`FlatView.tsx` 和 `foldedModelSVG.ts`。同一作品内，来源仍匹配当前 CP 或其完整选区的模型使用编辑器当前纸张，其余模型使用计算时源快照的纸张。单图、正反组合图和批量层序输出采用同一选择。独立模型陈列板的卡片与整板导出按每个模型自己的快照绘制。 |
| 独立模拟与旧作品 | 独立模拟使用 `metadata.simulationPaperPatterns`，折序纸张使用工程基本信息。旧完整作品含已保存的模拟、只有旧共享纸张字段时，恢复入口把旧外观复制一次给模拟。新保存的完整作品会标明模拟尚无自定义纸张，恢复后各自编辑。见 `src/app/artworkProject.ts`。 |
| 显示偏好 | 工作区主题、网格外观、折痕显示、图层可见性使用各工作区的偏好键。已有全局配置提供初始值。独立三维模拟与折序动画的场景背景、灯光和模拟显示设置分别保存。见 `src/app/workspaceStyle.ts`、`tests/app/workspaceCanvasStyle.test.ts`、`tests/app/simulationPreferences.test.ts` 及 `tests/app/theme.test.ts`。 |
| 实际桌面复现 | 隔离目录中的 Tauri WebView2 对折痕编辑设置红色正面、蓝色背面，并把背面改成和纸。已算好的平折结果即时呈现两面，CP 保持素纸。Ctrl+S 后检查默认目录的工程 JSON，包括两面色值与背面纹理。在另一次实际 CP 窗口中修改颜色和纹理，再应用返回，折序仍显示原正面青色和纸与背面原设置。记录在 `.runtime/paper-workspaces/desktop-ur6Vyf/result.json`。 |
| 回归与对照 | `tests/app/paperPatterns.test.ts` 覆盖独立保存、带样式的返回操作、旧状态样式、真实折痕修改和 CP／平折图像导出。混合模型用例还覆盖完整 CP、选区、历史来源、清除纸张外观，以及保存重开并重新分析层序后的单图、组合图和整板导出。工作区相关的 225 项验证通过，见 `.runtime/unfold-style/regressions.log`；三维与折序切换的场景检查见 `.runtime/flat-hinge-presentation/scene-ui.json` 和 `paper-ui.json`。额外运行的关闭自适应线型的 CP 导出旧断言在此次修改前后的 tauri.107 对照中有相同的虚线长度差异，见 `.runtime/paper-workspaces/frozen-test.log`。 |

2026-12-13 关联复核见[20261213-34 连续收到外窗主题变化时，工作区与标题栏仍可能停在旧主题](ISSUE-20261213-34-workspace-theme-sync.md)、[20261213-35 撤销后重画同修订号，旧折痕编辑窗口覆盖折序新分支](ISSUE-20261213-35-cp-return-branch.md)。

2026-12-28 关联复核见[数字设计缺少正反面色块](ISSUE-20261228-14-generation-paper.md)。纯色纸张需要同时保留已绘制图像与可编辑样式，工作区间的外观隔离规则保持不变。
