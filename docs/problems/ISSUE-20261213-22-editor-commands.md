# ISSUE-20261213-22 · 编辑与练习命令分派及画线事实的来源

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／更新 | 2026-12-13 |
| 范围 | 0.13.53-tauri.124 后续开发树，折痕编辑、隔离练习、录制与教学动作，无特定异常文本 |
| 状态与交付 | 已修改开发树，命令与教学专项验证通过。未打包 |

| 日期与版本 | 前置状态 | 触发操作 | 结果 |
|---|---|---|---|
| 2026-12-13，迁移版开发树 | [架构审查](../折纸工坊软件架构审查-20261213.md)第二节与第五节，共用编辑命令 | 对照日常画线、普通练习、隔离录制与快捷键的实现 | 已确认三条路径分派不一致，是否造成过用户进度误判待确认 |
| 2026-12-13，同一开发树 | 录制期间画一条穿过旧线的折痕，选择新线的所有贡献段 | 经主窗口“编辑 → 撤销”回到画线前的历史帧 | 改前函数复现已恢复文档，但录制仍包含绘线和选区候选。已补上宿主提交事实 |

## 触发方式和结果

| 项目 | 内容 |
|---|---|
| 最小输入 | 100 × 100 纸上已有一条竖线。线段工具下画穿过它的水平谷折，再撤销重做。另在同工具下修改纸张或使用仅改名的普通提交 |
| 预期 | 同一输入得到同一真实 CP、折角与拆分结果。只有本笔实际写入的新线可作为画线事实。选择、历史和设置不能跨实例，失败或取消不能录成成功 |
| 修改前 | 日常和练习用各自的回调执行工具、历史、选择和快捷键。录制单独计算线段身份，练习提交先录制再提交 reducer。普通提交只要当前工具为 line 就可能发画线事件，新增 ID 还会包含被切分的旧线段。练习缺少日常的选区清理和 Ctrl+A 等命令 |
| 稳定性 | 分派差异可从代码确认。检测器另有覆盖、旧线和版本校验，尚无证据说明每次都会错误完成 |

## 对应文件

| 类型 | 入口 |
|---|---|
| 原始源码 | 本机 `.runtime/architecture-upgrade-20261213/before/` 及 `baseline.json`，清单 SHA256 为 `efc065d3d1b980df5c12c3e7256d1057812c1d08138fa99f61e2f97040afb138`。本组逐文件摘要见同任务 `commands/before.json`、`before-geometry.json`、`before-business.json`、`before-recording.json` |
| 排查入口 | `src/App.tsx`、`src/components/tutorialAuthor/EditPractice.tsx`、`useEditBusiness.ts`、`src/components/CreaseCanvas.tsx`、`src/app/drawOverlay.ts`、`editorHistory.ts`、`editorCommit.ts`、`src/tutorial/modules.ts` |
| 生产改动 | [命令与转换](../../src/app/editorCommands.ts)、[界面接入](../../src/components/useEditorCommands.ts)、[日常编辑](../../src/App.tsx)、[隔离练习](../../src/components/tutorialAuthor/EditPractice.tsx)、[画布](../../src/components/CreaseCanvas.tsx)、[叠线](../../src/app/drawOverlay.ts) |
| 教学与录制 | [只读状态与接收](../../src/components/tutorialAuthor/useEditBusiness.ts)、[端点快照](../../src/tutorial/business.ts)、[画线贡献](../../src/components/tutorialAuthor/recordingGeometry.ts)、[录制实例](../../src/components/tutorialAuthor/RecordingPractice.tsx)、[宿主转送](../../src/components/tutorialAuthor/practiceCommand.ts) |
| 夹具与回归 | [命令专项](../../tests/app/editorCommands.test.ts)使用程序生成纸张与交线及已有的切口夹具，无用户工程 |

## 前因后果

画线先由覆盖逻辑拆分新旧线，再经提交准备和历史去重。第二次拆分映射只知道覆盖后的各段，按旧文档中不存在的 ID 反推作者操作会把新生的旧线子段混入证据。普通提交也走相同回调，工具状态不能证明实际命令。练习另有仅录制模式绑定的画线回调，且 `onDrawLine` 还隐含影响大图索引尚未完成时的局部绘线权限，合并入口时须保持原索引策略。

