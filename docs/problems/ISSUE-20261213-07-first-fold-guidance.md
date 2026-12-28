# 20261213-07 · “完成第一次对折”点亮绘图与纸层后仍停在原步

| 项目 | 内容 |
| --- | --- |
| 日期与环境 | 用户 2026-12-12 现场截图 `51ad3bbd283c7e33ea25dc717fefc19a.jpg`。12 月 13 日在迁移版 Windows WebView2 158.0.4370.61 隔离工程复现并验证。 |
| 触发 | 在“折序绘图 → 学习与引导 → 完成第一次对折”画谷线，进入左右对照，选择操作后 CP1 右上三角。按提示点已打开的“绘图与纸层”。 |
| 期望和实际 | 应高亮可执行的“固定纸面”。原高亮误指向展开按钮，点过后只切换面板，无法完成固定，顶部真正的目标被遮罩。见 `.runtime/gesture-overhaul-20261213/tutorial/first-fold/before.log` 和 `initial/7-cp-open-actions.png`。 |
| 历史比较 | [固定面工具栏迁移](ISSUE-20261125-05-fixed-face-toolbar.md)上游移动了真实命令，V1 探照灯仍查旧的 `.diagram-cp-pin-actions`，找不到即提示展开。[V2 鼠标落点](ISSUE-20261212-01-player-and-guide.md)现象相似，目标系统不同。 |
| 处理 | `DiagramLearningSpotlight.tsx`、`DiagramLearningHost.tsx`、`DiagramWorkspace.tsx`、`diagramLearning.ts` 和对应样式。跟随当前可用的 `fix-cp-face`，需要时才引导展开。写明为何选操作后纸面、固定哪侧和折后的预期。提示卡、遮罩及底部快捷提示避让可点击范围，未修改版本 2 的进度或放宽完成条件。 |
| 验证 | `diagramLearning.test.ts` 覆盖操作后 CP、错误侧和真实固定。实机 2330 × 1310、720 × 720、950 × 725 均从入口点到实际折后两层三角形，含选错面、Esc 和重试。1260 × 790 拖卡按 Esc 恢复后继续完成。真实命中通过 elementFromPoint 和操作结果双重检查。见同目录 `desk19-{wide,small,recovery,escape}.log` 与对应截图子目录。 |
| 后续 | 独立平板与硬件笔未测。源码验证完成，未发布。若复发需确认实际视口宽高、操作前后标签、选面及固定按钮状态。 |

[固定纸面时的 Windows 窗口](../../.runtime/gesture-overhaul-20261213/tutorial/first-fold/desk19-wide/7-cp-fix-confirm.png) · [练习完成](../../.runtime/gesture-overhaul-20261213/tutorial/first-fold/desk19-wide/finished.png) · [操作视频](../../output/折序绘图新手入门-20261213/折序绘图·第一次对折.mp4)

2026-12-13 关联复核见[20261213-40 播放器首次布局瞬间遮挡工具命令框](ISSUE-20261213-40-command-dock-visibility.md)。

2026-12-14 [首课直达](ISSUE-20261214-03-guide-access.md)调整上游入口，沿用本课真实画线和固定判定。

## 2026-12-24 关联复核

[工程操作菜单提示](ISSUE-20261224-06-control-access.md)补充了紧凑模式下旧版对照入口的前置引导。
