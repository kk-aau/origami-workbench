# 20261213-02 · 密集 CP 平移开销与前端渲染架构

**2026-12-13 复核。迁移版 0.13.53-tauri.124 开发源码已实现按需平移预览，网页对照通过。未打包。**

以下先保留架构调查与临时试验的原始结果。后续开发保留 Tauri、WebView2、React 与 SVG，在折序 CP 对照区分开处理视口变化和静态图形更新。最终实测见文末。

## 桌面宿主和绘图方式

| 层次 | Ori Studio | 折纸工坊 |
|---|---|---|
| Windows 桌面 | [官方仓库的应用结构](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/README.md#L146-L151) 明确使用 Tauri 2 和 React + Vite。[桌面入口](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/tauri/src-tauri/src/lib.rs#L300) 使用默认 Tauri 构建器，[Windows 对应 Edge WebView2](https://v2.tauri.app/reference/webview-versions/#webview2-windows) | [Cargo 清单](../../src-tauri/Cargo.toml) 与 [React 入口](../../src/main.tsx) 采用相同的桌面框架、Windows WebView 和界面框架 |
| 交互 CP | [渲染器](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/web/src/cp-workspace/renderer/reglRenderer.ts#L114-L124) 通过 regl 绘制。[能力要求](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/web/src/cp-workspace/renderer/webglSupport.ts#L1-L12) 是 WebGL 1 加实例化扩展。视图数据通过 [外部订阅](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/web/src/cp-workspace/cpOverlayViewStore.ts#L21-L28) 更新小型叠加组件 | [折痕编辑](../../src/components/CreaseCanvas.tsx) 第 196 行在自动模式、没有贴片装饰及 GPU 故障时，达到 [2,000 段阈值](../../src/components/creaseGpuRenderer.ts) 可启用 WebGL2。折序的 [CP 对照区](../../src/components/DiagramCPInteractive.tsx) 主要是 SVG |
| 折叠图形 | [后台线程](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/web/src/fold/canvas/render.worker.ts#L19-L36) 复用几何，向画布返回位图。[显示端](https://github.com/zacharyfmarion/ori-studio/blob/8fd41681a8de978ec9d39160e66401948f0c85ad/apps/web/src/fold/canvas/useFoldPaperRenderer.ts#L35-L57) 同步对应的命中数据 | [折序主图](../../src/components/DiagramDrawingCanvas.tsx) 已有按帧更新的视口预览，和 CP 对照区是两个组件。本轮数据只属于后者 |

上游依据为 Ori Studio 官方仓库提交 `8fd41681a8de978ec9d39160e66401948f0c85ad`。没有在本机对 Ori Studio 跑性能对照。网页端使用访问者自己的浏览器。

## 触发方式、预期与实际结果

2026-12-13，检查“是否需要更换前端渲染框架”时，在 Windows 无界面 Edge 159.0.4402.55、1600 × 960、DPR 1 的隔离浏览器上下文中评估。同一次 Vite 对照构建的 99 个 JS 文件与当前 `build/web/assets` 同名文件逐一核对，SHA256 全部一致。

1. 新建空白工程，进入折序绘图，从[阶段 8F 夹具](../../.runtime/tutorial-v21-phase8f/bench/)导入 `miura`、`medium`、`large` 三个 `.diagram.json`。
2. 打开左右对照，在操作前 CP 的 679 × 474.5 视口以适合画布的初始比例移动鼠标，再用中键平移。每档两次独立打开，交换操作顺序。每种操作每轮先热身 8 次，再测 42 次。只统计可信鼠标输入。
3. 预期视口平移保持图形内容、命中与原工程不变，开销尽量少受静态线条数量影响。实际在大图上平移出现明显长帧。未出现业务报错。

| 线段数 | SVG 子元素 | 悬停 P95 | 平移 P95 | 平移帧间隔 P95 |
|---:|---:|---:|---:|---:|
| 97 | 740 | 6.5 ms | 5.2 ms | 5.7 ms |
| 1,012 | 7,618 | 5.8 ms | 7.6 ms | 5.7 ms |
| 4,900 | 36,805 | 6.9 ms | 52.6 ms | 66.7 ms |

悬停和平移的延迟口径均为 `pointermove.timeStamp` 到下一次 `requestAnimationFrame` 回调。帧间隔另由连续回调采集。回调发生在绘制前，测量不含物理显示器呈现延迟。使用自动化输入节奏，不能换算为实际桌面帧率。

## 原因与历史关联

[DiagramCPInteractive.tsx](../../src/components/DiagramCPInteractive.tsx) 第 302 行在每次平移时调用 `setCamera`。虽然几何预处理已有缓存，组件仍会遍历面、边和顶点创建元素。每轮 42 次移动，在对应 SVG 内观测到 42 次 `viewBox` 更新，未增删子节点。大图平移同时承受脚本处理和 SVG 视口变化后的浏览器绘制成本。现有证据不足以把脚本时间全部归给 React，也不能将所有其余开销归给 GPU。

| 检索过的历史资料 | 关联和本次复核 |
|---|---|
| [8C 密集 CP 悬停](ISSUE-20261209-04-semantic-picking.md) 与 [8F 大 CP 测量](../../TUTORIAL_V21_PHASE8F_REPORT.md) | 共享 SVG 表面。历史修复将悬停反馈放到独立层，本次原版悬停仍快。中键平移改变整个视口，测量动作不同 |
| [软件架构审查](../折纸工坊软件架构审查-20261213.md) | 组件行数和导入数量提供维护线索。本轮新增操作级数据，未发现换掉宿主的必要证据 |

## 试验与结果

三次独立对照均使用 4,900 段同一夹具。每次原版和试验版分别新开 3 个隔离上下文并交错运行，每组各测 126 个中键平移输入。两边保持 React 与 SVG，Vite 仅在内存中调整一个组件的临时构建，输出在独立目录。各行基线属于各自当轮对照。首个临时版本曾漏写 `viewBox` 高度，被位置断言拦截。修正后从头重跑，未将无效结果混入。

| 试验 | 原版 → 试验版的单输入平均脚本时间 | 原版 → 试验版的平移延迟 P95 | 帧间隔 P95 | 松手后的验证 |
|---|---:|---:|---:|---|
| 仅直接更新 SVG 视口，松手提交 React 状态 | 27.14 → 0.86 ms | 62.0 → 63.1 ms | 66.7 → 66.6 ms | 三次截图一致，慢帧仍在 |
| 平移整个图层，一直保留合成提示 | 28.14 → 0.14 ms | 55.9 → 5.6 ms | 66.8 → 5.7 ms | 存在 4,115 到 10,050 个 RGB 不同的像素，未采纳 |
| 仅拖动时移动图层，松手撤掉合成提示并提交相机 | 27.06 → 0.14 ms | **55.6 → 5.6 ms** | **66.7 → 5.6 ms** | 三次均与原版截图 322,525 个像素逐一匹配 |

最后一组拖动过程中仍会出现重采样。按住时的单帧对照有 116,045 / 321,846 个像素的 RGB 不同，平均每通道绝对差约 4 / 255。松手到下一次回调的三个样本分别为 67.8、33.3、34.0 ms，原版为 4.9、47.7、43.5 ms。每组第一轮还采集了按住状态截图，三个样本不足以评价松手延迟分布。拖动帧提速不能代表整个手势无卡顿。

各轮都核对了松手后的视口、屏幕变换、七个位置对应的 DOM 边或顶点，以及 Home 恢复。抽样位置没有覆盖全部几何命中或选择操作。拖动中与松手后的变换分量差均在 0.001 内。试验没有修改几何、选择或宿主代码。

## 建议与限制

先分离视口和静态场景更新，移动反馈、命中与教学覆盖层共用同一次视图变换。大型 CP 的线、点、填充可评估复用现有 WebGL2 批量绘制。文字、编辑控件、导出和兼容回退继续采用适合各自用途的路径。只有隔离后仍出现可归因于 WebView2 或 React 的性能或功能限制，才值得再做整套替换试验。

临时变体只验证了适合画布时的左右对照 CP，未处理放大后拖出视口的新内容、跨窗教学覆盖、缩放并发、复杂裁切、不同 DPI 与图形设备。尚未验证桌面 WebView2 实包、图像导出、折序主图或 Ori Studio 性能。未更改项目配置、打包或发布。

## 源码与证据

- [原始摘要](../../.runtime/render-review-20261213/initial.json) 中 `DiagramCPInteractive.tsx` 的 SHA256 为 `cf9bce2c1e489efc184e40dfeb8bfe81f75541ba84bf80919361fe5560d373ee`。实际改动仅限本地诊断材料、问题索引及关联记录。
- [基线采样](../../.runtime/render-review-20261213/motion.cjs) · [试验构建](../../.runtime/render-review-20261213/variant.mjs) · [对照脚本](../../.runtime/render-review-20261213/ab.cjs) · [汇总及截图比对](../../.runtime/render-review-20261213/summarize.cjs)
- [统计](../../.runtime/render-review-20261213/result.json) · [基线明细](../../.runtime/render-review-20261213/motion.json) · [视口更新](../../.runtime/render-review-20261213/ab.json) · [图层常驻](../../.runtime/render-review-20261213/ab-layer.json) · [按需合成](../../.runtime/render-review-20261213/ab-settle.json)
- [实际工作区](../../output/playwright/render-review-20261213/baseline.png) · [原版松手](../../output/playwright/render-review-20261213/last-control-0.png) · [试验拖动中](../../output/playwright/render-review-20261213/last-settle-1-held.png) · [试验松手](../../output/playwright/render-review-20261213/last-settle-1.png)


## 2026-12-13 联调时的松手停顿

| 触发条件 | 定位 |
|---|---|
| 同一张 4,900 段 CP，两个对照区。普通浏览器载入已合入拾取和教学入口的 web5，中键平移松手。 | 已隔离光标继承并避免无标签拖动的 React 再渲染。拖动九十五分位 4.6 / 5.0 毫秒，松手第二个帧回调却约 183 毫秒。跟踪发现在悬停反馈插入和移除时各触发约 64,670 个元素的样式重算。 |
| 历史关联 | 与上面的相机重绘不同。为了给[第一次对折](ISSUE-20261213-07-first-fold-guidance.md)的“下一步”腾地方，新增的 body:has 选择器也会因其他直接子节点变化使整页样式失效。只在脚本运行中改 CSSOM 仍慢，另做加载前对照。 |
| 同构建单变量复核 | `.runtime/gesture-overhaul-20261213/cp/integrated/`。保留脚本换此前样式，第二帧 26.8 毫秒。只去掉该选择器，26.6 毫秒。只去掉拾取按钮的位置选择器，187.6 毫秒。改成实际教学阶段改变时设置并清掉作用域标记。 |

## 2026-12-13 开发源码与复测

[DiagramCPInteractive](../../src/components/DiagramCPInteractive.tsx) 与 [diagramCPViewport](../../src/components/diagramCPViewport.ts) 按按下时的逆矩阵计算位移。移动达到 3 像素才进入平移，外框裁切，内部 SVG 临时允许画外内容进入。松手撤销合成并写入精确视口，取消恢复原位。超过 4 倍、启用动态标签或存在教学播放及拾取覆盖时直接更新视口，避免移动超大图层或使反馈错位。相关样式在 DiagramCPInteractive.css、DiagramComparison.css，原始摘要见 `.runtime/gesture-overhaul-20261213/originals.json`。

| 复测 | 结果与证据 |
|---|---|
| Edge 同一 4,900 段夹具，每轮 42 次中键移动 | 本轮对照 1 轮，web7 2 轮。输入至下一帧回调 P95 依次为 **51.3、5.6、4.8 ms**，帧间隔 P95 为 66.7、5.7、5.7 ms，平均脚本时间为 27.68、0.35、0.36 ms。移动阶段视口属性写入从 42 次降为 0。见 `cp/web7/ab.log`。 |
| 松手与画面 | 前述两轮松手到第二帧回调为 85.1、26.0 ms。另用 9 次短拖、去掉首轮的独立采样，第一、第二帧中位数 8.0、22.7 ms。仍有松手开销。对照与首轮松手截图 322,525 像素一致，放大拖动中与松手后有 1,090 像素不同，新进入的左、上条带均无缺线。见同目录 bench、px、strips、zoom 日志。 |
| 原保护 | [视口测试](../../tests/app/diagramCPViewport.test.ts) 与相关用例共 43 项通过，见 `cp/tests.log`。核对缩放回退、滚轮、Home、Esc、丢捕获及模拟取消。WebView2 的 `tutorial/first-fold/desk26-small.log` 显示窄窗可完成对折，[教学拾取](ISSUE-20261213-04-tutorial-interaction.md)另验独立 CP 的确认与取消。 |

网页性能数据只覆盖该设备及夹具。未在桌面宿主重复计时，未穷举不同 DPI、标签、跨窗同步平移及退出后每个提示位置。没有据此改变导出、几何或求解。
