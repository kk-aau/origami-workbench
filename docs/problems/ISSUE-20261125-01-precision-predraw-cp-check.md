# ISSUE-20261125-01 · 精确构造预画线选层及 CP 小窗检查入口

## 概况与发生记录

| 项目 | 内容 |
|---|---|
| 日期 | 2026-11-25 |
| 模块 | 折序主画布精确构造、操作后 CP、独立 CP 小窗 |
| 用户反馈 | 沉折不应放在折线效果；新增预画线高亮所有涉及纸面，再选择参与层；小窗提供入口；检查折痕放在标题右侧 |
| 原行为 | 主图新画线直接提交折痕事务；没有独立的临时线查询和确认选层流程，小窗没有完整检查入口 |
| 当前状态 | 已实现，针对性测试与隔离浏览器验证通过；仅源码，未打包 |
| 输入 | 用户三条功能要求及后续明确“叠在下面的全部高亮，然后选择纸面”；使用合成两层对折纸夹具，没有修改用户工程 |

## 触发方式、结果和方案

1. 显示已计算的操作前折图，启用 CP 联动，在“精确构造”打开“预画线”。
2. 在主画布画有限线段。橙色虚线保持临时显示，后台查询它穿过的全部材料纸面，包括被遮挡或手动隐藏的层，在 CP 中高亮。
3. 在操作后 CP 点击涉及纸面选择／取消，或使用全选／清空。初始不自动选层；不在候选范围的纸面不加入。主窗与独立小窗同步。
4. 点击“应用折线”，将预画线与明确的 foldFaces 交给原有 reconcileDiagramFoldAnnotations 事务；只有选中纸层参与，应用后可撤销。应用前选择和取消不修改 CP、折痕或既有层范围。
5. 清除、关闭预画线、切换工具／步骤、来源或操作后 CP 修订、改变相关姿态时清理临时查询和选择。旧 Worker 结果不得覆盖新请求。
6. “沉折”从“折线效果”移到“精确构造”，保留原有选面要求及 CP 侧栏入口。
7. 独立 CP 标题右侧提供“检查折痕”，复用 diagnose；支持停止、全部错误、点击单项高亮、过期结果提示。检查不修改几何，不将局部检查通过当作整体可折证书。

## 对应文件与因果链

2026-12-04 的[沿原纸边绘制开放沉折](ISSUE-20261204-05-open-sink-paper-edge.md)沿用这里的选层入口；用户选面后，沉折轮廓可遇到材料外边界。

同日，[CP 滑动连续选纸面](ISSUE-20261204-07-cp-face-sweep.md)将一笔扫到的纸面批量映射为作用纸层，沿用预画线的候选范围。

| 文件 | 作用 |
|---|---|
| src/app/diagramFoldLink.ts | previewDiagramLineFaces 复用投影及有限线段对材料面／孔域的裁剪，只查询纸面，不生成／重赋折角，不应用最上层过滤 |
| src/app/diagramGeometryOperations.ts | 在已有可取消 Worker 中执行预画线查询和 diagnose，避免同步阻塞 UI |
| src/components/DiagramWorkspace.tsx | 临时线、候选纸面、已选纸面状态；确认提交和取消；沉折入口迁移；CP 选面映射与版本校验 |
| src/components/DiagramDrawingCanvas.tsx | 临时线覆盖层，不混入持久化 annotations |
| src/components/DiagramCPPopout.tsx、DiagramCPPreviewWindow.tsx | 版本化的小窗请求、候选／选择同步、应用、检查结果及失效 |
| src/components/DiagramCPInteractive.tsx、diagramCPPreview.css | 检查错误覆盖层及标题栏布局，保留空白标题区拖窗 |
| tests/app/diagramFoldLink.test.ts | 新增覆盖隐藏层、有限线段／端点、正背视角／旋转和来源修订保护的 3 项回归 |

修改前 SHA256：`.runtime/precision-tools-1125/source-before-sha256.txt`。此处临时路径仅作现场证据；上述流程、测试夹具及保护边界为长期可复现记录。

## 与历史问题对比

检索范围：`docs/problems/INDEX.md`、`docs/` 中“沉折／选面／纸面高亮／检查折痕”，以及 diagramFoldLink、diagramFoldTransactions、diagramCPSelection、diagnosticHighlights 测试。

