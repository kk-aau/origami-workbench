# 折序动画往返测试的源纸张精度不匹配

| 项目 | 记录 |
|---|---|
| 日期与版本 | 2026-12-13 迁移版开发源码，关联动画回归和本轮基线均有 2 项。 |
| 输入与操作 | `simulationStepPlanning.test.ts` 读取 `tests/fixtures/simulationStepComplex.ts` 的 200 × 200 折序工程，分别建立非线性联动含预折、双翼分段实例，导出再导入并验证动画。 |
| 预期与实际 | 应分别走联动和顺序路径。夹具在建立姿态时传入写死的 0.000001，实际纸张经 `epsilonFor` 应为 0.000002。触发源纸张精度校验，未走到路径求解。见本机 `.runtime/gesture-overhaul-20261213/comparison-planning.log`。 |
| 历史与根因 | [龙吟剑层序精度校验](ISSUE-20261123-04-longyin-layer-completion.md) 的上游精度绑定需要保留。与[数值内翻](ISSUE-20261213-09-raw-reverse-motion.md) 仅在动画测试范围重合。 |
| 解决方法 | 夹具用 `src/core/geometry.ts` 的同一源纸张精度函数计算输入。保留 `modelSnapshot.ts` 的拒绝逻辑、路径断言及全部原始角度、材料与固定点。增补错配反例。 |
| 修后验证 | `.runtime/gesture-overhaul-20261213/planning-epsilon.log` 59/59 通过。`scope-end.log` 第 1049、1050 项确认两种工程往返后仍分别按原联动和顺序路径折叠。第 813 项对应 `tests/app/diagramStepAnimation.test.ts` 的 200 毫米纸反例，错误精度仍被拒绝，原姿态为空，正确精度可接纳。 |
| 范围与交付 | 仅校正测试输入并补回归。生产校验和已保存工程均未改动，本项没有桌面文件迁移、实包验收或发布。 |