宿主菜单经 `DocumentWindowShell`、`desktop_documents.rs`、`bridge.js` 到 `App.documentCommand`。练习显示时主文档仍可处于就绪且不忙的状态。宿主转送没有练习画布的可信 DOM 输入，原练习事件监听器直接改历史，录制模块收不到撤销。候选生成仅依据实际撤销事实回收绘线及引用。漏报时，已撤销绘线仍会默认选入。

## 与历史问题对比

检索问题索引、架构审查和以下历史记录及 tests/app 中的教学、录制、选区、画线和历史测试，关键词为练习、画线、录制、快捷键、drawReceipt、editorHistory 与 prepareEditorCommit。

| 记录 | 关联类型及依据 | 应复核 |
|---|---|---|
| [练习设置和窗口队列](ISSUE-20261208-08-practice-and-relay.md) | 共享机制。已有画布和设置隔离，此次检查命令分派 | 练习不写源历史和全局设置 |
| [图教学折痕身份](ISSUE-20261209-05-graph-visit-and-crease.md) | 上游。原问题是业务与视口修订混淆，此次是画线动作及子段来源 | 反向画线、交叉切段、原输入与结果修订 |
| [作者录制](ISSUE-20261209-06-author-recording.md)、[8E 报告](../../TUTORIAL_V21_PHASE8E_REPORT.md) | 共享分段与历史机制。原录制已验证操作位置的同源绘线；本轮统一普通编辑与练习，并查到单独的菜单撤销入口 | 保留真实分段，撤销后排除所有依赖该笔的选区，重做不产生新画线 |
| [CAD 命令](../CAD工具命令-20261014.md)、[过期数量断言](ISSUE-20261213-29-command-catalog.md) | 上游。原有直接输入模式以 Enter 执行，旧测试仍固定命令总数 93，与本次分派调整根因不同 | 原始与新增加的工具逐项验证，保留显式修饰键优先级 |
| [整窗拾取](ISSUE-20261209-04-semantic-picking.md)、[教学交互](ISSUE-20261213-04-tutorial-interaction.md)、[同页编排](ISSUE-20261213-13-compact-author-overlay.md) | 共享机制。拾取、隔离练习与真实学习切换时输入归属必须保留，未确认同因复发 | 拾取和模拟指针无业务写入，线型与画线结果真实，退出保留原作品 |

## 解决方法和保护边界

| 范围 | 处理与保留行为 |
|---|---|
| 文档和历史 | 每个工作区拥有自己的当前帧、选区、网格和撤销栈。同一命令执行 `prepareEditorCommit` 和 `editorHistoryReducer`。仅真正安装的新帧能发出提交凭据，材料意图仍按原路径验证和独立重放，标记历史随整帧恢复 |
| 工具和快捷键 | 工具按钮、快捷键、命令栏与练习共用转换。默认直接输入时 L 后按 Enter，关闭时 L 直接选工具，数字 1、2 和明确的 Shift 绑定仍优先。练习命令栏回焦到自身画布。选中线段时的山谷互换和桌面局部 CP 由日常工作区执行，练习说明限制且不改状态 |
| 选择和设置 | 以显示层和锁定边界限定操作，确认删除时重新检查原帧、文档和图层。日常编辑保留原“操作后保持选择”偏好；练习保留已有的显式选择，设置只对本实例生效。网格范围与显隐统一，等分上限不变 |
| 新线核验 | 叠线时保留第一轮切分映射，将存活的绘制 ID 经过提交后的后代映射，仅上报本笔。录制仍用覆盖、端点及旧线重合检查。日常和正式练习继续等待完整的大图索引，原本可局部绘制的录制与折序独立编辑保留该能力 |
| 教学证据 | 学员动作和录制仍检查可信输入、作者拾取、对应实例和订阅。读取端点和画线回执返回副本。普通改名、失败、无变化、伪造指针和无输入的程序操作均不产生学员绘线 |
| 宿主撤销 | 命令与单次转送对象绑定，接收时核对可见性、非拾取、练习身份、录制区域、阶段和代次。执行后核对当前已安装的历史帧、预期目标和反向栈。仅追加对应的 undo 或 redo，无新画线、选区或学员凭据。保留原录制候选规则 |

