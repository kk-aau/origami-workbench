# ISSUE-20261224-01 · 正三角网格的纸边等分与格点对齐

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／最后更新日期 | 2026-12-24 |
| 模块、关键词、完整错误文本 | 折痕编辑，纸形，正三角，网格与吸附。无报错 |
| 当前状态 | 已修复，开发环境验证通过 |
| 修复版本与交付状态 | 未打包 |

| 发生日期与版本 | 输入／前置状态 | 用户动作与触发结果 | 本次结论及证据 |
|---|---|---|---|
| 2026-12-24，截图 0.13.53-tauri.127 | 方纸，纸内，4 等分，吸附开 | 选择正三角。顶边对齐，底部多一截，要求水平线等分纸边，正三角形和正六边形纸可对齐时贴合 | 截图 SHA256 `862a311f6edda22c0191dc62f0962aac6265de0a37d34c8670f0572496060e9c` |

## 触发方式和结果

折痕编辑 → 画布 → 网格与吸附 → 4 等分 → 正三角。方纸预期正好四排等高的等边三角形。另用“纸张 → 等边三角形”及“正多边形 → 6 边”检查。

## 对应文件

排查 `src/app/gridGeometry.ts`、`paper.ts`、`paperShapes.ts`、`restrictedDrawing.ts`、`creasePatternSVG.ts` 和 `src/components/CreaseCanvas.tsx`。改动前快照及哈希在 `.runtime/triangle-alignment-20261224/before/` 和 `baseline.json`。

## 前因后果

旧版按工程纸宽分出三角边长，行距为边长的 √3/2。300 mm 方纸 4 等分时第四条间隔终点约 259.81 mm。应用正多边形时保留旧纸面中心，工程尺寸原点和纸边可能错开。

## 与历史问题对比

检索问题索引、历史文档与 tests/app，关键词包括正三角、纸内网格、格点吸附、网格旋转、纸形及 gridGeometry。索引未找到相同成因。

| 历史问题／资料链接 | 关联类型 | 旧案例与保护 |
|---|---|---|
| [正三角密铺](../正三角密铺网格-20261028.md) | 原行为变更 | 原先明确以纸宽定边长。保留等边三向、错行格点与周期导出，按本次用户要求改等分基准 |
| [正方格与旋转](../正方格与旋转-20261028.md) | 共享基准 | 不能让辅助线、任意边界重画或者方格旋转改变常规基准，未闭合时仍可重画 |
| [构造工具网格交点吸附](../构造工具网格交点吸附修复-20261028.md) | 下游 | 可见有限线段、孔洞遮罩、紫线和受限圆的吸附必须和绘制格线一致 |

## 解决方法和保护边界

| 层次 | 处理与保护 |
|---|---|
| 纸张基准 | `paperShapes.ts` 在需要时保存偏移原点。`paper.ts` 仅在尺寸匹配、坐标有效时采用三角网格专用的 `triangularGridReference`。常规基准不跟随辅助线或任意重画的边界漂移 |
| 几何 | `gridGeometry.ts` 以纸高 H 和等分数 N 求行距 H/N，边长为 2H/(√3N)。仅对单个有效正三角或正六边形轮廓改用真边长除以 N，检查分段点和各边方向，分别锚定顶点和中心。多环或不符合条件时使用常规基准 |
| 画布、吸附与导出 | `restrictedDrawing.ts` 与 `creasePatternSVG.ts` 共享纸形基准、方向和格距。保留交错节点、有限交点、遮罩、周期图块和独立的正方格旋转 |

## 验证与交付

