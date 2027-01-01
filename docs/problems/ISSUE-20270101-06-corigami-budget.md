# ISSUE-20270101-06 · COrigami 无时限布局抛出异常、无步数上限的搜索提前停止

## 概况与发生记录

| 字段 | 记录 |
|---|---|
| 发现、建档、最后更新 | 2027-01-01，迁移版 0.13.53 开发源码，Windows，Node 24.16.0，Pyodide 0.28.0 |
| 范围 | 对接 [COrigami 6d59e2a1](https://github.com/google-deepmind/origami-design/tree/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d) 时发现。两处对 `None` 的解释不同，分别复核 |
| 状态与交付 | 源码修复。真实布局和迭代控制对照通过。未打包、未发布 |

| 日期与版本 | 前置条件与动作 | 实际结果 |
|---|---|---|
| 2027-01-01，上游原文件 | 三枝树和四枝树，手选 `pack`，布局总时限和逐轮时限都传 `None` | 两例均为 `TypeError: unsupported type for timedelta seconds component: NoneType`，未进入基形构造 |
| 同日，上游原文件 | 内置铰链求解器传 `max_steps=None`，以可控回调在第 1,000,001 步返回首个结果 | 第 1,000,000 步后迭代结束，无输出。此项是求解循环边界试验，未用真实几何跑百万步 |

## 触发方式和结果

1. 取 [test_engine.py](../../tests/corigami/test_engine.py) 的 `star(3,3,3)` 和 `star(1,1,1,1)`。根点为 (100,100)，其余点依次为 (100,10)、(10,180)、(190,180)，四枝时再接 (220,40)。各点 Z 为 0，各枝宽 1，全部直接连接根点。传 `strategy="pack"`、空操作列表。
2. 使用相同的 [engine.py](../../public/corigami/engine.py)、`bootstrap.py` 和求解依赖，分别在两个全新的 Pyodide 实例内运行。对照组只在内存中将以下两个文件换回已核对摘要的原件。期望没有额外预算时正常求解，实测原版在时间转换处失败。
3. 单独调用 `Solver.iter_solutions`，使用内置分支、未耗尽的搜索前沿、初始计数 0、空结果列表、不删除中心线。测试替身的 `step(i)` 在 `i < 1000000` 时返回未完成，`i == 1000000` 时加入一个标记并返回完成。比较 `max_steps=None` 和显式 3。该标记只验证迭代控制，不进产品结果。

## 对应文件与前因后果

下表摘要与 [source-lock.json](../../vendor/corigami/source-lock.json) 已逐项核对。厂商源目录相对 `vendor/corigami/src/bp_pipeline/`，本次均为新引入文件。

| 位置与修改前 SHA256 | 原因、后果和修改 |
|---|---|
| [pipeline.py](../../vendor/corigami/src/bp_pipeline/pipeline.py) 的 `_run_packing_sweep_pass`，`a9904cdd4aa6267670ce26c2adb38a0b8f7e3af82d98dbb9fa65cdb62bd4a3eb` | `PackingTaskConfig.sweep_timeout_seconds` 可为空，原版直接用它构造 `datetime.timedelta`，在进入协作式计时器前就抛错。修后只有数值才构造时长，空值直接交给 `cooperative_timeout(None)` |
| [solving/hinges.py](../../vendor/corigami/src/bp_pipeline/solving/hinges.py) 的 `Solver.iter_solutions`，`cf29bb6afce9f727c4f4343ca5c8d7b1be10e3de1be0fbb998e18cb28aa4ced3` | 原版将空步数替换成 1,000,000。循环走完时前沿可能仍有候选，调用方拿不到后续解。修后空值用 `itertools.count(start_step)`，显式限制仍走原有 `range`。保留逐步检查、产出已有解和 `is_done` 退出 |

## 与历史问题对比

查阅问题索引、[大工程精确平折与显示验证](../大工程精确平折与显示验证-20261027.md)、`flatWorkerDeadline`、`flatWorkerLifecycle` 和上游默认配置，检索“超时”“手动”“预算”“百万步”、`sweep_timeout_seconds` 和 `max_steps`。

| 资料 | 关系及回归 |
|---|---|
| [20261213-24 线程结束与并行池释放](ISSUE-20261213-24-flat-worker-lifecycle.md) | 同样要求手动完整计算可取消，有限预览预算有效。旧案在客户端终态处理，本次在 Python 参数转换和计数循环。旧时限及生命周期共 12 项复跑通过 |
| [20270101-04 WASM 启动](ISSUE-20270101-04-corigami-runtime.md) | 上游阶段不同。进入布局前编译失败须报错，不能用统一超时处理启动失败和有效搜索 |
| [20270101-05 空基形与纸边](ISSUE-20270101-05-corigami-mesh.md) | 四枝样本同时用于布局和产物验收。布局能运行以后，仍需独立核对实际山谷和面区 |

## 解决方法和保护边界

工坊主动请求无时限布局，并向内置求解器传 `max_steps=None` 和 `max_time_limit=math.inf`。保留 [timeout.py](../../vendor/corigami/src/bp_pipeline/timeout.py) 的父级截止时间和上游显式数值限制。原固定百万步常量的选取依据待确认。未删除其他调用路径的默认值，未更改预览或手动停止机制。布局策略、候选选择和结果数量仍有业务约束，候选失败不能据此断言所有可能布局不可行。

## 验证与交付

本机证据相对 `.runtime/corigami-design-0101/`。

| 验证 | 结果与证据 |
|---|---|
| 两份真实输入 | 原版均抛上述类型错误。修后三枝 6 格、12 面、30 边；四枝 2 格，经半格求解得 12 面、26 边。见 `runtime/budget-probe.json`，原输入取 `solver/star-pack.json` 和 `solver/eq1111-pack.json` 的 `payload` |
| 迭代与父级保护 | 修后无限步数到 1,000,001 步取得标记。两版显式 3 步均只运行 3 步。外层 90 秒与内层 `None` 的嵌套测试两版都复用父级计时器。见同一探针 |
| 针对性回归 | Pyodide 运行 `test_engine.EngineTest` 6 项通过，涵盖不同骨架、两类布局、空基形、双分叉、稳定枝键与无效恢复参数。见 `runtime/engine-probe-6.json`。历史时限和线程回归见 `runtime/history.tap` |
| 取消与重试 | Edge 的 `node --test tests/corigami/worker.mjs` 通过，覆盖首次加载取消和失败后再计算。`runtime/worker-actual.tap` |

## 未完成事项与再次触发时的排查方向

没有证据证明某份真实骨架需要百万步后才有解。上述对照只确认空预算不会在指定两处被错误解释。若再次提前结束，记录具体求解器、显式参数、父级计时器、前沿是否耗尽、已产出候选和停止来源。此专项未做百万步实物模型性能比较、整机界面或最终包验收。

## 2027-01-01 追加 · 口袋层移分支把求解时限截为 20 秒

| 字段 | 本次记录 |
|---|---|
| 发生版本和状态 | 迁移版 0.13.53 调参开发，固定上游 6d59e2a1。实参截断已复现，已修复并通过开发验收，未发行。上文两项历史记录保留 |
| 输入和操作 | 使用 [test_engine.py](../../tests/corigami/test_engine.py) 的 `star(3,3,3)`，第三条枝宽设为 2，自动策略、无整形，开启 `packing.use_level_shifter`。依次省略 `solver.max_time_limit`、指定 4.5 秒和 37.5 秒，取最终 `solved.config.max_time_limit` 比对 |
| 预期／实际 | 期望调用者未设限时持续等待，设限时用指定值。旧分支实际收到 20、4.5、20 秒。夹具均在限制内求出结果，没有发生超时异常。已证实配置被改写，未复现耗时超过 20 秒的真实失败工程 |
| 修改前依据 | `.runtime/corigami-tuning-0101/solver/ls-original.json`。上游 [solving/level_shifters.py](../../vendor/corigami/src/bp_pipeline/solving/level_shifters.py) 修改前 SHA256 为 `0769724D31E1A2D709A1D6F89096917F5B89281D450C26FD4AC8C5A531BCF8FD`，其余文件记录见同一清单 |
| 排查与历史关联 | 查阅本档前两次预算问题、[09 回放](ISSUE-20270101-09-corigami-shaping.md)、上游函数说明和测试，检索 `ls_time_limit`、`max_time_limit`、`20.0`。同属求解预算，但发生于层移专用配置覆盖，区别于空时长转换及步数计数器。与 [11 高级参数](ISSUE-20270101-11-corigami-options.md) 的时限传递、[12 配纸](ISSUE-20270101-12-corigami-measure.md) 的实际层移共用真实输入路径 |

### 原因与保护边界

`solve_with_pocket_level_shifters` 在覆盖铰链设置时另算 `min(float(solver_config.max_time_limit or 20.0), 20.0)`。原注释明确限制这一分支的搜索时间，20 秒的选值依据待确认。该覆盖会把工坊默认传入的无穷大及用户指定的更长时限都截短。现在沿用调用者给出的求解时限，保留已有父级计时、手动停止以及层移的铰链、中心折痕和最终平折检查。层移的牺牲褶与脊线预赋型仍要求关闭骨架引导并允许对称铰链错位，拒绝冲突参数。

修订说明见 [UPSTREAM.md](../../vendor/corigami/UPSTREAM.md)，来源核对见 [source-lock.json](../../vendor/corigami/source-lock.json)。本轮离线引擎与修订后的源文件对应。用户显式设置的布局、求解和整形时限分别生效，界面取消过期试算的等待间隔见 [10 试算](ISSUE-20270101-10-corigami-preview.md)。

### 修改前后实测与未完成事项

证据相对 `.runtime/corigami-tuning-0101/`。本机 `solver/ls-compare.py` 逐次记录真实配置及基形 JSON 排序后摘要。以下三组各运行前后两个版本。

| 请求 | 修前实际秒数 | 修后实际秒数 | 几何和检查结果 |
|---|---|---|---|
| 省略 | 20 | 无穷大 | 10 格、46 面、95 边、4 区、1 处层移预留，全局检查通过 |
| 4.5 秒 | 4.5 | 4.5 | 同上，保留较短显式限制 |
| 37.5 秒 | 20 | 37.5 | 同上，不再截短 |

- `solver/ls-before.log` 和 `solver/ls-after.log` 六次基形摘要均为 `a2d95878fcdce057547df2350548ed3afa5a1dc59f5905702a0a948a6320aa91`。这里只比较生效配置与结果，不推断总体提速。
- [test_tuning_engine.py](../../tests/corigami/test_tuning_engine.py) 的 `test_pocket_level_shifter_reports_actual_hinges_and_rejects_conflicts` 覆盖三种时限、恢复重放、冲突拒绝及关闭 L 形后另一路布局。合并 `py-c.log` 46/46，`worker-c.log` 2/2，取消后可重算。原百万步控制探针沿用上文旧证据，本轮未重跑该探针。
- Web `web-c-suite-material.log` 与桌面 `native-qa/run-Mj47Uj/restart/summary.json` 核对宽枝、实际层移及恢复。三组时限值来自求解器探针。若再次提前停止，优先记录请求配置、父级截止时间、最终实际配置、停止来源与候选诊断。
