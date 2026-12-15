# 20261214-03 · 使用教程找不到推荐的第一次对折

| 项目 | 记录 |
|---|---|
| 首次反馈、建档、更新 | 2026-12-14，迁移版 tauri.125 后续开发树，教学入口。原因确认，未打包 |
| 触发与预期 | 在折痕编辑点「使用教程」，查找随包说明推荐的「完成第一次对折」。应直接打开隔离教学，退出能返回原工程或文档库 |
| 实际与范围 | 代码核查，首课仅在旧版课程列表，非折序工作区点旧课提示「请先手动打开折序绘图工作区」。不涉及用户私人工程，实测次数待确认 |
| 对应输入、证据 | 随包使用说明第 4 行、内置 fold 修订 2。改动前源码哈希见本机 .runtime/workflow-reliability-20261214/before.json |
| 前因后果 | GuideDirectory 只显示旧课汇总，进入依赖折序已挂载并处理 tutorial-open-v1。首课在 diagramLearning 中，实际教学由 DiagramLearningHost 负责 |
| 历史对照 | 按问题索引检索首次对折、目录、教学。[07](ISSUE-20261213-07-first-fold-guidance.md) 是进入后固定纸面的目标问题，属下游。[32](ISSUE-20261213-32-author-directory-focus.md) 同用目录，须防关闭后迟到和作者录制遮挡。保留旧教学方案、进度、纸面判定与撤销 |
| 方案与边界 | 由目录和折序库共用已就绪的教学实例，不代画、不自动切换正在进行的学习，不重建原工程 |
| 开发树对照 | 本机 .runtime/workflow-reliability-20261214/guide/prior.cjs 使用 before/src，在 Edge 从新建空白工程打开使用教程，只有旧版汇总卡，见 prior.log 与 prior-guide.png |
| 源码 | src/app/diagramLearning.ts 按首课原 ID 过滤，src/components/tutorialAuthor 的 AuthorEditor、GuideDirectory、author.css 提供直达，关闭目录、打开编排器或卸载会作废迟到请求。DiagramLearningHost.tsx 检查就绪与互斥状态，复用原课和存档，保留原编辑器挂载 |
| 集成与测试 | App.tsx 处理切区等待，DiagramWorkspace.tsx 和 DiagramLibrary.tsx 在文档库操作区接入两种入口，删除 DiagramLearning.css 的旧悬浮入口定位。tests/app/diagramLearning.test.ts 复验搜索、工作区过滤、已下架课程、真实固定与求解条件。教学等 8 文件合计 55 项通过，类型检查通过，见 verified.tap、types-applied.log |
| 2026-12-14 开发版 Web 复验 | Edge 1600×940 在全局目录进入首课，真实点击画谷线、左右对照、选面、固定、下一步，得到两层三角形。文档库重进保留完成记录，可主动重练并退出。延迟折序模块，关闭目录后放行不会启动，练习不带入未保存的原稿说明，退出后说明保持。见 guide.cjs、guide.log、race.cjs、race.log、finished.png、draft-original.png。刷新网页后首项进度保留，续练从左右对照开始，见 restart.log。本次未做桌面实包验收 |
