# ISSUE-20261213-04 · 教学候选丢失、节点位移和引导落点

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／最后更新日期 | 2026-12-13 |
| 模块、关键词、完整错误文本 | 教学编排、鼠标拖动、目标拾取。选择仍存在时误报“此对象尚未登记，不能绑定” |
| 当前状态 | 已修复，网页三步教程和桌面双窗拾取、节点及引导已验证 |
| 修复版本与交付状态 | 当前迁移版源码，未打包 |

| 发生日期与版本 | 输入／前置状态 | 用户动作与触发结果 | 本次结论及证据 |
|---|---|---|---|
| 2026-12-13，既有 dist 与调试宿主，窗口标识 .123 | 独立临时存储，新建折序主图正方形 | 从教学编辑 V2 新建步骤、高亮，选择折序整窗并点击当前谷线，再移动到切换候选按钮 | WebView2 双窗口实测按钮从可用变为不可用。output/playwright/gesture-overhaul-20261213/author-before.json 及 author-before-transfer.png |
| 2026-12-13，.124 同期源码 | 节点编排器，关闭吸附 | 快速移动节点 −130、−65 像素，仅移动 −87、−43 | Edge 组件试验，.runtime/gesture-overhaul-20261213/graph/before.md |
| 2026-12-13，.124 同期源码 | 1280×800 内置对角谷线练习 | 错点提示增加第二行，纸角从约 (482,161) 变到 (487,153) | 原工作区几何未改，原因是反馈占用画布高度。见 .runtime/gesture-overhaul-20261213/tutorial/wrong-before.png |
| 2026-12-13，独立作者窗与 WebView2 desk2、desk3 | 已连接折痕工作区，点击新建，立即导入 F 工程并刷新视口 | 应可在 F 工程中拾取，实际“所选工作台视口已关闭” | 教学临时工程被卸载，二次刷新仅剩折痕。对照试验为新建后先刷新再导入，能够完成正式学习。见 .runtime/gesture-overhaul-20261213/tutorial/secondary/results.md |

## 触发方式和结果

整窗拾取应保留点击位置的候选，允许作者切换同一按钮的不同语义，且不触发命令。实测移动途中的控件替换了候选，原先选中的谷线仍可见，提示与已选内容互相矛盾。实际复现一次，其他窗口待验证。节点、引导案例的输入与观察见上表。

## 对应文件、前因后果及历史比对

| 问题 | 关联依据及需复核的旧行为 |
|---|---|
| SemanticWorkspace.tsx 共用 rows/index 保存悬停候选及已选候选，pointermove 会清空候选 | [线型登记及下拉操作](ISSUE-20261210-02-diagram-line-type-pick.md)已解决语义注册与选项默认动作，原因不同。仍需核对四种按钮、跟随当前值、菜单、容器、真实选单、保存重开及隔离。 |
| GraphCanvas.tsx、PaletteButton.tsx 开始移动时忽略首段距离 | [图教学](ISSUE-20261209-05-graph-visit-and-crease.md)与 [内部拖放](ISSUE-20261213-03-pointer-gestures.md)是相邻路径。需核对增删、连接、吸附、撤销与取消，不修改执行规则。 |
| TutorialOverlayItems、TutorialPlayback 及 overlayGeometry 的起点、途经点和播放反馈 | [播放器及引导](ISSUE-20261212-01-player-and-guide.md)、[分步画线](ISSUE-20261209-03-diagram-guided-stroke.md)的后续体验改善。复核指针尖与真实目标、窄窗、错误线、重播和退出。 |
| Composer 仅在连接变化时同步草稿身份，WorkbenchAuthorService 在首次手动刷新时才通知 useAuthorWorkspace 重置临时工程 | 与[整窗拾取](ISSUE-20261209-04-semantic-picking.md)的过期窗口保护有关。此处重置发生太晚。保留原来的窗口、文档、修订号校验，复验新建后直接导入、切换不同草稿和保存重开。 |

## 修复与验证

下表使用迁移版 .124 开发前端。桌面日志来自 Windows 调试宿主与 WebView2 158.0.4370.61，均在 `.runtime/gesture-overhaul-20261213/`，原始摘要在 originals.json。

