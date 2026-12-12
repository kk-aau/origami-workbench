# 闭合沉折的封口线选择、外圈换型与内部保护

2026-12-06。操作后 CP 已支持选择纸面和开放沉折。闭合沉折还需要用户指明哪些材料线段构成封口。仅凭已选纸面和主图的一笔无法表达这项信息。

| 操作 | 行为 |
| --- | --- |
| 选择纸面，开启「闭合沉折」 | 在操作后 CP 卡片或独立窗点击闭合线段。选中即高亮，再点可撤选，选择第一段后即可在主图画线。按住 Shift 点击可连选相接、共线、同类型且同折角的子段。 |
| 在主图画线 | 映回展开纸张后，外圈每实际穿过一处封口换一次山谷。相切或沿选线重合不额外换型。普通内部山谷折痕仍按沉折规则反转，指定的材料区间保留原折角和线型。 |
| 重新生成与重开工程 | 每笔折线保存所选线段的材料端点。CP 被交点细分后仍能识别原区间。 |

这项操作扩展了[开放沉折识别](ISSUE-20261125-04-open-sink-recognition.md)与[沿纸边闭合](ISSUE-20261204-05-open-sink-paper-edge.md)。真实纸边可组成轮廓。对完全在纸内、外圈均为可写折痕的环，若只有奇数处换型，回到起点时山谷无法接合，界面提示补选。

实现涉及 `src/app/diagramClosedSink.ts`、`diagramSinkFold.ts`、`diagramFoldTransactions.ts`、`diagramAnnotations.ts`、`diagramProject.ts` 和 `diagramSinkSelection.ts`，入口在 `DiagramWorkspace`、`DiagramDrawingCanvas`、`DiagramCPInteractive` 和 `DiagramCPPreviewWindow`。

密图上多条折痕的透明点击区可能重叠。选闭合线时从点击位置寻找最近的实际线段，避免选到恰好绘制在上面的邻线。在校徽副本第 28 步的独立 CP 窗口，分别用 Shift 点击两条方向线，实际高亮 28 个子段，构成两个连续选区。截图记录在 `.runtime/closed-sink-1206/badge-CP28-selection.png`。

水雷基本形实测覆盖主窗选面、小窗多选和撤选、主图画线，以及工程序列化后重新载入。外圈左右两处各有一个 M/V 转换，所选两段均保留 V，邻近的一条内部峰折变为谷折。另以《立体校徽折序》第 28 步已存的一笔和四张所选纸面作对照，外圈在两处穿越前后依次为 M、V、M。该例所选原线的四个子段保留原 ID、两端坐标和角度。相关测试为 `tests/app/diagramSinkFold.test.ts`、`diagramSinkFoldTransaction.test.ts` 与 `diagramSinkSelection.test.ts`，开发证据在 `.runtime/closed-sink-core/` 和 `.runtime/closed-sink-1206/`。
