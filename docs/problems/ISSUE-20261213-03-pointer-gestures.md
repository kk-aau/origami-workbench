# ISSUE-20261213-03 · 组件拖放出现禁止光标，精确落点不清晰

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／最后更新日期 | 2026-12-13 |
| 模块、关键词、完整错误文本 | 指针捕获、折序符号、工具排序、教学编排、定位。无异常文本 |
| 当前状态 | 内部拖放、右栏命中及教学卡取消已修复，网页与调试宿主分项验证 |
| 修复版本与交付状态 | .124 基线，暂未打包 |

| 发生日期与版本 | 输入／前置状态 | 用户动作与触发结果 | 本次结论及证据 |
|---|---|---|---|
| 2026-12-13，.124 | 折序主图，main-square.diagram.json | 拖动第一个符号，分别在工具区和主图松开 | 两条路径均触发原生 dragstart 和 pointercancel。前者 dropEffect=none，后者 copy。见 output/playwright/gesture-overhaul-20261213/before.json |

## 触发方式和结果

在 Edge 独立上下文新建空白，进入折序绘图并导入上述夹具，从符号栏向主图拖动经过工具区。预期拖动状态和实际落点一直明确，取消无副作用。用户看到禁止符号及难以瞄准的光标。已复现原生接管，尚不能凭 DOM 截图断言系统光标的具体绘制。两次拖动、各一路，不推及全部控件。

## 对应文件、原因和历史关联

| 对照项 | 结论和复核项 |
|---|---|
| DiagramSymbolDock.tsx、CustomToolGroups.tsx、DiagramDrawingCanvas.tsx | 内部原生拖放使浏览器接管，经过未接受放置的位置时系统决定光标。局部 CSS 无法改变该状态。各组件另行设置抓手、旋转、十字及缩放样式，原图示移动光标的实心中心覆盖落点。 |
| [外部文件打开](ISSUE-20261122-09-unified-file-opening.md)、[标签分离](ISSUE-20261203-02-tab-detach.md) | 上下游影响。外部文件和窗口分离有各自的提交语义，需保留，不能全局阻止 dragstart。 |
| [符号画布刷新](ISSUE-20261207-07-symbol-canvas-refresh.md) | 同一路径不同原因，复核符号真实放置、编辑、撤销，保留现有纸面渲染。参考 diagramSymbolPlacement、diagramSymbolDockCallouts、diagramSymbolGrips 测试。 |
| [CP 平移](ISSUE-20261213-02-cp-camera-rendering.md)、[教学鼠标](ISSUE-20261212-01-player-and-guide.md)、[整窗拾取](ISSUE-20261209-04-semantic-picking.md) | 相关但不同机制。核对移动结束、实际点击热点和严格拾取对业务的隔离。 |

## 修复与边界

### 追加发现 · 排版右栏

2026-12-13，迁移版 .124 工作区，空白折痕文档，打开左侧编辑工具排版，将“类型”整组拖到空白右栏。改造第一轮仍未命中。Edge 在可见的新建分组上执行 elementFromPoint，返回外层 overlay-scroll-content。App.tsx 将 ConstructionRail 放进设置区的 inert 祖先，右侧无法命中。原 .124 同一层级。同栏排序和取消正常。这与浏览器接管拖放是两个原因。[工具排版模板与命令入口](../工具排版模板与命令入口-20261015.md)明确规定双侧均可移动及取消。toolLayoutPreferences 测试覆盖移动规则，未覆盖 DOM 可交互性。需复核双侧、回收到池及保存还原，仍须隔离普通设置。见 layout-problem.png。

[内部拖放](../../src/ui/internalDrag.ts) 在主指针越过阈值后捕获，鼠标 4 像素、触控 7 像素。符号与工具排版分别通过 diagramSymbolDrag.ts、toolLayoutDrag.ts 限定可放置目标，松手按当前坐标重新命中。拖动提示避开落点，Esc、失焦及取消时清理。保留单击放置、真实禁用和系统文件拖入。App.tsx 将右栏排版入口移出失效区域，普通设置仍在排版期间隐藏并禁用。原始摘要见 `.runtime/gesture-overhaul-20261213/originals.json`。

## 验证与交付

| 环境 | 实测结果 |
|---|---|
| Edge 159.0.4402.55，web10 | [符号记录](../../output/playwright/gesture-overhaul-20261213/web10/symbols.json)中无效区松手和 Esc 均释放捕获，无原生 dragstart。退出区域、有效放置、撤销与点击放置通过。精确光标热点为 (16,16)，落点回投约为 (938,458.555)，模型锚点差小于 0.000001。 |
| 同一网页构建 | [排版记录](../../output/playwright/gesture-overhaul-20261213/web10/layout.json)核对 Esc、同栏排序、“类型”跨到右栏、工具池、保存重开、放弃修改及刷新。扩展测试中旧工具目录与 66 个左侧工具布局仍有两项基线失败，未据此宣称所有布局通过。 |
| Windows 调试宿主，WebView2 158.0.4370.61 | `desk26-regions.log` 复核选取条拖动、取消、键盘及复位，矩形与圆拖绘、多边形闭合、撤销及模型位置保存通过。教学卡复测见下。 |

## 未完成事项与再次触发时的排查方向

未逐一实测实体触笔、触摸屏、资源管理器拖入、标签分离或全部符号夹点编辑，也未复跑历史大图重投影计时。复发时检查原生 dragstart、捕获归属、松手命中和坐标变换。未打包。

## 2026-12-13 原版教学卡补充复现

Windows WebView2 的 1260 × 790 视口内启动“完成第一次对折”，拖动教学卡标题后按 Esc，再移动 60 × 18 像素松手。原位 (902,153)，途中 (777,267)，松手仍到了 (837,285)。见 `.runtime/gesture-overhaul-20261213/tutorial/first-fold/card-before.log`。原 DiagramLearningHost.tsx 单独存放拖动态、半窗比例限位，只处理了 pointerup 和 pointercancel。

复用[面板定位](../../src/ui/usePanelPosition.ts)后，同目录 desk26-escape.log 记录松手回到 (902,153)，键盘、边界、双击复位及收起通过，并完成[第一次对折](ISSUE-20261213-07-first-fold-guidance.md)。与[作者面板](ISSUE-20261209-02-tutorial-author-panel.md)共享手势处理，教学卡相对工作区限位。

## 2026-12-26 本轮补充

[镶嵌解耦后悬停手势](ISSUE-20261226-08-spiral-size.md)复用统一捕获，仅根据真实可移动状态更新新画布悬停。旧工作区手势未改。
