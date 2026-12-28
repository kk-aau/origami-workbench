# 20261213-32 · 退出学习后目录遮挡作者录制画布

| 项目 | 记录 |
|---|---|
| 触发 | 2026-12-13，迁移版 0.13.53-tauri.124 后续开发树，独立 WebView2。完成“折痕编辑入门”后退出，点击教学编辑、新建、录制操作、开始录制，用 L 和回车选线段，尝试点纸角 |
| 实际 | 作者录制中仍显示使用教程目录。[现场](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-viDL3v/recording-L.png) 和 [输入记录](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-viDL3v/run.json) 显示 0,0 处命中目录说明，真实鼠标测试提前失败。目录没有随录制状态关闭，未变更工程 |
| 历史比对 | [作者录制](ISSUE-20261209-06-author-recording.md) 处理控制条与练习期间的分段识别，[共用命令](ISSUE-20261213-22-editor-commands.md) 处理输入来源。此次按键路由成功，拦截来自 [AuthorEditor](../../src/components/tutorialAuthor/AuthorEditor.tsx) 的独立目录 Portal。旧代码只在正式学习中隐藏目录，未与 [ComposerLauncher](../../src/components/tutorialAuthor/ComposerLauncher.tsx) 同步，原冻结源码同样如此 |
| 边界 | 正常退出学习仍可查看更新后的完成进度，启动作者窗口或已打开的作者发起拾取、录制和试播时不能留下目录遮挡。不得通过脚本隐藏目录或放开点击穿透规避验收 |

## 目录已经关闭，内置资源迟到仍会进入练习

同一入口还存在第二条顺序。选择“折痕编辑入门”，保留正常请求内容，仅延迟实际发布的草稿分块，等点击[关闭目录](../../.runtime/architecture-upgrade-20261213/bench/run-directory-GvJJzR/run.json)或[启动作者窗口](../../.runtime/architecture-upgrade-20261213/bench/run-author-delay-FERi4E/run.json)后放行。两次在 arcDesk4 中都出现一份不应出现的练习区。与先前遮挡同属目录生命周期问题，但本次是 [GuideDirectory](../../src/components/tutorialAuthor/GuideDirectory.tsx) 异步校验及读取成功后仍调用旧的 learn。仅给首次打开仓库加序号不能覆盖后续读取。另检查紧凑作者窗口失败回退和后台作者请求，均须与主动播放互斥。已有 #22 的操作授权及 #09-06 的作者录制输入核验继续保留。

## 2026-12-13 修复及回归

目录、作者、正式学习共用入口的请求序号和活动状态。关闭目录、启动作者或收到拾取和录制时立即作废旧请求，正式学习活动时拒绝再次发起。保留退出时重查进度的入口，不改变底层点击、学习和录制鉴权。

| 复核 | 结果 |
|---|---|
| [关闭目录](../../.runtime/architecture-upgrade-20261213/bench/run-directory-kXyoQD/run.json) | 延后内置教程加载，先退出再放行，无练习启动。再次主动进入、展开工具组后可实际学习 |
| [切换作者](../../.runtime/architecture-upgrade-20261213/bench/run-author-delay-mOaFBq/run.json) | 独立作者窗口启动后，迟到内容不会盖住编辑或产生正式学习 |
| [联合操作](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-kvpOgl/run.json) | 学习后以作者打开录制，真实 L、回车、纸角点击、宿主撤销和审阅通过。未沿用学习者身份 |

问题与[命令栏首帧](ISSUE-20261213-40-command-dock-visibility.md)都与界面时序有关，后者是布局先后。再次排查应区分窗口所有者、教程载入状态和实际命中元素。

2026-12-14 [首课入口](ISSUE-20261214-03-guide-access.md)继续检查目录请求是否有效，[录制上限](ISSUE-20261214-04-recording-limit.md)只保留本次会话中已完整记录的前段。

## 2026-12-24 关联复核

新[教程库首页](ISSUE-20261224-04-composer-library.md)保留原有焦点和异步关闭保护。
