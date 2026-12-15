# 20261213-40 · 播放器首次布局瞬间遮挡工具命令框

| 项目 | 记录 |
|---|---|
| 触发 | 0.13.53-tauri.124 开发树，真实 Tauri + WebView2 双窗口，1440×905。在作者窗口创建并拾取工具命令、线段菜单、参数和纸角，保存重开，进入正式学习，首步要求点击“工具命令”。中键不应推进，真实主键应推进 |
| 实际 | [arcDesk9 失败现场](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/au9/failure.png) 命令框已经可见，底栏仍报“目标被遮挡或已滚出面板”。同脚本重跑通过，加入只读命中采样后 3 次中有 1 次在首步重现 |
| 原因 | [失败逐帧记录](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/track9-0/inspect.json) 中底栏在 y=851，命令输入仍在 y=852。9 次 elementFromPoint 均命中播放条。8 毫秒后输入已到 y=799，教学已阻塞。[正常记录](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/track9-1/inspect.json) 先完成移位，直接命中输入框。画布尺寸随播放条同步更新，浮动命令栏使用上次测量的绝对位置，ResizeObserver 尚未来得及提交新布局 |
| 历史比对 | [拾取与手势](ISSUE-20261213-04-tutorial-interaction.md) 涉及控件注册生命周期，[首次对折](ISSUE-20261213-07-first-fold-guidance.md) 涉及业务菜单已展开，[作者目录](ISSUE-20261213-32-author-directory-focus.md) 涉及异步入口竞争。本例的 [语义注册](../../src/tutorial/targets/ui.ts) 正常，实际被底栏挡住，须修正 [工具命令栏](../../src/components/ToolCommandBar.tsx) 在容器缩小时的布局。不得绕开遮挡、可见性和真实点击判定 |
| 验收 | 真实编辑器从空白制作、保存重开、正式学习。记录首个目标探测位置、中键拒绝、主键推进、手动展开未挂载菜单、参数和画布定位。复查普通工作区拖动、键盘和尺寸约束。此问题不能证明所有“无法下一步”都同因 |

## 2026-12-13 修复及复验

命令框保留原拖动和存储坐标，[组件](../../src/components/ToolCommandBar.tsx)传入期望位置，[样式](../../src/components/toolCommandBar.css)以当前容器宽高同步夹住实际位置，不再等待观察器下一轮提交才可点击。保留 [原指令来源](ISSUE-20261213-22-editor-commands.md)和遮挡校验。

[调整后首次测量](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/track10-0/inspect.json)及同批另三次均成功。[重复采样](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/track12-0/inspect.json)与[末次实际操作](../../.runtime/gesture-overhaul-20261213/tutorial/secondary/au14.log)中，中键未推进，真实主键点击可进入下一步，使用真实菜单、参数和容器。仍须实际展开尚未挂载的二级菜单再选择目标。未在实体触控笔上验收。
