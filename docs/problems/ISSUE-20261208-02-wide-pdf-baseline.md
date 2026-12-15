# ISSUE-20261208-02 · 宽纸折序 PDF 回归断言只读取 SVG 直接子元素

| 项目 | 记录 |
|---|---|
| 发生 | 2026-12-08，0.13.53，阶段 0、阶段 1 修改前后均复现。 |
| 输入和操作 | `tests/app/creasePatternExport.test.ts:35` 用 blankDoc 新建 900×300 工程，cover=diagram，经 planDiagramPDF 与 diagramPDFPageSVG 生成第 0 页。 |
| 实际与原因 | 当前规划结果为一张 intro 页。测试第 38 行从解析树 svg.svg 读取直接子节点，断言 rows.length ≥ 2 失败。输出中三幅画稿均位于 g 分组下；见 `src/app/diagramPDFPage.ts` 的 intro、cover 和步骤绘图逻辑。 |
| 实物检查 | [本次 SVG](../../.runtime/tutorial-v2-phase1/wide-0.svg) 含三幅 xMidYMid meet 画稿，各含一个纸面与四条纸边。两个 viewBox 为约 −3.479,−3.479,906.958,306.958，另一个为约 −3.384,−3.384,906.769,306.769，均包住纸张及笔画。Edge 将该 SVG 打印成[单页 PDF](../../.runtime/tutorial-v2-phase1/wide.pdf)。用 PyMuPDF 检查三处 3:1 矩形及每边中点的栅格颜色，12 处均有可见墨迹。[检测数据](../../.runtime/tutorial-v2-phase1/wide-inspection.json) |
| 判断与待办 | 对此夹具，失败原因是测试依赖旧嵌套结构。后续验收可按画稿语义查找后代，继续断言有效边界、笔宽及实际可见性。未变更业务或旧测试，未据此判定 A23 整体通过。 |
| 历史范围 | 对照阶段 0 测试日志、现有 PDF 绘图实现及问题索引；20261207-06 记录放大后的清晰度，本例在读取布局节点时即失败，不能据此归因为 DPI。 |

2026-12-13 关联复核见[20261213-19 前端运行依赖与架构检查](ISSUE-20261213-19-architecture-check.md)。
