# ISSUE-20261125-04 · 开放沉折动画识别条件与名称

## 反馈、触发及原因

| 项目 | 内容 |
|---|---|
| 日期／状态 | 2026-11-25；源码修正，未打包 |
| 用户规则 | 新增线段形成闭合多边形；边界全部同为峰或同为谷；内部所有峰谷折线相对操作前全部互换。随后明确此类名称为“开放沉折”，另有闭合／部分闭合沉折待定义 |
| 触发 | 步骤动画、全程演示或保存空间中间图的自动沉折识别 |
| 旧实际行为 | 操作后CP出现跨环变号形状即可匹配，允许已有闭环、mixed边界，并可能漏查不经过尖点或边界的独立内部折线 |
| 输入 | 本次没有新用户工程；使用匿名最小CP及已有沉折案例，用户工程不变 |

旧 `findAutomaticSinkPattern` 将操作后静态形状与操作前比较，形状新增不等于边界几何新增，也不证明内部全部相对操作前互换。保存中间图的备用尖点识别同样不覆盖独立内部折线。

## 修改和保护边界

- 新增 `src/app/diagramOpenSinkTransition.ts`：从操作后M/V中扣除操作前已有非辅助线覆盖部分，只用新增部分构建同型闭环；将前后M/V线按环切分，双向核对每段内部线被相反类型完整覆盖。未换、部分换、删除、新增无对应内部折线、只改角度不换类型均拒绝；内部没有M/V也不算互换。
- 分段、ID和方向不影响几何覆盖。边界及外部部分不纳入内部线集合，F／辅助线不计入M↔V。公共尖点和外伸线仅辅助轨迹生成，不是判定必要条件。
- `src/app/diagramSinkGuide.ts` 自动入口和保存中间图入口共用上述判据，移除宽松备用识别。保持纸张边界一致和材料拓扑兼容保护；识别失败走普通播放，识别成功但轨迹不能验证仍明确报错。
- “新增”采用几何新增语义：旧边改ID、重分段或改类型不算新增；已有F改M/V也不算新增几何。若未来允许复用旧边界，须另明确规则，不悄悄恢复宽松条件。
- 当前工具、CP小窗、动画标题／进度／捕获标题、相关错误提示统一“开放沉折”；两阶段动作名为“撑开纸层／向内沉入”。不新增尚未定义的其他沉折类别，不改工程持久化标识、真实CP、折角或层序算法。

## 文件与证据

| 类型 | 文件 |
|---|---|
| 判定 | `src/app/diagramOpenSinkTransition.ts`、`src/app/diagramSinkGuide.ts` |
| 界面命名 | `DiagramWorkspace.tsx`、`DiagramCPPreviewWindow.tsx`、`DiagramStepAnimation.tsx`、`DiagramFullAnimation.tsx` |
| 动画及提示命名 | `diagramAutomaticSinkPlan.ts`、`diagramAutomaticSinkPlayback.ts`、`diagramPlaybackSequence.ts`、`diagramSinkPlayback.ts`、`diagramSinkFold.ts`、`blenderAnimation.ts`、`diagramAutomaticSink.worker.ts`、`simulationPlaybackPreload.worker.ts` |
| 回归 | 新 `tests/app/diagramSinkTransition.test.ts`；按新需求更新 `diagramSinkBoundary.test.ts` 旧行为预期及 `diagramPlaybackSequence.test.ts` 名称字符串 |
| 修改前哈希 | `.runtime/sink-rules-1125/{source-before-sha256,naming-before-sha256,extra-before-sha256}.txt`；核心diagramSinkGuide.ts为 `957F617A98599DA12B71DF4B44061105B2DF709E25F2145F25D7F27F1A22AEA1` |
| 基线 | 新7组测试在旧逻辑中6组失败、1组通过，`baseline.log` |

## 历史对比

2026-12-04 的[沿原纸边绘制开放沉折](ISSUE-20261204-05-open-sink-paper-edge.md)涉及笔画的材料轮廓及 CP 写入；本记录的自动播放判据另行验证。

检索问题索引、Sink源码／测试中的沉折、mixed、已有环、内外变号；未找到原有专门判定问题档案，但旧测试明确体现宽松语义，不能说原限制是无意遗漏。

| 历史机制 | 本轮处理与回归 |
|---|---|
| 静态跨环变号、混合环、空白操作前和已有环 | 形状描述仍可存在，但不再据此触发步骤动画。与新定义冲突的事件预期明确改为不识别 |
| 操作后入口内外必须异号 | 旧额外条件取消；以内部前后全部互换为准。外部改变不否决，内部任何漏换仍否决 |
| 尖点引导和两段连续动画 | 三角／五边／六边、保存空间姿态、撑开与沉入终点校验、全程演示和Blender帧关系保留；不放宽几何断言 |
| [25-01 预画线与沉折入口](ISSUE-20261125-01-precision-predraw-cp-check.md) | 上下游入口关联；只更新名称，选层／区域交换事务不改 |
| [21-03 预折与已有折痕](ISSUE-20261121-03-precrease-report.md) | 仅语义相关，根因不同；不改F折角、不按显示色判断赋型 |

## 验证与交付

判据、折叠事务、空间引导、目标姿态及动画序列均做针对性验证。扩大验证时两个断言仍期待旧名称，按用户要求更新字符串后重跑；没有放宽轨迹断言。最终统计补在下方。

未执行用户具体工程复现、桌面实包、完整GUI或原生导出；未打包发布。闭合／部分闭合沉折待定义，不能套用本规则。识别成立不代表轨迹一定可解，仍保留轨迹失败诊断。

最终验证：11个相关文件共48项测试分批通过（扩大检查中44项通过，名称更新后diagramPlaybackSequence的4项全部重跑通过）；TypeScript无输出且退出码0。包含六边形两段完整轨迹、全程演示／Blender实际帧坐标和沉折事务保护。证据final-tests.log、playback-recheck.log、typecheck.log；首次名称断言失败保留在日志中。
