# 20261213-23 · 主窗口与后台任务资源

| 项目 | 记录 |
|---|---|
| 触发 | 2026-12-13，迁移版 0.13.53-tauri.124 后续开发树。用户要求拆分入口职责、优化后台资源和按需加载。当前 App.tsx 2,737 行，独立构建的 App JS 分块约 1,992 kB。不能用安装体积推算首屏性能 |
| 复核方法 | 以 .runtime/gesture-overhaul-20261213/desk28 与 web14 为同轮前端基准。对照入口加载、命令首次调用和重复使用、取消后迟到消息与关闭恢复。代码备份定位见 [架构记录](ISSUE-20261213-19-architecture-check.md) |
| 历史 | [首次加载异常](ISSUE-20261201-05-entry-failures.md) 要求加载失败可见且能再试。[工程内存](ISSUE-20261123-06-gentleman-out-of-memory.md) 和 [首次建库](ISSUE-20261123-10-library-memory-peak.md) 含真实大文档分配及调用链，需保留已有增量存储和弱引用。不能把脚本引用数量作为内存泄漏证据。[PDF 预览](ISSUE-20261121-01-pdf-preview.md) 已有预读和缓存保护，不得在隐藏时破坏用户工作 |
| 边界 | 手动完整计算不限时并可停止。保持原有真实材料、认证、文档保存与离线计算能力，禁止为加速跳过业务校验。性能数字限定到具体夹具和环境 |

## 继续核查首屏加载

交错各启动五次的[中间结果](../../.runtime/architecture-upgrade-20261213/timings.json)中，desk28 到 arcDesk10 空白折痕视图请求的脚本文件字节从 5,096,979 降至 4,634,821，但请求数由 19 增至 32，不能据此声称启动已更快。静态依赖复核发现，弹窗虽已拆开，参数反查和采用入口仍让空白文档拉入单独可达的 45 份实现。现有[真实来源测试](../../tests/app/parameterSources.test.ts)对 27 个入口逐一验证了去掉来源元数据后不能回读。可在没有来源元数据的文档上延后载入，必须保留所有实际采用校验、失败可重试、[来源变动保护](ISSUE-20261213-39-parameter-window-history.md)和[独立 CP 打开](ISSUE-20261213-36-parameter-cp-transfer.md)。

## 启动对照与迁移读取

[五轮交错测试](../../.runtime/architecture-upgrade-20261213/timings-final.json)中，独立工作区的 assets 脚本从 5,096,979 减至 4,066,559 字节，但点击到测试程序定位画布的中位数从 733 增至 835 毫秒。此方法含 120 毫秒轮询和自动化开销。改用同一 WebView 的首个实测点击和新窗口实际纸边渲染帧，区分脚本与主机耗时。[采样](../../.runtime/architecture-upgrade-20261213/bench/run-load-eW2eOU/run.json)显示，标题栏单独载入了 1,921,024 字节脚本，包含启动脚本。通过静态依赖复核，main → storageSettings → browserPreferenceMigration 引入了仅迁移绘图所需的 217 个模块，普通设置和空目录也会读入。该前置加载会影响外窗和独立编辑器，尚未证明它是 102 毫秒差异的原因。

[保存目录](../PDF首页与保存目录-20261013.md)记录宿主目录迁移，和这里读取浏览器旧值的操作不同。[旧值合并测试](../../tests/app/browserPreferenceMigration.test.ts)已明确要求普通设置不能扫描已有画稿，实际绘图必须保持完整校验、来源不变、合并与并发写保护。后续复验包括首次设置、旧文档、冲突、故障重试，以及多窗口和桌面启动时间，全程独立数据。

## 2026-12-13 处理及验证

| 路径 | 结果 |
|---|---|
| 工作区 | [构造状态](../../src/app/useConstructionWorkspace.ts)、[参数工具](../../src/components/useParameterTools.tsx)、[外观同步](ISSUE-20261213-34-workspace-theme-sync.md)、共用编辑命令从 App 抽出。App 从 2,737 行变为 2,267 行，仍负责工作区切换、存盘协调及界面装配 |
| 参数 | [29 个异步工具](../../src/components/parameterDialogs.ts)保留加载、关闭、错误与重试。一个请求状态选择实际工具。空白作品按需加载来源验证，已有来源的作品仍逐项检查。[取消](../../.runtime/architecture-upgrade-20261213/bench/run-cancel-gejwdJ/run.json)、[重试](../../.runtime/architecture-upgrade-20261213/bench/run-retry-fSngRM/run.json)、[提交和取消](ISSUE-20261213-41-source-adoption-session.md)通过 |
| 启动 | [普通偏好入口](../../src/app/browserPreferenceMigration.ts)共用[存储键](../../src/app/diagramLibraryKeys.ts)，需要读取绘图库时再加载[完整迁移](../../src/app/browserDrawingMigration.ts)。无法确认键清单时仍做全量校验。[真实宿主注入首次加载失败](../../.runtime/architecture-upgrade-20261213/bench/run-migrate-AoEzLG/run.json)后旧源完整，用户重试可恢复真实工程的 4 条与 5 条线，再开不重复。混合写入计数见[计数修正](ISSUE-20261213-42-migration-count.md) |
| 资源 | [平折线程](ISSUE-20261213-24-flat-worker-lifecycle.md)收回回调与池成员。[双面订阅](ISSUE-20261213-25-surface-subscriptions.md)共享一次在途计算。[镶嵌重算](ISSUE-20261213-37-tessellation-busy-retry.md)保留一个输入快照 |

[补测](../../.runtime/architecture-upgrade-20261213/timings-frame.json)按原版、窗口修正版、延迟迁移版轮换，各 9 个新配置，实际点击到首帧存在有尺寸纸边的中位数分别为 675、655、636 毫秒。脚本数量 19、25、30，标题栏脚本含初始文件分别为 1,982,445、1,921,024、671,654 字节。先前含 120 毫秒轮询的变慢在此方法中未复现，不能用这两组数字证明固定加速比例。未测试旧硬盘、弱设备或安装包体积。
