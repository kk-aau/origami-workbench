# ISSUE-20261213-24 · 平折线程结束与并行池释放

## 概况与发生记录

| 项目 | 记录 |
|---|---|
| 日期、版本与状态 | 2026-12-13，迁移版 0.13.53-tauri.124 后续开发树，主窗口资源分离期间复核。源码已修复，定向验证完成，未打包 |
| 输入 | 空白纸、真实平折结果、三线程池控制数组和替身 Worker。无用户工程 |
| 预期 | 每个任务只有一个终态。迟到消息不得重启线程。回调失败、通信异常和取消均结束任务并释放计时器、事件与子线程 |
| 实际 | 未识别的消息触发 `Cannot set properties of undefined (setting 'computationTimeMs')`。主线程已被终止但任务未得到结果。进度观察回调异常时没有统一收尾。池首个子线程在发送期间同步失败时，后两个线程仍启动 |

## 触发方式和前因后果

1. 把 Worker 替换为可记录发送、处理器和终止次数的测试实现，启动普通平折。发送 `{type:'unknown-shape'}`，旧实现把未知消息视为完成，先将任务标为已结束，再向不存在的结果写耗时。抛错后取消也无法结算。若在 `onSource` 中抛错，后续面数预算回调调用 0 次，线程未停。
2. 取消后保留原 Task 句柄、线程对象及已排队的处理器。旧代码中取消闭包仍能引用上一份预览、Worker 和回调。已清理的对象在特定宿主是否马上回收不能由此判定。
3. 启动三线程区域池，令第一个子线程的 `postMessage` 同步触发 `onmessageerror`。该池先被删除，启动循环仍继续运行。随后 `disposeAll()` 实测三者终止次数为 1、0、0。该同步重入由测试替身构造，未证明浏览器异步消息存在相同的到达时序。
4. 明确给预览设置 25 ms 时限，收到源图后重设为 100 ms，模拟先前已排队的定时器在第 30 ms 到达。旧回调会抢先中断任务。另测回调返回拒绝的 Promise、子线程终止抛错及保留取消句柄的情况。

## 对应文件与历史对比

| 资料 | 证据与关联 |
|---|---|
| [平折客户端](../../src/core/workerClient.ts) | 本次接手前 SHA256 为 `17918ae744b1dc6f136cc69d438a7ee9c5bc0450d02a9618910a3a85bf01d222` |
| [并行池协议](../../src/core/regionParallelProtocol.ts) | 原 SHA256 为 `34486a75f18ca78d47cd149e565ffc6fb80f63dd0acc7f24bfc13f4674a83250` |
| [主窗口与后台资源](ISSUE-20261213-23-workspace-resources.md) | 同一轮任务，主平折 Worker 与共享重叠预览的生命周期不同。不能用一端测试代替另一端 |
| [工程内存](ISSUE-20261123-06-gentleman-out-of-memory.md)、[选区进度](ISSUE-20261122-08-zoom-selection-progress.md) | 按“内存、迟到、取消、线程、Worker、并行”查索引、历史和测试。共用取消或引用释放问题，之前涉及保存及选区；不能据此认定历史内存峰值由本例引发 |
| [时限](../../tests/core/flatWorkerDeadline.test.ts)、[线程](../../tests/core/worker.test.ts)、[双面认证](../../tests/core/flatExactWorker.test.ts)、[并行](../../tests/core/regionParallel.test.ts) | 保护手动等待不限时、按需预览预算、停止后复制几何、单次通信快照、认证不丢失、硬件不可用时完整回退。既有测试会在取消后直接调用线程处理器，须同时保持对迟到消息安全 |

## 解决方法、验证和未完成事项

| 改动 | 保护边界 |
|---|---|
| [平折客户端](../../src/core/workerClient.ts)统一成功、异常、取消和超时的终态处理 | 只接受明确结果包。无几何时报告几何错误，已有几何时保留几何并报告层序错误。同步回调异常与活动任务期间的异步拒绝保留原错误文本。任务句柄只捕获可断开的停止引用，先停线程再复制取消时的几何。过期预算回调须匹配当前计时器，未添加默认时限 |
| [并行池协议](../../src/core/regionParallelProtocol.ts)在创建与发送后核对池实例 | 同一编号的旧池不能操作新池。释放前移除映射、唤醒等待者，用单一不捕获任务的函数替换线程上的事件处理器，逐个尝试终止所有线程。原并行故障回退、完整 CPU 检查和原子唤醒顺序保持 |

本机证据位于 `.runtime/architecture-upgrade-20261213/material/lifecycle/`。命令采用迁移版工具链与 `node node_modules/tsx/dist/cli.mjs --test --test-concurrency=2 --test-reporter=tap`。

| 验证 | 结果 |
|---|---|
| [新增专项](../../tests/core/flatWorkerLifecycle.test.ts) | 使用两份接手前文件的本机副本，仅调整相对引用。完全相同的六项测试改前 0/6，改后 6/6。覆盖无效消息、迟到通知、取消重入、同步与异步观察异常、定时器代次、池编号复用、部分清理失败。见 `before-final.tap`、`focused.tap` |
| 线程、时限、交付 | 上述专项与 worker、flatExactWorker、flatWorkerDeadline 共 33/33。取消后旧处理器仍可调用，不能再启动线程或覆盖结果 |
| 扩大复核 | 10 文件合计 95 项，94 通过、1 失败、0 跳过。包括实际多线程与 65,537 区域证书对照。唯一失败为 [8F 第 09 项](../../TUTORIAL_V21_PHASE8F_KNOWN_ISSUES.md) 的 [P37 对照](../../tests/core/concaveLayers.test.ts)，Rabbit Ear 的 `overlapBoundingBoxes` 抛出 `Cannot read properties of undefined (reading 'min')`。冻结版单独运行同一项同样失败，保留原断言。见 `final.files`、`final.tap` 和 `p37-before.tap` |
| 实际引用存活 | Node `--expose-gc --import tsx`，每版持续保留 20 个 Task 及其结果，10 次完成、10 次取消，预览和完成结果独立。8 次异步 GC 后，通过 WeakRef 仍可访问的 Worker 替身、上次预览、回调闭包标记分别由 20、20、20 降至 0、0、0。见 `gc.mjs`、`gc-final.log`。此实验不等同于 WebView2 工作集测量 |
| 类型与交付 | 两个改动模块和新测试按项目 TypeScript 配置检查，零诊断。未独立验收真实宿主关闭、浏览器 GC 或发行包 |

原 P37 的替代三角图对照问题仍未裁定。大工程驻留、其他文档缓存及实际桌面进程峰值需要独立测量，不能从本次替身试验推断。

## 关联对照复核

早期专项遇到的 P37 独立三角图问题已由[三角切分专项](ISSUE-20261213-27-p37-independent-triangulation.md)处理。相关文件在后续联合回归中未再出现该条错误。保留前文的失败记录。

2026-12-13 关联复核见[20261213-25 双面纸面请求与取消后的回调](ISSUE-20261213-25-surface-subscriptions.md)。

[2027-01-01 双端设计与预折](ISSUE-20270101-17-ori-web-workers.md) 和[2027-01-01 图像检测 CP](ISSUE-20270101-18-cp-image-worker.md) 分别处理主动停止和迟到结果。二者使用专用工作线程，未改平折计算池。
