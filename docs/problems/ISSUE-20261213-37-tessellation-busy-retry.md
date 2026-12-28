# 20261213-37 · 已有预览时手动镶嵌重算因限流静默退出

2026-12-26 [返回旧参数后错误滞留](ISSUE-20261226-01-tessellation-create.md)发生在已有匹配结果、没有发送新请求的路径，区别于本条的并发限流。

| 项目 | 记录 |
|---|---|
| 环境及复现 | 2026-12-13，迁移版 0.13.53-tauri.124 开发树。Tauri 隔离数据，WebView2，arcDesk6。真实镶嵌设计完成单元扭转，参数不变，点“重新计算”。仅为首个请求注入 HTTP 429，后续请求放行到本地后端 |
| 预期和实际 | 运行中的请求可取消，服务恢复后当前任务应按输入重试。窗口回到可操作但只有 [一次 429](../../.runtime/architecture-upgrade-20261213/bench/run-limit-H45Rus/run.json)，无重试或错误。另一次[主动停止再点重算](../../.runtime/architecture-upgrade-20261213/bench/run-late-a3zriS/run.json)得到 429、200，说明后端可用 |
| 原因 | 旧 [App.tsx](../../.runtime/architecture-upgrade-20261213/before/src/App.tsx) 第 1785、1790 行和拆分后的 [构造状态](../../src/app/useConstructionWorkspace.ts) 均清除本次尝试后交自动预览调度，已有同参数结果会阻止新请求。仅在变参路径检查会漏掉 |
| 历史核查 | [入口和资源](ISSUE-20261213-23-workspace-resources.md) 里的分块导入失败有单独“重试”，此处是已经载入的计算请求。[续算认证](ISSUE-20261213-33-tess-continuation-certificate.md) 处于生成之后。现有 apiWhenIdle 用于其他限时分析并校验错误文字，不能给手动重算附上默认总时限。不得降低完整计算的证明要求 |
| 验收 | 已有结果同参数重试、等待中停止、变参只发新任务、一次快照、释放监听、正常计算失败有明示 |

## 同参数非限流失败

[arcDesk7 失败请求](../../.runtime/architecture-upgrade-20261213/bench/run-failure-cwV4G7/run.json) 注入 422 后，画布状态只提示“参数需调整”，下面仍在展示旧候选两项通过和采用按钮。候选区先匹配有同参数结果，错误分支不显示。应保留旧图以便比较，报告本次错误，停止把旧结果标为本次可采用，直至下次实际计算成功。

## 2026-12-13 修复及回归

[构造状态](../../src/app/useConstructionWorkspace.ts)在原请求内处理 429。[快照与等待](../../src/app/tessellationRequest.ts)保留一次完整参数副本，仅在发给服务的视图去掉界面字段。等待 300 毫秒可中止，换参或停止时撤掉计时与监听。普通失败在 [TessellationPanel](../../src/components/TessellationPanel.tsx)提示本次错误，保留旧图参考，重新计算成功才允许采用。未为手动计算添加总时限。

| 隔离桌面场景 | 结果 |
|---|---|
| [同参数重算](../../.runtime/architecture-upgrade-20261213/bench/run-limit-bfM825/run.json) | 首个 429 后再次发送相同参数，真实服务返回 200 |
| [切换参数](../../.runtime/architecture-upgrade-20261213/bench/run-switch-ZDxtmc/run.json) | 36° 请求受限后改为 42°，仅新角度再次送出 |
| [等待中停止](../../.runtime/architecture-upgrade-20261213/bench/run-late-oeU30e/run.json) | 停止后无后台重试，再次主动重算成功 |
| [422](../../.runtime/architecture-upgrade-20261213/bench/run-failure-xVs8WY/run.json) | 显示失败并禁用采用，重新计算成功后可用 |

故障仅通过请求拦截注入指定错误状态，恢复后走真实后端。[单测](../../tests/app/tessellationRequest.test.ts)补充参数隔离与监听释放。不将该测试视作长时限流压力测试。

2026-12-13 关联复核见[20261213-41 来源校验期间关闭原圆例仍产生作品](ISSUE-20261213-41-source-adoption-session.md)。


## 2026-12-26 · 镶嵌设计后续

缓存回到 A 不发请求时也需要清除 B 的报错。原先 429 可取消重试策略仍保留。 见 [20261226-03](ISSUE-20261226-03-pattern-studio.md)。

2026-12-26 关联[风筝编织实时调参](ISSUE-20261226-13-pattern-motion.md)。此次间断主要来自高频请求中断及旧画面卸载，复用已有重试、取消和新旧结果隔离。临时画面不获得层序证书。
