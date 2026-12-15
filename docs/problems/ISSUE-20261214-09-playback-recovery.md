# ISSUE-20261214-09 · 全程演示断点定位与重试

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次发现／建档／更新 | 2026-12-14 |
| 模块与提示 | 折序绘图、全程折叠演示、演示已停止、重试、独立播放 |
| 状态与交付 | 源码调整，针对性回归通过，未打包 |

| 日期与版本 | 前置条件 | 操作与结果 | 依据 |
|---|---|---|---|
| 2026-12-14 · 迁移版 0.13.53 开发源码 | 连续演示有一步未通过，后面还有动作 | 选择更后面的步骤，错误正文写出实际断点，标题与导航仍是目标步，不能直接回到折序编辑断点 | DiagramFullAnimation.tsx 的 failure.index、displayedIndex 与 retry 路径。未收到新的私人样例。 |

## 触发方式和结果

按当前折序分支启动连续演示，点击断点之后的步骤。预期区分失败步、原目标、手动停止和未校验的后段，可定位、按原路径重试或明确选择独立播放。旧提示部分共用“演示已停止”，没有直接编辑入口。复现频率待确认。

## 对应文件

| 类型 | 位置与证据 |
|---|---|
| 夹具、排查入口 | tests/app/diagramFullAnimation.test.ts、diagramPlaybackSequence.test.ts、src/app/diagramFullAnimationTask.ts |
| 原始 SHA256 | src/components/DiagramFullAnimation.tsx 为 668D67442AFE99B1F0680DE5BDD2A05B49BB869D5146A4D167C74F2315C3C7DC，同名 CSS 为 B1B8FA9AA5BB61EBD387528AEC2A9D2C44C2FB04EA2C7911ADD239EA9EF97293 |
| 改动与测试 | DiagramFullAnimation.tsx 及同名 CSS，新增 src/app/diagramPlaybackRecovery.ts 和 tests/app/diagramPlaybackRecovery.test.ts。父工作区通过 onLocateStep 接收原步骤 ID。 |

## 前因后果

计算线程已把内部沉折段映射回原步骤，并加回独立起播偏移。界面接收失败位置但其他控件仍读取请求位置。主动停止则清除错误并取消请求，不应构造一个失败步。单步沉折与全程共用组件，须保持独立语义。

## 与历史问题对比

检索问题索引、docs、tests 和 scripts 中的全程演示、连续播放、独立播放、断点、diagramFullAnimation。

| 记录 | 关系与依据 | 需回归 |
|---|---|---|
| [沉折动画](ISSUE-20261213-06-sink-animation.md) | 同一播放路径，旧版已支持主动独立播放，不能取消此选项或自动跳过。 | 选后步报前步错误，停止及重试 |
| [数值录制](ISSUE-20261213-14-stacked-recording-cost.md) | 上游已有第 33 步偏差 177.4°、主动从第 35 步起播的证据。不是要通过数值放宽消除断点。 | 复用已有终角判断，旧实件待复核 |
| [姿态衔接](ISSUE-20261128-02-step-view-registration.md) | 同一链路，静态纸面与连续终态不同 | 保留连续边界和分支身份 |
| [计算反馈](ISSUE-20261214-08-calculation-feedback.md) | 本轮相邻显示改动，演示恢复由本条单列 | 不改基础求解器 |

## 解决方法和保护边界

以线程提供的路线索引和已有终角、变形检查确定出错步骤。标题、时间轴、导航和编辑定位统一使用当前路线的 ID 与分支编号。可沿原路径重试断点或原目标，独立起播单列说明。失败时禁用普通下一步。手动停止、缺少步号的准备错误和画布故障不会臆造校验断点。保留原前缀复用、停止和阈值。

## 验证与交付

2026-12-14，tsx --test --test-concurrency=1 运行 tests/app 下 diagramPlaybackRecovery、diagramFullAnimation、diagramPlaybackSequence、diagramBranches 四个测试文件，共 28 项通过。匿名分支的第 2右 步操作前姿态过期，连续两次请求第 4右 步均定位到第 2右 步，第 3右 至第 4右 步未验证。显式独立从第 4右 步可准备，工程保持不变。覆盖活动路线、画布与线程故障、停止、终角、成对及自动沉折归属。定向 tsc --noEmit 通过。证据位于 .runtime/workflow-reliability-20261214/animation/ 的 tests.log 和 types.log。未重跑旧私人实件，未在本条独立验收桌面界面及宿主跳转，未打包。

## 2026-12-14 · 宿主接入复核

[DiagramWorkspace.tsx](../../src/components/DiagramWorkspace.tsx) 通过步骤身份接入全程演示的返回编辑回调。使用[问题 08](ISSUE-20261214-08-calculation-feedback.md)的两步实际工程，在上游修正后直接点第二步演示，连续校验被拦下。普通下一步禁用，重试仍停留在第 2 步。点击“回到第 2 步编辑”关闭演示并定位到 2 / 2，重算操作前 CP 后层序通过。重新进入演示第 2 步可准备播放，未断言整段播放到 100%。

开发期 Edge 截图和记录在 output/playwright/workflow-reliability-20261214/playback 的 blocked、locate、repaired、prepared 和 ui.json。未重新验证旧用户第九步沉折原文件，未执行本轮实包验收。

## 未完成事项与再次触发时的排查方向

对照源步骤 ID、分支步号、目标索引、起播范围、内部沉折分段和 Worker 原始错误，区分画布故障和物理验证失败。