宿主信任边界仍是现有 Rust 同窗授权及应用内桥。页面自行构造同名事件或重放令牌不会触发练习命令。本次未变更 `window.__zhezhiDocumentCommand` 及其 Rust 传输协议，未把进程内直接调用宿主回调视为可验证的用户手势。即便通过该回调，也须有实际相邻历史转换才能记录撤销或重做。

## 验证与交付

| 验证项 | 结果与证据 |
|---|---|
| 修改前后的同一交叉输入 | 旧版业务上报含 `old::split:2`、`new`、`new::split:2`，仅改名也发出空数组；新命令只返回后两项，改名无画线凭据。新旧 CP 的 JSON 完全相同。本机任务目录 `commands/reproduction.txt` 为基线 hook 与同一夹具的函数级对照，使用模拟订阅条件 |
| 菜单撤销 | 修正前 `host-before.log` 中 restored 为 true、绘线和选区 include 均为 true。修正后 `host-after.tap` 的 20/20 项中，实际撤销后两项均排除，重做不产生新的新线，错误文档、非活动区域、暂停、停止、空栈、脚本广播和重放不会额外生成事实 |
| 关联回归 | `node --import tsx --test --test-reporter=tap --test-concurrency=2` 加 `commands/verified-files.txt` 所列 39 文件，321/321 通过，0 跳过，见 `commands/verified.tap`。覆盖新命令 11 项、录制、教学检测器、拾取、动态槽、局部 CP、历史、网格、材料重放与工具目录。包括单独记录的 [CAD 旧测试修正](ISSUE-20261213-29-command-catalog.md) |
| 类型 | `tsc --noEmit` 开发树通过。用 `commands/tsconfig.json` 加入新命令和自定义目录测试后再次通过，`types4.log` 无诊断。初次并行检查的折序 Owner 类型诊断已由对应任务处理 |
| 桌面验收、保存重开和发行 | 以上为命令及订阅级对照，不代替真实窗口菜单和录制操作。真实 UI 由本轮联合验收记录。未打包、发布 |

## 未完成事项与再次触发时的排查方向

若再次出现，先核对按键焦点、工具、操作的实际命令与文档代次，再看叠线和提交两轮映射、活动订阅及录制撤销前后的历史帧。真实宿主全路径、设备输入法、触笔及超大文档性能未由本组单测覆盖。

## 2026-12-13 独立桌面命令验收

从空白建立谷折，保留线段和标记，进入正式学习后退出，再打开独立作者录制一条交叉山折。对实际窗口的键盘、点击、原历史、教学完成与作者录制均使用原生产命令。[首次联合测试](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-6IR0L2/run.json)的 UI 等待语句假定只有一个山折图元，宿主撤销返回前可能同时匹配真实交点分出的两个图元，触发 Playwright 单目标错误。

保留旧测试现场后，[复核脚本](../../.runtime/architecture-upgrade-20261213/commands/ui/cases.cjs)在撤销前明确要求相交的山、谷线各有两段，撤销后要求全部山折消失、原来的线段与标记全量相等、历史与录制事实一一对应。未调整产品逻辑。[第 1 轮](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-wqDvJZ/run.json)、[第 2 轮](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-74jJNm/run.json)、[第 3 轮](../../.runtime/architecture-upgrade-20261213/commands/ui/run-all-Wu3iTP/run.json)均通过。脚本点击、广播和空历史无多余事实，停止后已撤销的绘线不再入选。

2026-12-13 关联复核见[20261213-19 前端运行依赖与架构检查](ISSUE-20261213-19-architecture-check.md)、[20261213-32 退出学习后目录遮挡作者录制画布](ISSUE-20261213-32-author-directory-focus.md)、[20261213-39 参数修改弹窗打开时，宿主仍能撤销来源](ISSUE-20261213-39-parameter-window-history.md)、[20261213-40 播放器首次布局瞬间遮挡工具命令框](ISSUE-20261213-40-command-dock-visibility.md)。