| 证据 | 结果 |
|---|---|
| 修复前后 | 300 mm 方纸四等分，行距从约 64.952 mm 变为 75 mm，第四排结束于 300 mm。边长 150 mm 的标准正六边形四等分，格边 37.5 mm，方向 30° |
| targeted.log | 123/123 通过。覆盖纸形切换裁剪、边界重画与撤销重做、方格旋转隔离、负行错位、有限线与紫色射线、受限圆、孔洞和 SVG 的 512 等分上限 |
| all.log、original-svg.log | 扩展测试 124 项中 123 项通过。原始快照同样复现独立的 BLACK_TWO_DOT 导出断言失败。adaptiveLineStyle 强制启用自适应，首段实际约 4.145，预期约 2.646，差异源于样式选择，排除浮点舍入 |
| Edge 159，Vite 0.13.53 | 方纸、矩形、等边三角形和正六边形分别检查 3、4、5 等分。四等分时用鼠标检查 51 个纸边交点，最大误差约 4.02×10⁻¹⁴ mm。每种纸画一条山线并撤销，端点最大误差约 2.84×10⁻¹⁴ mm。after-ui.json 无报错 |
| benchmark-final.log | 本机方纸几何单次约 7.60 → 7.43 µs，3000 分段轮廓约 6.97 → 7.06 ms（仅 3 次）。两组吸附分别约 0.328 → 0.369 和 0.305 → 0.405 µs。仅作本机采样记录 |

日志位于 `.runtime/triangle-alignment-20261224/`，浏览器记录位于 `output/playwright/triangle-alignment-20261224/` 的 after-summary.json、after-ui.json 和 after-counts.json。

## 未完成事项与再次触发时的排查方向

未打包，未做发行版验收。上述独立样式失败仍待处理。若旧工程出现偏移，先核对是否存在有效的偏移原点，再检查轮廓是否单环、各边是否共线分段及纸形方向。

## 改动前 SHA256

| 文件 | SHA256 |
|---|---|
| tests/app/paperShapes.test.ts | 38224277FAD367D93D3E17302F9823D7CF898546041F9B4EABBBC3550F06E0DB |
| src/app/creasePatternSVG.ts | 893678BDA8BDD1F5B26B9377375BEEB356BBBDEAD28AE5EC204942825B9DD424 |
| src/app/gridGeometry.ts | 5C20CC72C731492AE0A2B9C9A394C36F9AF163F6950FC8137A920345BC6FECDB |
| src/app/paper.ts | 6D3348B43AB7CA8FF2F4687A17B2CF48F7DA550D3DA0022A6A386827D68B1FC6 |
| src/app/paperShapes.ts | B5721741A9F2053F75071B2AF43E88E4CEEB90DB3CFB885E62198653A2B246CA |
| src/app/restrictedDrawing.ts | 333370E93ADE03905D91ED6503A4326022BAA10ABEBD71ADC112787792C31C31 |
| tests/app/triangularGrid.test.ts | 344E4382BEAEB15AC64FD54191BD03DA87B385C8225993F652948312F4C8DB17 |
| tests/app/creasePatternSVG.test.ts | 74D6B3B69E31F1577513EBC77E4CA5A6550F7C473C012CA83C87FF04346E989E |
| tests/app/squareGridRotation.test.ts | 6EE65093F70896543F185137ACCEDA5946DF661FAFA4599B48D675B26FC73523 |
| docs/problems/INDEX.md | B24143979F9DDE49591EFECC2602A4152B1F709F8E1F3AAFCB8FE6FD18992118 |
| docs/正三角密铺网格-20261028.md | 8C3391AF34F7D0CB8A6F3201463113AA6AD07DA19EAAE3AB9C94C1C8FA62F9D0 |
| docs/正方格与旋转-20261028.md | 32B07DC3EA9705F997158B1A74D20087563B9C70805ECEB8FAE8D14D6DB96D46 |
| docs/构造工具网格交点吸附修复-20261028.md | 29EE73E0E8DBA4D47C67F2BD9A012B4DE4C4D694423703D564EFBE497276BBB3 |
| docs/使用教程.md | C3AD5EA50506DB82E72B1D0C696151487E6403E3233FC5C358AAAF456A15686A |

2026-12-27 的 [SVG 导入与重新打开](ISSUE-20261227-15-svg-cp-import.md)复核了上文 BLACK_TWO_DOT 测试。确认旧开关已不关闭自动适配，现按圆头画笔的实际间距要求检查所有分量，线型实现不变，原测试通过。

2026-12-28 [关联记录](ISSUE-20261228-03-edit-grid-reference.md)。方纸的奇数等分另有纸边原点问题。本次同时验证了三角形、六边形专用对齐。
