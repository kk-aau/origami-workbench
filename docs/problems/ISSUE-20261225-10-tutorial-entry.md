# 折序工具栏和文档库进入当前教学目录

2026-12-25 用户指出折序工具栏「基本信息」旁的「学习与引导」仍指向旧界面。打开新建绘图后点击该按钮，原来会进入折序专用弹窗。窄窗会将相同按钮收进「工程操作」。折序文档库同时有两套入口。

与[交互教程目录](ISSUE-20261225-02-guide-directory.md)及[第二课](ISSUE-20261225-08-surface-lesson.md)相关。侧栏目录已经统一，折序工具栏仍由旧宿主调用自己的目录。现由 `DiagramLearningHost` 将主工作区的打开操作交给 `AuthorEditor` 的目录事件，`DiagramWorkspace` 与 `DiagramLibrary` 复用同一回调，保留原语义控件 ID。清除目录中返回旧入口的按钮。旧自建文件和学习记录仍可从旧版兼容管理访问。

Windows 调试宿主和 Edge 都实测编辑主图后进入两课目录，关闭后几何及「草稿已暂存」状态保持不变。Edge 另测 990 像素窄窗「工程操作」和文档库，入口无重复。初次桌面测试在原文档窗口截图超时，改为定位实际新开的折序文档后通过。记录见 `.runtime/tutorial-baked/entry2-desktop.log` 及 `.runtime/bake-ui/final/entry/`。

[折序工具栏](../start/tutorial-entry.png) · [打开后的目录](../start/directory.png) · [随课数据](ISSUE-20261225-09-tutorial-results.md)

改前文件摘要和最终变更记录在 `.runtime/tutorial-baked/`。仅迁移版开发树，未覆盖正式安装。
