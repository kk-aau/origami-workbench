# 20261213-13 · 同页编排切换工作区后主流程被挡住

| 项目 | 记录 |
| --- | --- |
| 触发与复现 | 2026-12-13，迁移版开发前端。Edge 从空白折痕编辑进入教学编辑，给教程命名，通过“在折序绘图中编排”选择有效折序文件。测试使用 `main-square.diagram.json`。 |
| 预期与实际 | 能继续编辑主流程，拾取与预览时才显示工作区。实测画面完全被工程盖住，“主流程”中心命中“线段类型”。日志 `.runtime/gesture-overhaul-20261213/tutorial/compose-portal7.log`。 |
| 前因与影响 | `ComposerLauncher.tsx` 的同页编排器和 `useAuthorWorkspace.tsx` 的实际练习面都挂在 body，前者层级 500，后者 1050。工作区控制条另有固定定位。Windows 独立编排器与工作台不在同一页面。 |
| 历史比较 | [旧面板停靠](ISSUE-20261209-02-tutorial-author-panel.md)涉及面板位置，[整窗拾取](ISSUE-20261209-04-semantic-picking.md)涉及输入隔离和背景工作区可见性。本次发生在拾取前，根因独立，需复核拾取、预览时工作区可见与结束后返回。 |
| 处理和验证 | .124 开发版已修复。Edge 真实创建、保存、重新载入和隔离练习通过，未打包。 |


## 继续复现

主流程恢复命中后，通过“绘图 · 线段”视口添加“点击目标”并进入拾取。控制台有“取消作者拾取”，点选工具后无确认按钮。旧控件适配器 `TutorialEditTarget.tsx` 通过 `!practice` 隐藏全部作者 UI，连已获授权的外部拾取事务也被隐藏。与[整窗拾取](ISSUE-20261209-04-semantic-picking.md)的事件透传症状不同，实际业务点击已拦截。本次需复核旧线段视口、主图几何、正式学习、普通诊断入口和取消路径。

## 同页与独立窗口的顶部空间

在 Edge 1280 × 800 通过三步教程保存界面时，“关闭编排器”单独占了一行。截图 `.runtime/gesture-overhaul-20261213/tutorial/author-web9-assets/source.png`。通用 details 的垂直留白和组边距一起占用较多空间。与[编排器弹窗文字](ISSUE-20261213-08-author-dialog-contrast.md)涉及相同样式表，本项只调整顶栏内距，保留原字体和文字，不隐藏操作。

## 2026-12-13 修复及验证

[ComposerLauncher](../../src/components/tutorialAuthor/ComposerLauncher.tsx) 将同页编排器和控制条一起挂载。author.css 让编辑页位于 1150 层，拾取或预览期间隐藏编排器，工作区和控制条可交互。TutorialEditTarget.tsx 只在有效外部作者事务中将确认栏挂到所属文档，提交前再次解析控件。普通练习仍隔离诊断入口。

| 实测 | 结果 |
|---|---|
| Edge，`.runtime/gesture-overhaul-20261213/tutorial/compose-verify10.log`、compose-verify12.log | 编辑页中心命中“主流程”。取消已选线段控件后工具未变，预览后返回编排器。1280 × 800 顶栏高 50 像素，操作均可见。通过界面创建选线段、左上角起笔、右下角完成谷线三步并重载。界面证据在 author-web10-assets 与 author-web12-assets。 |
| [教学交互](ISSUE-20261213-04-tutorial-interaction.md)回归 | 工具到纸角、纸角到终点引导通过，950 宽度下指针尖仍对准终点。线型冲突、反向及错端点均保留当前步，按顺序画对后完成隔离练习。 |
| 独立窗口边界 | Windows 调试宿主 graph/desk26-dialog.log 复核 1260、420、320 宽度弹窗。该结果只覆盖独立窗布局，未在宿主强制模拟独立窗口创建失败后的紧凑回退。 |

原始摘要在同任务目录 originals.json。复发时先查编辑页命中、host.busy 与作者授权，再查视口和目标登记。

2026-12-13 关联复核。[共用编辑命令与练习隔离](ISSUE-20261213-22-editor-commands.md)让练习的命令栏回焦到本实例，并防止失活练习响应宿主撤销。
