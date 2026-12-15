# 切步和改标题未拦截共享历史中的无效纸张

| 项目 | 记录 |
|---|---|
| 日期与版本 | 2026-12-13 的开发工作区和改动前比对目录，`diagramProjectStructuralSharing.test.ts` 都复现。 |
| 输入与操作 | 三步工程的末张 CP 宽度变成 NaN，选择第一步、修改标题或编辑标注。预期拒绝异常数据且不触碰其他步骤。切步与标题仅查步骤 ID，标注的原校验仍生效。 |
| 对应位置 | `diagramProject.ts` 中 selectDiagramStep、updateDiagramStep。结构共享的前提是合法的不可变快照，旧快速入口没有检查已载入纸张和 CP 链。 |
| 关联和方案 | [分块读取](ISSUE-20261123-07-indexed-project-open.md) 依赖未访问纸面保持压缩，[沉折动画](ISSUE-20261213-06-sink-animation.md) 也依赖相邻 CP 绑定。检查已有的步骤链和驻留纸张头信息，避免读取其余姿态或扫描整本折线。不能跳过导入、导出及首次建立纸面时的完整校验。截图不能证明原工程有非法尺寸。 |
| 修复 | `checkLiveDiagramRoute` 在每次选步和修改步骤信息前检查 N 步与 N＋1 个 CP 的数量、前后 ID、修订号。仅对已载入或被替换的 CP 调用 `validateDocHeader`，延迟读取的文档仍保留压缩块。 |
| 修后验证 | `.runtime/gesture-overhaul-20261213/comparison.log` 第 483 项原失败。`scope-end.log` 第 603 项确认拒绝 NaN 且相邻历史不变。第 279 项 `diagramIndexedFile.test.ts` 从分块文件重开，正常切步与替换末页为无限高度后的选步、改标题均未解压其他块，异常操作被拒绝。恢复合法尺寸后仍能拦截错误绑定，重复选择当前页返回原对象。 |
| 范围与交付 | 开发源码已修复。上述结果覆盖主路径的驻留纸张和引用检查。分块读取时仍需按原规则校验具体内容。本项未单独验收桌面操作或打包。`history-headers.log` 中另有两项分支导出失败，最终关联回归仍有这两项基线失败。 |
