# 小提示和关闭确认的样式不统一，工作区缺少共用外观设置

| 项目 | 调查记录 |
|---|---|
| 反馈及触发 | 2026-12-13，迁移版 .124 开发源码。悬停窗口关闭键、工具或图层，执行覆盖、删除、退出教学，关闭有未保存修改的标签或窗口。希望保留现有交互和用户数据，同时可以个性化设置软件风格。用户未指明唯一弹窗，分别核查网页和 Tauri。 |
| 当前原因 | 有 `src/ui/controls.css`、`dialog.css`、`AppDialog`、`FieldValidationNotice` 和工作区 `theme.v1`，但原有同步 `confirmAction` 经桥接或浏览器确认，教学多处直接 `window.confirm`，宿主 `desktop_documents.rs` 通过探针后弹原生警告。普通 HTML title 提示不走公共控件。标题栏、作品和编排器分属不同 WebView。 |
| 既往对照 | [12 月 1 日控件与确认窗](ISSUE-20261201-04-workbench-ui.md) 明确保留同步确认和文件选择。本次属前次未覆盖路径，非已修的表单校验回退。[标题栏](ISSUE-20261201-03-shell-chrome.md) 说明不能把所有弹窗挂到可能被作品遮挡的外壳。[编排器配色](ISSUE-20261213-08-author-dialog-contrast.md) 和 [画布提示](ISSUE-20261213-15-canvas-hints-and-paint.md) 属上下游，需保留可读性和悬浮提示开关。 |
| 验证边界 | 对照 [弹窗规范](../窗口与弹窗规范.md)、confirmAction、preferences、desktop-bridge 与 workspaceCanvasStyle 旧测试。重点关注默认取消、Esc、焦点恢复、写盘失败、关闭期间二次点击、并存的多窗口、深浅色、未响应和异常恢复。工程几何、折痕和打印输出不能随皮肤更改。 |
| 基线 | `.runtime/gesture-overhaul-20261213/pre-theme.json` 存 144 项前置差异，SHA256 `2106e429ff8ed520eaa47c7383d04eceb189f967bd12a150ee62c6431b12a276`，此前原件另存 originals.json。 |

## 实机验证时追加的路径

1. desk24 在 WebView2 158 选“湖蓝、圆润”时工作区仍呈松绿、6 px。旧浅色色板在延迟加载的 softWorkbench.css 中同优先级覆盖了预览。作者窗未注入工程桥，原先会读空的本地存储。对照 [标题栏配色](ISSUE-20261201-03-shell-chrome.md)，本次将外观限定到用户选择的根属性，作者与独立 CP 窗只读取已保存的外观键。
2. desk25 的折序显示设置点击“恢复默认”会禁用刚点击的按钮。WebView2 键盘焦点落回 BODY，桌面事件实测 Esc 的 defaultPrevented 为 true。画布的捕获监听能收到失焦后的键，导致弹窗不关，并可能清空选区。与 [工作区控件](ISSUE-20261201-04-workbench-ui.md) 同属弹窗边界，涉及 src/components/AppDialog.tsx、src/main.tsx 与 DiagramDrawingCanvas 键盘处理。需保留原生 dialog 的取消语义并保护画布键盘操作。

## 2026-12-13 实施及调试宿主验收

已在 .124 开发源码实现。以下本机日志均在 `.runtime/gesture-overhaul-20261213/`，Windows 调试宿主使用 WebView2 158.0.4370.61。

| 路径 | 方案与实测 |
|---|---|
| 外观与提示 | src/app/appearance.ts 校验版本、纯色和圆角。src/ui/appearance.ts 将预览留在当前窗口，写入成功才通知其他窗口读取偏好。tooltips.ts 处理 HTML 控件，保留 SVG 标题与导出。desk25-tone.log、desk25-cold.log 验证湖蓝、圆润、深色、工作区与关闭提示及冷启动恢复。作者窗读到湖蓝和 10 px 圆角。 |
| 多窗口与焦点 | AppDialog、主入口与画布按键处理共同保护模态窗口。desk26-theme-multi.log 在两份作品、外壳及独立 CP 窗检查紫色、自定义金色和恢复默认。恢复后 Esc 可关闭弹窗，未再传到画布。desk27-theme-multi.log 复验通过。 |
| 确认与关闭 | src/ui/decisions.tsx 每个 WebView 同时只受理一次，未挂载、重复请求或中止均取消。desktop_documents.rs 的探针与选择分开，按所属 WebView 和请求 ID 核销，保存后重新探测。无响应时保留原生警告。desk25-prompt、discard、blocked 日志分别记录保存后 5 条、放弃后保留 4 条、并发修改导致保存被拒且作品留在原窗口。 |
| 多标签 | desk25-inactive.log 验证非活动作品的确认指向正确文档。desk25-group.log 依次确认两份作品，中途取消后两份均可编辑。默认焦点为“继续编辑”，背景不可操作。desk27 对应日志复验通过。 |
| 代码回归 | theme-unit2.log 中外观、决策与桌面桥 31/31，rust-close-tests.log 中宿主 17/17，TypeScript 检查通过。scope-end.log 扩展范围 1,408/1,417，余下 9 项在原源码也失败，涉及命令和工具布局、导出及图层侧栏。 |

未在发行包验证，未强制终止渲染进程检验应急警告，也未穷举系统文件选择器、磁盘故障和全部自定义颜色。再次出现时先检查偏好写入结果、所属窗口、确认请求和模态焦点。

2026-12-13 关联复核见[20261213-21 折序工作区的提交、历史、异步保存与跨窗 CP 回写](ISSUE-20261213-21-diagram-transactions.md)、[20261213-34 连续收到外窗主题变化时，工作区与标题栏仍可能停在旧主题](ISSUE-20261213-34-workspace-theme-sync.md)。
