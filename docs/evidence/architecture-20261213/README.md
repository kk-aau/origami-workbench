# 2026-12-13 本机复验说明

从 workbench-tauri 执行。测试使用本工程本地的工具和四个既有接触关系夹具。缺少夹具不能按 0 跳过报告。目录内没有使用者的原件、工作日志或正式应用数据。

| 文件 | 用途 |
|---|---|
| [architecture.json](architecture.json) | 冻结前后使用相同版本检查器，统计运行引用与可达文件 |
| [tested-files.txt](tested-files.txt) / [compared-files.txt](compared-files.txt) | 受影响测试文件，另列前后对照的失败相关文件 |
| [tests.json](tests.json) | 实测 TAP 的 SHA256、计数、同名失败及复跑差异。子批重跑不叠加到总体 |
| [desktop.json](desktop.json) | 隔离桌面与 Web 操作摘要，原始 run.json 或日志另列哈希 |
| [最终合计](performance-all.json) / [首批](performance.json) / [早期中间版本](performance-intermediate.json) | summary 按最小、中位、最大排列。数值单位为毫秒或字节。最终合计包含 confirmM 与 repeatM，首批不可重复加入 |
| [changes.json](changes.json) / [restore.json](restore.json) | 源码、脚本、测试及文档指纹和隔离还原演练。清单不为自身或引用自身校验值的文件生成循环摘要 |

## 执行命令

```powershell
. ./scripts/toolchain-env.ps1
npm.cmd run test:architecture
node node_modules/typescript/bin/tsc --noEmit --pretty false
$env:ZHEZHI_SUBDIVIDED_CONTACT_FIXTURE=(Resolve-Path -LiteralPath .runtime/2222-main/input.zcp).Path
$env:ZHEZHI_BADGE_CONTACT_FIXTURE=(Resolve-Path -LiteralPath .runtime/badge-next-root/input.zds).Path
$env:ZHEZHI_BADGE_TIMEOUT_FIXTURE=(Resolve-Path -LiteralPath .runtime/badge35-perf-ui/desktop-current.zds).Path
$env:ZHEZHI_HAT_CONTACT_FIXTURE=(Resolve-Path -LiteralPath .runtime/hat-dec02-f38/hat.zds).Path
$files = @(Get-Content -Encoding UTF8 -LiteralPath 'docs/evidence/architecture-20261213/tested-files.txt')
$tsx = (Resolve-Path -LiteralPath 'node_modules/tsx/dist/cli.mjs').Path
$failedBatches = @()
for ($offset = 0; $offset -lt $files.Count; $offset += 425) {
    $last = [Math]::Min($offset + 424, $files.Count - 1)
    $batch = $files[$offset..$last]
    node $tsx --test --test-reporter=tap --test-concurrency=3 $batch
    if ($LASTEXITCODE -ne 0) { $failedBatches += $offset }
}
if ($failedBatches.Count) { throw "失败批次起点 $failedBatches" }
```

本机以 [任务目录](../../../.runtime/architecture-upgrade-20261213/) 保存原始证据。各批为 rc14-p0、rc14-p1、rc14-p2，第二批完整重跑为 rc14-retest-p1。refold-before1 至 3 及 refold-after1 至 3 单独核对 6 个用例。故障注入阻断真实请求，恢复后放行真实模块及计算。桌面和网页的生产前端分别通过 Vite 默认模式及 web 模式编译到项目内专用目录，未改写正式程序。

## 操作证据

- [节点连接](flow-connect.png)、[引导编辑](guide-points.png)、[正式目标](learn-target.png)、[作者录制审阅](commands-review.png)、[参数失败恢复](recover-parameters.png)、[CP 回写](restored-cp.png)均来自实际窗口的独立样本。
- 时间测量使用 [measure.cjs](../../../.runtime/architecture-upgrade-20261213/bench/measure.cjs)。通过真实新建按钮的可信 click 记录起点，在新 WebView 找到有非零边长的纸边。该时刻代表可见几何已经就绪，不表示用户已经看见屏幕硬件输出。首笔含自动化输入间隔，回收后堆为单个 WebView 的 JS 指标。
- 复验脚本 [操作场景](../../../.runtime/architecture-upgrade-20261213/bench/cases.cjs)、[旧图迁移](../../../.runtime/architecture-upgrade-20261213/bench/migrate-cases.cjs)、[暂存取消](../../../.runtime/architecture-upgrade-20261213/bench/transfer-cases.cjs)、[命令与录制](../../../.runtime/architecture-upgrade-20261213/commands/ui/cases.cjs)。保留失败样本与重测结果，见[报告](../../软件架构整改与桌面复验-20261213.md)。
