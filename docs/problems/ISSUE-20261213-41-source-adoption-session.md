# 20261213-41 · 来源校验期间关闭原圆例仍产生作品

| 项目 | 记录 |
|---|---|
| 触发 | 2026-12-13，迁移版 0.13.53-tauri.124 开发树，arcDesk11。独立 WebView2 从空白折痕进入镶嵌设计、空间构造、原圆例，点击「仅采用原圆例 CP」，延迟首次来源核验模块的实际请求，关闭构造，再恢复请求 |
| 期望与实测 | 未送出的采用应随窗口作废。[复现](../../.runtime/architecture-upgrade-20261213/bench/run-source-panel-x5ZWu2/run.json)显示 WebView 数从 4 增至 5。相同条件下[单纸模型](../../.runtime/architecture-upgrade-20261213/bench/run-source-cancel-R4PKCZ/run.json)正常取消。单纸模型首次核验模块请求被拒时可以再次采用，但[报错](../../.runtime/architecture-upgrade-20261213/bench/run-source-failure-EOsjEc/failed-adopt.png)在模态遮罩后，只有底层英文信息 |
| 原因与历史 | [延后反查](ISSUE-20261213-23-workspace-resources.md)新引入首次异步等待。单纸工具由 [useParameterTools](../../src/components/useParameterTools.tsx) 管理，原圆例等由 [TessellationPanel](../../src/components/TessellationPanel.tsx) 管理，前者原有的 active 对后者一直为 null，故关闭并不会使请求过期。与[采用转交](ISSUE-20261213-36-parameter-cp-transfer.md)和[弹窗期间的来源](ISSUE-20261213-39-parameter-window-history.md)是上下游关系。和[镶嵌重算](ISSUE-20261213-37-tessellation-busy-retry.md)的取消要求一致，此处无求解限流 |
| 边界 | 保留原始来源认证、宿主转交、二次采用与已有工程保护。已发给宿主的成功操作不能因下一个窗口开启而被撤销。须复核两类弹窗、故障提示、同一工具重新打开后再次使用及迟到结果 |

## 继续核查宿主接收前的写入

来源加载失败和弹窗归属处理后，再用独立真实 IndexedDB 读写事务暂时占住 records，记录跨窗交接已经请求写入的时刻，关闭单纸工具再释放数据库。[arcDesk13 记录](../../.runtime/architecture-upgrade-20261213/bench/run-transfer-el1Dcn/run.json) 中仍从 4 个视图变成 5 个。[launchWorkspaceFile](../../src/app/workspaceFileWindow.ts) 的异步暂存和宿主 openWorkspace 之间没有复核。与前段同属取消链，具体等待点不同。普通打开、跨窗折序返回仍须用原服务。另经静态复查，修改来源期间若外部动作换走来源元数据，部分弹窗可能因缺配方消失却保留活动标记。该换源操作在宿主已拦截撤销后尚未在真实界面稳定复现。

## 2026-12-13 修复和复查

[参数入口](../../src/components/useParameterTools.tsx)给每次采用分配独立取消信号。[构造面板](../../src/components/TessellationPanel.tsx)在自管弹窗切换或卸载时同步撤销，来源编辑弹窗随来源和项目身份作废。加载失败用现有 AppDialog 展示中文提示和可展开详情，返回后参数保留。在 [宿主转交](../../src/app/workspaceFileWindow.ts)写入临时记录前和开窗前分别检查取消状态，若写入期间取消会删除该次临时记录，不再通知宿主。

| 实测 | 结果 |
|---|---|
| [原圆例](../../.runtime/architecture-upgrade-20261213/bench/run-source-panel-slycRj/run.json)、[单纸模型](../../.runtime/architecture-upgrade-20261213/bench/run-source-cancel-NfCg48/run.json) | 关闭后才允许来源请求返回。两个窗口均未产生副本，原圆例重新打开并采用时只新增一个标签 |
| [首次采用失败](../../.runtime/architecture-upgrade-20261213/bench/run-source-failure-BvoD02/failed-adopt.png)、[目标端读取失败](../../.runtime/architecture-upgrade-20261213/bench/run-source-read-VoTeIG/run.json) | 阻断真实来源模块请求。确认提示可见、操作重试成功。目标端重试后可重新打开原参数 |
| [交接写入延迟](../../.runtime/architecture-upgrade-20261213/bench/run-transfer-SeOhJO/run.json) | 取消前后均为 4 个视图，临时记录余量 0。重开同一工具再采用产生 1 份 19 条线的副本 |

取消约束持续至向宿主发出开窗指令。已经交给宿主的窗口不会被迟到的回调强行关闭。没有人为换掉运行中参数弹窗背后的原工程来声称通过换源测试。
