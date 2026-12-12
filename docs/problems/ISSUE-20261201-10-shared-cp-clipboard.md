# 跨步骤复制部分 CP 折痕

在折序里分别打开两个步骤的 CP，从一个窗口复制部分折痕，切到另一个窗口后无法粘贴。折痕编辑原先将选区剪贴板保存在窗口自己的 React 状态中，独立 CP 预览也没有复制、粘贴选区的命令。

折痕编辑和独立 CP 窗口现在通过同一工作台的 IndexedDB 记录交换选区。复制时保存快照，粘贴时读取最新内容。已经打开的剪贴板面板会收到更新，复制之后打开的目标窗口也可读取。只读 CP 可选择并复制，目标 CP 须允许编辑。在折序中打开的折痕编辑，使用“应用并返回”把改动写回相应步骤。

普通折痕沿用选区复制和几何提交逻辑，保留山谷类型、折角和显示颜色。独立 CP 支持原位粘贴；折痕编辑也可指定毫米偏移量。包含完整材料拓扑的快照沿用折痕编辑的材料粘贴确认流程。

涉及 `src/app/workbenchClipboard.ts`、`src/App.tsx`、`SelectionClipboardPanel.tsx`、`DiagramCPWorkspace.tsx` 和 `DiagramCPPreviewWindow.tsx`。跨窗口回归见 `tests/browser/workbenchClipboardHarness.tsx`，覆盖两端已打开、复制后新开窗口、原位与偏移粘贴，以及未指定折角、零度与自定义折角。

粘贴到含有重合折痕的目标 CP 时，应用阶段的检查见[原位粘贴后的重叠赋型冲突](ISSUE-20261202-01-cp-paste-overlap.md)。