| 改动与保护 | 实际复测 |
|---|---|
| [SemanticWorkspace](../../src/components/tutorialAuthor/SemanticWorkspace.tsx) 将已选候选与悬停分开。切换和确认前核对原挂载，过期控件仍拒绝提交。 | desk26-author.log 中移到选取条后按钮仍可用，可切换到第 2/3 项。通过真实下拉选项、四种线型、组和几何过滤、保存重开。正式练习高亮跟随边界，原作品保留峰线。[拾取截图](../../output/playwright/gesture-overhaul-20261213/author-desk26-transfer.png)。 |
| Composer.tsx 将草稿 ID 加入同步条件，切换时由 WorkbenchAuthorService 在新草稿身份下处理视口，保留旧事务和修订校验。 | tutorial/secondary/g26.log 中新建后直接导入 F，刷新后仍能拾取物理面、视觉区域、点、原线和组合，验证独立 CP 确认与取消、源选区及正式学习正误点击。u26.log 核对真实菜单、Tab 切换、参数与两个容器，严格选择未执行命令。 |
| GraphCanvas.tsx、PaletteButton.tsx 与 graphGesture.ts 记录按下位置，按完整位移和画布变换计算坐标。新节点以标题栏为锚，吸附网格为 16。 | desk26-nodes.log 中关闭吸附后实测位移 −130、−64.99997 像素。取消保留原位置，连接数从 3 增至 4。desk26-regions.log 另核对自定义图形、撤销和保存坐标。 |
| TutorialOverlayItems.tsx、overlayGeometry.ts 和 TutorialPlayback 的引导按目标坐标布置指针尖，反馈保留画布位置。 | desk26-guide.log 实测 94 个动画样本，起终点最小距离均低于 0.001 像素，途经点约 1.91 像素。增补、取消、替换、撤销重做、预览与保存重开通过。[同页编排](ISSUE-20261213-13-compact-author-overlay.md)的三步练习中，错点反馈前后纸角均为 (481.75,161.06)，错误线型、反向和错端点未误过关。 |

## 未完成事项及再次触发时的排查方向

未穷举多草稿连续切换、每种吸附与节点组合、实体触控和触笔。再次出现时先区分未注册、选项未触发、候选被替换、控件重挂载和业务未满足，检查承载窗口、文档修订及真实保存的锚点。

2026-12-13 关联复核。[画线证据与录制历史](ISSUE-20261213-22-editor-commands.md)进一步核对了真实命令来源与交叉分段，保留本条的拾取及目标解析规则。

## 2026-12-13 再次复验节点拖放

同版本后续开发树，arcDesk12 与批量回归、隐藏窗口验收并发时，[首次拖出步骤](../../.runtime/gesture-overhaul-20261213/arcDesk12-nodes.log)曾在等待浮动预览时超时。[现场](../../output/playwright/gesture-overhaul-20261213/arcDesk12-nodes/failure-author.png)保留一个步骤，未发生多添加。操作开始时与超时后的画布缩放不同，尚不能认定视图自动适应或焦点切换为根因。

同一输入追加只读指针与失焦采样后，[第 1 轮](../../.runtime/gesture-overhaul-20261213/arcDesk12-drag0.log)、[第 2 轮](../../.runtime/gesture-overhaul-20261213/arcDesk12-drag1.log)、[第 3 轮](../../.runtime/gesture-overhaul-20261213/arcDesk12-drag2.log)、[第 4 轮](../../.runtime/gesture-overhaul-20261213/arcDesk12-drag3.log)全部完成。[arcDesk14 原脚本](../../.runtime/gesture-overhaul-20261213/arcDesk14-nodes.log)无额外采样也完成，坐标位移约 −130、−65 像素，连接从 3 条增至 4 条。保留最初超时记录，未放宽命中条件。

2026-12-13 关联复核见[20261213-40 播放器首次布局瞬间遮挡工具命令框](ISSUE-20261213-40-command-dock-visibility.md)。

## 2026-12-24 关联复核

参见[自适应连线](ISSUE-20261224-02-adaptive-tutorial-edges.md)和[控件 ID 引导](ISSUE-20261224-06-control-access.md)。
