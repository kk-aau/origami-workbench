# 20261213-39 · 参数修改弹窗打开时，宿主仍能撤销来源

| 项目 | 记录 |
|---|---|
| 触发与复现 | 2026-12-13，迁移版 0.13.53-tauri.124 开发树。桌面采用原单位盒 CP，修改单纸基础模型参数，保持弹窗打开。在标题栏 WebView 按 Ctrl+Z。隔离工程 [arcDesk7 记录](../../.runtime/architecture-upgrade-20261213/bench/run-activate-AkECtK/run.json) 与 [截图](../../.runtime/architecture-upgrade-20261213/bench/run-activate-AkECtK/command-after-dialog.png) |
| 实际和预期 | 画布 19 条变成 13 条，原参数窗口还在。弹窗未关闭时应保留开始编辑的来源和历史，退出后原操作仍可撤销、重做 |
| 原因及历史 | [统一命令](ISSUE-20261213-22-editor-commands.md) 把历史推进收敛到了同一入口，旧 [App.tsx](../../.runtime/architecture-upgrade-20261213/before/src/App.tsx) 与现版的工作区快捷键都检查了模态状态，宿主下发路径只查全局确认和练习。参数提交只核对点击采用以后的文档，漏掉开窗到点击之间的变化。[桌面参数转交](ISSUE-20261213-36-parameter-cp-transfer.md) 让旧问题在实际重开时可见。与[同号分支](ISSUE-20261213-35-cp-return-branch.md) 的来源保护目标相同，后者是不同编辑副本之间，本例是同一份工程 |
| 边界 | 不得禁用练习和录制的可信撤销通道。快捷键仍需支持输入框自身的本机编辑。不得借此清空历史或将旧对话框内容应用于更换后的来源 |

## 2026-12-13 修复和复查

标题栏路由先区分正式练习的命令，再检查工作区的活动参数工具和模态窗口。[参数入口](../../src/components/useParameterTools.tsx)保留打开时的项目编号和文档引用，修改期间继续用对应配方。文档改变后禁止将旧草稿套到另一份作品。取消、来源更换及晚到确认另见[采用会话](ISSUE-20261213-41-source-adoption-session.md)。

同一[桌面回归](../../.runtime/architecture-upgrade-20261213/bench/run-activate-zmTXuW/run.json)中，标题栏 Ctrl+Z 前后都是 19 条，关闭参数窗口后仍可撤销、重做并逐项匹配 19 条。独立练习与录制的真实输入、宿主撤销和脚本拒绝见[共用命令实测](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-kvpOgl/run.json)。未穷举输入法组合按键或每个工具。

2026-12-13 关联复核见[20261213-23 主窗口与后台任务资源](ISSUE-20261213-23-workspace-resources.md)。


## 2026-12-26 · 镶嵌设计后续

新工作区将切分、变换、试算和后台计算分开，确认前不会修改来源。 见 [20261226-03](ISSUE-20261226-03-pattern-studio.md)、[20261226-06](ISSUE-20261226-06-pattern-solver.md)。


2026-12-26 关联复核 · [嵌套弹窗 Esc](ISSUE-20261226-12-nested-dialog-close.md)。同一 WebView 中的两层对话框事件误传，成因与跨窗口撤销不同。

2026-12-28 关联复核见[创作工具文档库覆盖时的导出](ISSUE-20261228-10-generation-navigation.md)。两者都涉及宿主命令到达隐藏页面，本次触发条件是标签复用与工作区文档库。[工作区选项](ISSUE-20261228-12-generation-options.md)还需保证弹窗自身的合法打开操作可执行。
