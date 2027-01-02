# ISSUE-20270101-04 · COrigami 的 WASM 实例化失败后一直等待

## 概况与发生记录

| 字段 | 记录 |
|---|---|
| 发现、建档、最后更新 | 2027-01-01，Windows，迁移版 0.13.53 开发源码，Edge 159.0.4402.78 |
| 发现方式 | 离线运行时接入试验。使用本机临时服务和真实经典 Worker，无用户工程 |
| 状态 | 已复现并修复，独立探针、业务 Worker 和宿主响应头专项通过。未打包或发布 |

| 日期与版本 | 输入与动作 | 实际结果 |
|---|---|---|
| 2027-01-01，Pyodide 0.28.0 原始加载器 | Worker 响应头仅有 `script-src 'self'`，用本地 `indexURL` 调用 `loadPyodide` | 编译被拒。控制台出现 `wasm instantiation failed!`，探针等到 18,009 ms 仍没有成功或失败消息 |
| 同日，修订加载器 | 保持受限策略，另测允许编译但响应内容为 `corrupt` | 两次均向调用方返回 `CompileError`，不再悬挂 |

## 触发方式和结果

1. 从同源 HTTP 服务按需启动独立 Worker。在原版加载器中依次执行 `importScripts(indexURL + 'pyodide.js')` 和 `await loadPyodide({indexURL})`。控制组只在此 Worker 的策略中增加 `'wasm-unsafe-eval'`。
2. 预期成功进入 Python 环境，或明确报告加载失败。受限组的完整异常为 `CompileError: WebAssembly.instantiateStreaming(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self'".` 原版只打印异常。控制组成功，说明运行文件本身可用。
3. 失败发生在导入求解代码前，不涉及特定骨架、折叠几何或保存。18 秒仅为原始诊断的观察窗口。新探针有独立测试时限，业务计算继续支持手动取消。

## 对应文件与前因后果

| 文件 | 证据 |
|---|---|
| [重建脚本](../../scripts/corigami-runtime.py) 的 `local_loader`、[依赖锁](../../scripts/corigami-runtime.lock.json) | 原始 `pyodide.js` SHA256 为 `564b1acbfeb07eda9ba849ee0a0ed1eb8587aab62d9f18082ed905ed36432384`。新增本地副本和改后摘要见锁文件 `runtime` |
| [宿主静态服务](../../src-tauri/src/backend/server.rs) | 修改前 SHA256 为 `92c831fd1d9eb0e1be167c7be207ab4bd4d2432d08fce681711ff9002c9e27da`，原策略禁止页面和 Worker 动态编译 |
| [业务 Worker](../../public/corigami/worker.js) 的 `boot`、[运行时探针](../../scripts/corigami-runtime.test.mjs)、[业务测试](../../tests/corigami/worker.mjs) | 本次新增。基线和原件比对在本机 `.runtime/corigami-design-0101/` 的 `baseline.json`、`host/before.json`、`runtime/original.json` |

原始 `getInstantiateWasmFunc` 捕获编译或实例化异常后只写警告。成功回调不会执行，外层等待模块初始化的 Promise 也未拒绝，因而拿不到终态。只调通正常加载仍会遗漏损坏文件的失败路径。

## 与历史问题对比

检索了问题索引、历史说明、宿主及 Worker 测试中的 `Pyodide`、`wasm-unsafe-eval`、`WebAssembly.instantiateStreaming`、挂起、线程释放和手动时限。

| 资料 | 关系与回归 |
|---|---|
| [20261213-24 平折线程结束与并行池释放](ISSUE-20261213-24-flat-worker-lifecycle.md) | 同样需要异常可见、任务有终态。旧案涉及平折客户端和并行池，本案发生在 Pyodide 初始化内部。旧线程生命周期 6 项、时限 6 项均复跑通过 |
| [20270101-06 无时限参数](ISSUE-20270101-06-corigami-budget.md) | 运行时启动成功后才有求解预算问题。求解正常推进时不设默认截止时间，初始化失败则应立即报错 |
| [20270101-05 网格问题](ISSUE-20270101-05-corigami-mesh.md) | 下游输入输出检查。成功启动无法证明已得到有效基形 |

## 解决方法和保护边界

宿主仅对真实且路径完全匹配的 `/corigami/worker.js` 设置 `script-src 'self' 'wasm-unsafe-eval'`、`connect-src 'self'`，禁止子 Worker。WASM 返回 `application/wasm`。主页面保持原策略，未开放通用 `unsafe-eval`。加载器将实例化错误传给外层 Promise，并将回退地址限定到本地运行目录。业务 Worker 预先编译最小模块，权限不足时报告“无法启动本地计算环境，请检查此窗口的 WebAssembly 权限。”，其余加载异常仍按 `loading` 阶段返回。

## 验证与交付

下列临时文件均相对 `.runtime/corigami-design-0101/`。本次为运行时和宿主专项，不涉及 TypeScript 业务模型修改。

| 验证 | 结论与证据 |
|---|---|
| `node --test scripts/corigami-runtime.test.mjs` | Edge 探针受限策略 125 ms、损坏 WASM 144 ms 均返回编译错误。正常启动 2,520 ms，启动前无运行资产请求，启动后恰好读取 12 项本地文件，图算法、数值运算、XML 和类型模型均通过。无外发请求。原版 `runtime/edge.json`，修后 `runtime/edge-test.tap` |
| `node --test tests/corigami/worker.mjs` | 取消首次加载、重新计算、不同自绘树、多种整形和失败后重试通过。`runtime/worker-actual.tap` |
| 宿主测试 `corigami_wasm_is_limited_to_the_offline_worker` | 通过，覆盖 MIME、不同路径写法、查询串与缺失入口。见 `host/combined-rust.txt` |
| 完整性与旧保护 | 从空缓存重建、离线恢复、坏缓存拒绝覆盖均符合预期。`runtime/rebuild.json`、`runtime/history.tap`。许可与复核步骤见[运行时说明](../../vendor/corigami/runtime-licenses/README.md) |

## 未完成事项与再次触发时的排查方向

本档未用最终桌面包或保存重开流程验收。复发时先区分未进入 `prepare` 的加载错误和已进入求解的正常耗时，核对 Worker 响应头、WASM MIME 及文件 SHA256。升级加载器须重查上游异常处理和回退地址并重跑受限、损坏、正常三组对照。

[2027-01-01 图像检测 CP](ISSUE-20270101-18-cp-image-worker.md) 的本地 WebAssembly 权限仅对图像专用工作线程的正确脚本响应开放。
