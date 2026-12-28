# 20261213-08 · 教学编排器的本地教程管理文字难以辨认

| 项目 | 内容 |
| --- | --- |
| 日期、条件 | 用户截图 `7c60a4f906a5e1ce1cbe88577ded9add.jpg`。2026-12-13，Windows 教学编排器独立窗口，选择“本地教程管理”。 |
| 期望和实际 | 标题、按钮、选择项及提示应清楚可读。原版标题前景 #263b31、背景 #27333f，对比 1.07∶1。常规按钮的前景 #263b31、背景 #34434e，对比 1.17∶1。 |
| 因果与历史 | `TutorialCenter` 的面板继承普通工作台浅色主题前景，编排器给按钮和标题区单独设置了深色底。原生对话框另有最小宽度和固定顶部百分比，窄窗口易溢出。与[工作台诊断色块](ISSUE-20261201-04-workbench-ui.md)表现类似，样式来源不同。[作者面板移动](ISSUE-20261209-02-tutorial-author-panel.md)不改变前景。 |
| 修复 | `src/components/tutorialAuthor/composer.css` 限定在编排器内，配对正文、输入、占位、下拉、选中、禁用及警告颜色。管理面板标题和关闭键保持可达，对话框限高并可滚动。另见[同页编排器](ISSUE-20261213-13-compact-author-overlay.md)。 |
| Windows 验证 | 同一 WebView2 158 的 1260 × 800 视口，标题对比 10.41∶1，关闭和常规按钮 9.18∶1。检查控件中的最低值 5.40∶1，额外设置真实 fieldset.disabled 时为 5.08∶1。420 × 580 选择草稿、320 × 460 展开内置列表均无横向溢出。教程检查、打开和录制对话框分别实测。 |
| 边界 | 未覆盖所有系统主题、高对比度模式或第三方字体。未打包发布。 |

旧窗口的测量方法见 `.runtime/gesture-overhaul-20261213/graph/dialog-history.md`。[新窗口截图](../../.runtime/gesture-overhaul-20261213/desk19-dialog/desktop.png) · [窄窗](../../.runtime/gesture-overhaul-20261213/desk19-dialog/compact.png) · [逐项颜色与边界](../../.runtime/gesture-overhaul-20261213/desk19-dialog/metrics.json)

## 2026-12-24 关联复核

在[浅色编排器的对比度复验](ISSUE-20261224-05-composer-readability.md)中覆盖了同一管理弹窗和作者确认框。
