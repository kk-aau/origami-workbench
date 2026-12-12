# 宽纸封面和步骤图的验收漏查嵌套画稿

| 项目 | 记录 |
|---|---|
| 触发／预期 | 900 × 300 空纸，折序 PDF 封面选“折图”。同一页应有封面图、展开 CP 和第一步，三份均保留完整纸边和比例。|
| 历史关联 | 对照阶段 1、6 报告与 creasePatternExport 原失败。PDF 图层分组改变了 SVG 的父子层级。原直接子节点断言统计对象错误，与纸边裁切属于不同问题。|
| 源码及修复 | diagramPDFPage、diagramPDFLayout 原业务输出保持原契约。creasePatternExport.test 通过 svgElements 遍历真实画稿，对三个分配位置、纵横比及四条边独立核验。移除一个画稿的反例必须失败。|
| 验证 | 实际 Rust PDF 转换及 Poppler 渲染，页上方两幅、下方一幅，均完整。阶段 7 的 wide.pdf、wide.png、historical.log 保留原输出及测试。|
