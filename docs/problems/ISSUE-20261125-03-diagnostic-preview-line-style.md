# ISSUE-20261125-03 · 排查对比图遗漏已有折痕样式

| 项目 | 记录 |
|---|---|
| 日期／状态 | 2026-11-25，诊断图已纠正；未修改产品源码、未打包 |
| 触发／实际结果 | 25-02共面纸层修复过程中展示前后对比图，用户指出已有折痕看起来又变成黑色边界 |
| 用户确认 | 指“你过程中给的图”，不是软件重新捕获后的过程图 |
| 预期 | 验证图与软件过程图的分类画笔流程一致，不能以底层SVG原始墨色冒充最终效果 |
| 原因 | `.runtime/merged-render-1125/compare.html` 直接嵌入 `renderMeshToSvg` 原始SVG。已有折痕类别仍是crease，但原始墨色为黑色，未经过 `frameArtworkFromSVG` → `frameInkSVG` 的分类样式绘制 |
| 解决 | 用实际产品解析／绘制函数和 `defaultDiagramLineDefaults` 重生成对照图，保留原始SVG作为诊断输入；不为诊断图显示问题修改折痕分类和纸面几何 |
| 对应源码 | 只读核对 `src/engine/simStepEdges.ts`、`svgRenderer.ts`、`src/app/diagramFrameArtwork.ts`、`DiagramImageLayer.tsx` |
| 实际修改 | 本机诊断脚本、对比图与问题记录；没有产品源码变更 |

## 历史关联与验证

检索问题索引和 [23-03 已有折痕黑粗线](ISSUE-20261123-03-captured-existing-creases.md)：现象相似，根因不同。23-03涉及真实捕获分类缺失／数值微弯误分类，本次是诊断显示绕开已存在的分类样式应用。与 [25-02 共面合并](ISSUE-20261125-02-process-coplanar-render-layers.md) 共享对比材料，没有证据表明其把已有折痕整体重新分类成边界。

| 动画位置 | 合并前crease段数 | 合并后crease段数 | 使用产品绘制函数 |
|---|---:|---:|---|
| 25% | 33 | 33 | 对应段全部细灰线 |
| 50% | 41 | 41 | 对应段全部细灰线 |
| 75% | 39 | 40 | 对应段全部细灰线；恢复可见片段 |

在Edge中执行真实SVG解析、默认分类样式、自定义已有折痕颜色 `#123456`、宽度0.7与虚线设置，以及JSON保存重开：6份图全部通过。默认线色 `#8d9b92`、绘制宽度0.45；自定义绘制宽度0.9且有虚线，JSON往返墨迹一致，浏览器无页面错误。

证据 `.runtime/crease-style-1125/browser-result.json`、`styled-comparison.png`、`browser-api.ts`、`verify.cjs`。原对比另存 `raw-diagnostic.*`，原compare文件替换为分类绘制结果。这里使用默认设置及明确的验证设置，不冒充用户工程中未知的自定义配色；未执行桌面实包或PDF导出。原用户工程和tauri.101包不变。以后展示过程图修复效果时必须使用最终分类画笔链路，单看原始SVG仅可作为几何诊断。
