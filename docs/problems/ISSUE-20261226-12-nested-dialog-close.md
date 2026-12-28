# 20261226-12 · 在方案库按一次 Esc 退出了两层窗口

| 项目 | 记录 |
|---|---|
| 发生记录 | 2026-12-26，迁移版 tauri.129 开发树。为[母网创作](ISSUE-20261226-11-pattern-fields.md)新增方案大图后，在 native8、WebView2 159.0.4402.78 实机验收中发现。没有对外发布 |
| 复现 | 从空白建十二臂风筝编织，按参考值和 65% 分别保存。用“对照同一母网”显示两行六图，点 CP 放大，切至折后正面后按 Esc |
| 实际与预期 | 大图消失后，父对话框也被销毁。自动检查期望原有 6 个 SVG，实际为 0。正确结果应只有大图关闭，焦点回到入口，保留当前选择、对照、搜索和滚动位置 |
| 原因 | `src/components/pattern/PatternSolutions.tsx` 的 SolutionPreview 在父 AppDialog 中渲染第二个 AppDialog。React portal 在 DOM 中为兄弟，React 事件仍沿组件树传到父窗口。父级没有核对 cancel 与 close 各自的事件目标 |
| 历史关联 | [工作区窗口外观](ISSUE-20261201-04-workbench-ui.md)共享窗口组件，与外观故障成因不同。[宿主撤销](ISSUE-20261213-39-parameter-window-history.md)影响另一个 WebView 的命令入口，本次键盘操作在同一个 WebView 内。现有 workbenchDecisions 测试覆盖失焦后画布拦截，没有覆盖子窗口对父窗口的事件投递 |
| 处置 | `src/components/AppDialog.tsx` 的两个关闭事件只处理自身 target。保留原生模态、关闭锁、焦点恢复、画布键盘保护及各业务窗口的主动关闭操作 |
| 复测 | native9 同一流程保留 6 图，再次 Esc 才关闭方案库。A2、B4、C1 分别用独立开发宿主开启深色主题，保存、放大和 Esc 后保留 3 图。Edge 实测 [嵌套窗口回归](../../tests/browser/appDialogNesting.html) 通过，覆盖 requestClose、原生 close、父级独立关闭和焦点复归。原 3 项 workbenchDecisions 通过 |
| 边界 | 未遍历所有工作区的全部嵌套对话框。复现与修复记录在本机 `.runtime/pattern-v2/proof-8kite.log`、`proof-9kite.log`、`nested9b.log`，未打包发布 |

2026-12-28 [关联记录](ISSUE-20261228-04-edit-layer-order.md)。折痕模型调整使用公共模态窗口，实测 Esc 保留原模型和层序。
