# 20261213-15 · 手绘线悬浮提示、操作说明入口与隐藏层顺序

| 触发 | 复现、前因与历史 |
| --- | --- |
| 2026-12-13 关闭折序主图的悬浮提示 | 选中手绘谷折线并关闭提示。透明热区的提示消失，视觉笔画嵌套的 SVG title 仍留有“谷折线”。`tests/app/canvasCursorHint.test.ts` 复现。[符号刷新](ISSUE-20261207-07-symbol-canvas-refresh.md)已在 .120 记过同一失败。自适应绘制的 `diagramAnnotationSVG.ts` 与 `DiagramDrawingCanvas.tsx` 各写一次提示，需同时控制并保留选取热区、端点及导出标注。 |
| 折痕画布的“操作说明” | `tests/app/canvasDisplayLayers.test.ts` 检查操作说明能否在被动覆盖层上独立接收动作。点击样式依赖 `.soft-workbench` 祖先，组件本身缺少显式交互声明。与[拾取隔离](ISSUE-20261209-04-semantic-picking.md)同为命中检查，当前普通主题有 CSS 补充，不能据源码断言所有入口都无法展开。 |
| 隐藏辅助线后 1203 段 SVG 分批 | 相同用例对编辑、只读画布检查顺序。旧实现仍按 `creasePaintOrder` 分组排序，将已隐藏的辅助线移到最前，跨 512 段分批。可见双层必须遵守 `creasePaintOrder.test.ts` 的辅助线置底要求。需复核显示切换、选中、隐藏辅助线的命中与真实文档顺序。 |
| 证据及范围 | 以上三项原源码对照与本次初测均失败，见 `.runtime/gesture-overhaul-20261213/prior-full-scope.log` 与 `checked-final.log`。第三项是显示序列差异，没有证据表明文档被改写。 |

## 2026-12-13 修复与复核

| 位置 | .124 开发源码处理和结果 |
|---|---|
| DiagramDrawingCanvas.tsx、diagramAnnotationSVG.ts | 交互笔画与热区共用 showCursorHint，显式关闭才省略标题。导出未传开关时保留默认标注。Edge 开启时读到两条提示，关闭后为零，恢复后热区和数据一致。 |
| CanvasGuidanceOverlay.tsx | “操作说明”独立接收指针，覆盖层其余区域仍允许画布操作。鼠标和键盘展开通过。与[工作区通用提示](ISSUE-20261213-16-workbench-appearance.md)分别控制。 |
| CreaseCanvas.tsx | 主线与辅助线都显示时保留辅助线置底，其余组合沿用文档顺序再分批。1,203 段用例及只读显示、隐藏线不截获点击、选中高亮、共享端点、删除与边界保护均通过。 |

本机 `.runtime/gesture-overhaul-20261213/` 的 originals.json 记录原始摘要，hints-regression.log 记录 20/20 通过，verify-hints.log 记录网页操作。[关闭提示](../../output/playwright/gesture-overhaul-20261213/web10/no-hover-hint.png)与[说明展开](../../output/playwright/gesture-overhaul-20261213/web10/open-help.png)可供对照。类型检查通过。扩大范围后 scope-end.log 有 9 项既有失败，含其他 SVG、PDF 输出案例。本次未逐像素验收所有导出，未做实体触摸或发行包验证。
