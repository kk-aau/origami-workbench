# 教学画线端点让位与剩余路线

用户反馈画线时高亮遮住实际点击位置，起笔后整条示范线仍然存在。2026-12-25，Edge 隔离环境从真实折序录制两点线后试播，进入起点、四分之一、四分之三和终点处仍显示相同长度的虚线、实心起点和循环鼠标。修改前截图在 `.runtime/stroke-ui-1225/baseline/`，改前哈希在 `.runtime/stroke-core-1225/before.json`。

[引导路线](ISSUE-20261212-01-player-and-guide.md)解决示范落点，[真实画线检测](ISSUE-20261209-03-diagram-guided-stroke.md)与[工作状态](ISSUE-20261224-03-recording-work-state.md)负责真实提交。此次是视觉层只看作者设置的固定路线，未读取学员当前是否已经起笔。复用既有业务状态，保持检测器、作者参数及进度不变。

## 处理与验证

折序主图和折痕编辑画布提供当前起点及吸附点。`src/components/useStrokeFeedback.ts` 读取真实指针，按帧更新。`src/tutorial/strokeHints.ts` 在屏幕上计算接近反馈，在模型空间核对起点。靠近后高亮中心留空，只有实际起笔才显示已选。对两端点直线，剩余虚线从鼠标沿线投影前方 16 像素开始，移回时恢复，靠近终点时消失。作者手设的多途经点路径保持原样。取消起笔后恢复示范。V1 的 `DiagramLearningSpotlight` 和 V2 的 `TutorialPlaybackOverlay` 复用这个规则，鼠标移动不会提交折痕或推进学习。

| 场景 | 实测结果 | 本地证据 |
| --- | --- | --- |
| Windows WebView2 画线 | 起笔、四分之一、四分之三、到达终点的虚线长约 649、480、142、0 像素，最终点击前未提交 | `.runtime/stroke-native-1225/stroke.json` |
| 折痕编辑与分步录制 | 四分之一至四分之三再退回一半，约 506、151、328 像素，终点悬停仍在本步。分开的起笔和提交步骤通过 | `.runtime/stroke-core-1225/edit2.log` 与 `split2.log` |
| 移除对照模式后再录制及试播 | 退回、取消、另起一笔及真实提交通过 | `.runtime/remove-views-1225/jump5/` |
| 内置第一次对折 | 在网页版点击线段、起点后，四分之一和四分之三处为 525.5 和 157.2 像素。到终点虚线消失，点击后才可继续。选面、固定、折出三角形、完成均通过 | `.runtime/remove-views-1225/docshots/` 与 `docs-steps.log` |

自动化用例在 `tests/app/tutorialStrokeHints.test.ts`。合并回归及两项原有线宽失败详见[本次入口调整](ISSUE-20261225-05-retire-photo-and-compare.md)。未对全部绘图工具及自定义路线逐条实机验收。


2026-12-25 [折叠和预折新课](ISSUE-20261225-06-fold-effects.md) · 两次主图谷线操作复用相同的端点反馈，第二条线按实际生成的练习步号进行绑定。
