# 教学回退、重播与重试时复原实际练习状态

## 触发与复现

2026-12-25，打包 .129 后收到两张用户截图。截图没有完整的版本标识。用打包前保留的第四课 Web 构建 `.runtime/lesson4/web3` 在隔离 Edge 中复现。

1. 在[第四课](ISSUE-20261225-12-multilayer-valley.md)选 F1 和 F3，画中线、看动画、固定左侧并进入第 3 步。教学到第 16 环节。
2. 教学栏退回第 15 环节。预期回到第 2 步已选固定侧、等待进入下一步的状态。旧版仍在第 3 步，点击折序里的下一步后新增第 4 步。
3. 连退到第 11 环节，提示「文档、折序步骤、状态或视口不匹配」。重试后仍是 CP3 → CP4。退到第 9 环节，能见到工具高亮，折后图及多余步骤都还在。旧版实测见 `.runtime/lesson-back-ui/original/effects/` 中的 33、34、37 号截图。

## 因果与历史关联

[录制工作状态](ISSUE-20261224-03-recording-work-state.md)与[异步切步](ISSUE-20261225-01-diagram-tutorial-steps.md)处理了作者录制帧和业务提交。手工编排步骤通常没有录制帧，原播放器仅定位视口，教学进度和练习工程因此分离。前进时真实命令会从当前工程继续创建步骤。原有几何目标的文档与步骤校验正确地拒绝了错误上下文。第二、三课的显式重置只恢复随课起点，无法代表任一环节的进入状态。

补测[第三课](ISSUE-20261225-11-layer-order-lesson.md)时，选上方 F3 后重播第 6 环节，原本只存在于子组件的选项回到 F1。再选下方 F1，导致「应用上下关系」禁用。见 `.runtime/lesson-back-three/edge/`。这是输入状态遗漏，未改动层序求解规则。

## 处理

- `GuidedLesson.tsx` 和 `practiceHistory.ts` 在真实练习视口就绪、检测模块启动前，按本次会话和访问路径保存工程、工作状态及转移来源。保留不可变工程版本，恢复时复制并重建练习工作区，等新实例就绪再绑定目标。回退丢弃后续路径。重播和重试保持同一份进场记录。没有本次记录时沿用原有随课起点、录制帧等规则。只读练习继续对比初始工程。
- `DiagramWorkspace.tsx`、`DiagramDrawingCanvas.tsx`、`workState.ts` 和 `diagramWorkState.ts` 保留选层、工具、固定侧引导、悬停观察和点选起笔等状态。固定侧和悬停引用绑定到恢复后的真实工程。通过 `DiagramLayerStack`、`DiagramLayerSolutions`、`DiagramRelativeLayerControls` 保留应用前的上下纸面选择。未改变持久化工作状态的严格字段协议。
- `stepCommand.ts` 和 `session.ts` 在有折序结果检测的隔离练习中，阻止观察等环节误按折序下一步生成多余步骤。保留作者明确绑定的步骤操作和原有业务成功校验。普通作品没有此限制。

## 验证

| 场景 | 真实结果与本地证据 |
| --- | --- |
| 第一课 | 删除第 3 步，回退、重播后恢复到第 3 步，再删除、改固定侧并结课。见 `.runtime/lesson-back/first2.log`。 |
| 第二课 | 从第 19 环节逐个退至第 1 环节再完成。跨重置回退恢复双层折痕，重新选表层后可完成单层折叠。见 `.runtime/lesson-back-two/test/`。 |
| 第三课 | 修正选项后 14 次重播、13 次回退重做完成。第 10 环节回第 9 环节，中央从 F1、F3、F2 恢复 F3、F1、F2。见 `.runtime/lesson-back-three/web3/summary.json`。 |
| 第四课 Edge | 退至第 9 环节后重新画线、看动画、选择固定侧并完成。第 11 环节已点击首个端点时重播，再误切第 1 步，重试可恢复。见 `.runtime/lesson-back/fixed3.log`、`.runtime/lesson-back-ui/retry2/effects/`。 |
| 第四课 Windows | 独立 WebView2 159.0.4402.78 调试宿主。第 16 环节的折序下一步仍可点击并给出提示，额外点三次后仍是 3/3。退至 15 再进入也只有 3 步。退到 11 后故意点第 1 张缩略图触发阻塞，重试回到第 2/2 步、CP1 → CP2，选中 F1 和 F3，可重新画线并完成。见 `.runtime/lesson-back-native/native-home-jN5t4Y/` 的 38、40、54 号图。 |
| 自动化 | 新增 `tests/app/tutorialPracticeHistory.test.ts`，覆盖第四课工程、图流程重复访问和误切步。首次直接导入测试工程缺少可信层序，按实际教程加载随课结果后重新验证。74 个关联文件，525 项通过，无跳过。见 `.runtime/lesson-back/full.log`。 |

## 范围与回滚

回退状态只保留在本次练习会话中。重启继续学习仍按原有进度规则，不保存按住拖拽过程或运行中的计算任务。未单独实测跨工作区 CP 往返后的回退和应用重启。此次未重新打包、覆盖正式安装或发布。

原文件及 SHA256 见 `.runtime/lesson-back/baseline/`、`before.csv`、`relative-before.csv` 和 `.runtime/lesson-back-diagram/`。按 `.runtime/lesson-back/changes.csv` 核对变更后，可仅恢复此次涉及的文件并撤下新增的历史模块和测试。无需改动用户工程、教程或学习进度。