| 历史问题／实现 | 关系与保护 |
|---|---|
| [折序自动选层后遗漏遮挡折线](../折序自动选层漏线修复-20261018.md) | 共享材料面投影与选层机制；历史普通画线仍按最上层选择，但同一选中纸面的隐藏区间完整映射。本次预画线按用户要求查询所有层，不改变普通画线语义；原映射与事务测试通过。 |
| diagnosticHighlights / 编辑页检查折痕 | 复用同一检查规则与单项／全部错误高亮语义，小窗新增入口。修改 CP 后不继续显示旧结果。 |
| 20261124-01 过程图隐藏边界 | 仅“遮挡”词相近，非同因；该问题处理可见墨迹，本次查询物理候选纸层，不能以可见面裁剪排除隐藏层。未改该渲染代码，也未重跑其专属测试。 |

未删改旧的边界／完成折痕保护、层序约束或容差。预画线仅询问“线经过哪些面”，实际提交仍经过原完整事务和校验。

## 验证与交付

| 项目 | 结果 |
|---|---|
| 纸面映射、折痕事务、CP 选择、诊断高亮测试 | 107 项通过；命令：tsx --test tests/app/diagramFoldLink.test.ts tests/app/diagramFoldTransactions.test.ts tests/app/diagnosticHighlights.test.ts tests/app/diagramCPSelection.test.ts |
| 隔离浏览器实际组件 | 两层全部高亮；主图与小窗逐层选择、全选、清空；应用前数据不变；只选一层仅生成该层折线；撤销恢复 CP；取消不写 CP；检查单项高亮有效；修改后检查结果过期；无页面异常 |
| 截图和脚本 | `.runtime/precision-tools-1125/verify.cjs`、`browser-result.json`、`preview-selected.png`、`popup.png` |
| TypeScript | 通过（tsc --noEmit） |
| 桌面原生标题栏 | 浏览器中使用标题栏宿主模拟验证排版；未执行真实桌面窗口按钮验收 |
| 交付 | 未打包、未发布；用户原工程及旧发行包保持不变 |

## 2026-11-25 · 左侧入口样式统一

用户截图指出精确构造中的“沉折”复选框和“预画线”宽按钮，应与上方工具一样使用图标加文字。已将两者加入 `DiagramPrecisionToolbar` 同一网格：图标在上、文字在下，沉折改为带 `aria-pressed` 的开关按钮，预画线也沿用选中高亮。禁用条件、原因提示及原事件处理保持不变；操作后CP里的原复选框不随左侧样式请求变更。

修改 `DiagramWorkspace.tsx`、`DiagramPrecisionToolbar.tsx`、`Fields.tsx`；修改前SHA256依次为 `0BDB7B6B43DE8F2AFF0CE3F9554116453C830CE97449904AC17AE9603CEA8525`、`12612CC9E259DDEA5685E3E61C950572F047E3489A2BC048A1D2C8D47346E76B`、`A3EB43E25719459D98B275C39F7158DD602762B854B54238C5980EE194CA9221`。

`tsc --noEmit`通过。Edge实际Workspace中五个入口均有图标、纵向排列、尺寸一致；预画线开关及选中高亮通过，未选参与纸面时沉折禁用且保留原因提示，无页面错误。首次诊断脚本误以为沉折无需选层即可启用，断言失败；按原有前置条件修正验收，未为测试改变业务限制。本次低影响外观改动没有新增单元测试或重跑完整折叠算法。证据 `.runtime/precision-style-1125/`，仅源码，未打包。

后续规则与命名：[20261125-04 开放沉折识别](ISSUE-20261125-04-open-sink-recognition.md)。用户明确当前功能为开放沉折，入口和动画提示已统一命名；以后闭合及部分闭合沉折另行定义。

界面关联：[20261125-05 固定纸面入口移至顶部](ISSUE-20261125-05-fixed-face-toolbar.md)，仅工具入口风格一致性相关，不改变本记录选层与预画线逻辑。

后续入口关联：[25-06 CP 联动与折线效果入口统一](ISSUE-20261125-06-cp-link-crease-action-toolbar.md)。复用已有预折修改逻辑，不改变几何计算；不代表历史未复现案例已解决。


2026-11-26 关联：[CP 本步变化开关](ISSUE-20261126-02-cp-step-changes.md)。共享 CP 小窗及显示组件，独立开关叠加差异提示，不改变基础样式、检查或选层事务。
