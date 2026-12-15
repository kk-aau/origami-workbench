# ISSUE-20261214-08 · 层序与动作验证失败的定位和恢复

## 概况与发生记录

| 日期与版本 | 操作与环境 | 实际及预期 |
|---|---|---|
| 2026-12-14 · tauri.125 后续迁移版，Windows | 平折或折序出现层序校验未通过，或全程演示在中段停止。 | 静态折图、纸层确认和连续播放的判定各自独立。用户需要定位失败步骤及首个可操作的原因。当前实现与证据范围待核查。 |

## 触发方式与对应文件

以上为产品评估与源码走查，无用户文件改写。src/App.tsx、src/components/DiagramWorkspace.tsx 为排查入口。清理旧设计后的原始基线 .runtime/workflow-reliability-20261214/before.json，SHA256 为 83d5233f7167a0b2ede04d826b7af74b333fd4e83867a132c839debd22e16aa3。此为立项时基线。下述验证仅针对开发期间的源码，tauri.126 按用户要求免测打包。

## 前因后果与历史关联

已检索索引中固定纸面、旧课程、撤销与保存、层序校验、动画中断及相关测试。[相关历史记录](ISSUE-20261213-14-stacked-recording-cost.md)与本项共享部分入口。不同于提速问题。保留校徽等不合格连续轨迹的拒绝和用户主动独立起播，绝不自动跳过或改写几何。

## 真实复现与再次比对

2026-12-14 以隔离 Edge 创建方纸，在主图画两条十字相交的谷折线，指定固定侧，再进入第二步。原始平折指出前川条件不满足，随后的层序重分析只留下全局无解，导致具体交点和纸面无法定位。见本机 cross-explain 截图和 tests/core/flatConflictIntegration.test.ts。与[和平鸽的四谷交点](ISSUE-20261124-03-dove-final-fold.md)有相同的山谷条件，旧个案不等于此处的诊断退化。[已有折痕误报接触](ISSUE-20261207-04-subdivided-hinges.md)与[固定面位置精度](ISSUE-20261213-18-fold-contact-frames.md)属不同根因。仅可依当前来源与相同面号补充原因，禁止调整山谷指派或替用户修图。

## 解决方式、回归验证与未决事项

[诊断建议](../../src/app/diagramWorkflowAdvice.ts)在有可靠来源的情况下保留具体失败原因、相邻步骤与可操作纸面。[计算提示](../../src/components/DiagramCalculationNotice.tsx)复用原来的选择、跳转和重算，不直接写入新纸面。已选线段的属性显示在工具区上方，和新画线段的默认类型分开。

重现过程中发现后台重分析会把已有的四谷顶点错误冲掉。[flatFold.ts](../../src/core/flatFold.ts) 仅在已判无解且没有局部说明的分支，用相同源图补充交点诊断。此路径不修改分配、求解判定或发布条件。不同来源、过期姿态不得套用先前诊断。

| 开发验证 | 结果 |
|---|---|
| .runtime/workflow-reliability-20261214/diag-tests.log | 26 项通过 |
| Edge 新建折序 | 绘制两条相交谷折线，出现四谷交点，重新分析后保留具体原因，可定位相关 F1–F4 中的纸面 |
| 现场修复 | 选中相关面并重试，返回第 1 步选中实际折痕，将一段改为山折。回到第 2 步发现操作前 CP 过期，触发重算后显示层序已确认 |
| 证据 | output/playwright/workflow-reliability-20261214/crossFix 中的 ui.json 和 cross-explain、cross-locate、cross-edge、cross-stale、cross-fixed 等图片 |

只对有局部依据的冲突提供定位。缺少可靠纸面身份时保留原因和重试入口，不承诺每个无解都有可定位面。构造精度和仍拒绝的固定面另见[问题 05](ISSUE-20261214-05-flat-reliability.md)。
