# ISSUE-20261126-02 · CP 小窗本步变化开关

## 反馈、触发与结果

| 项目 | 内容 |
|---|---|
| 日期 | 2026-11-26 |
| 用户需求 | 操作后 CP 小窗标题栏“检查折痕”旁增加开关，高亮本步前后 CP 改变的线段 |
| 原行为 | 没有集中切换变化显示的入口 |
| 修复状态 | 源码实现，13 项相关测试、类型检查及浏览器开关验证通过；未打包 |
| 触发操作 | 打开 CP 小窗，点击“本步变化”；默认关闭，再次点击关闭 |
| 当前结果 | 新增及类型／折角改变部分显示金色亮边，删除部分显示橙色虚线；保留山谷基础颜色。查看、画线、赋型模式共用叠加组件 |

## 对应文件与因果链

- `src/app/diagramCPPresentation.ts`：新增 `diagramCPChanges`，复用已有材料区间比较与空间索引；比较前后 CP 的几何覆盖、赋型、折角，输出真实差异子区间；重编号、反向端点及纯拆分不误报。
- `src/components/DiagramCPChangeOverlay.tsx`：仅显示的无鼠标命中叠加层。
- `src/components/DiagramCPInteractive.tsx`、`DiagramCPWorkspace.tsx`：查看及编辑共用叠加显示。
- `src/components/DiagramCPPreviewWindow.tsx`、`diagramCPPreview.css`：标题栏开关、按需 memo 差异。
- `src/components/DiagramWorkspace.tsx`：小窗数据同时带前后 CP，步骤或修订更新时同步；不改变 CP 编辑事务。
- 原始 SHA256：`.runtime/cp-changes1126/source-before.json`；用户原工程不变。

## 历史关联与保护

检索 CP 展示、emphasis、点线样式和小窗检查入口及关联测试。

| 历史项 | 关联与保护 |
|---|---|
| [CP 点线统一](ISSUE-20261126-01-cp-uniform-ink.md) | 共享组件；本次使用独立可关闭高亮，不恢复普通线随密度或本步状态变粗的旧逻辑 |
| [精确构造及 CP 检查](ISSUE-20261125-01-precision-predraw-cp-check.md) | 相邻标题栏工具；不改检查任务、预画线或选层逻辑 |
| `diagramCPPresentation.test.ts` | 共享材料区间机制；已有 CP 类型、角度、来源、预折语义测试通过 |

此开关是 CP 数据差异，不把 CP 未改变的单纯视角／纸层调整标为线段变化。不覆盖原线、不改变类型或折角，不以 ID 判定变化。删除提示仅为显示，不写回工程。

## 验证与交付

| 检查 | 结果 |
|---|---|
| 新增 `tests/app/diagramCPChanges.test.ts` | 4 项通过：纯拆分、类型及角度变更、局部删除／移动、未知角与不变输入 |
| 与 `diagramCPPresentation.test.ts` 合跑 | 共 13 项通过；日志 `.runtime/cp-changes1126/tests.log` |
| TypeScript noEmit | 通过，`.runtime/cp-changes1126/types.log` |
| 实际浏览器组件 | Edge 无头实例，默认关闭→开启生成高亮→关闭清除；截图 `.runtime/cp-changes1126/enabled.png` 已人工查看，位置正确 |
| 编辑模式 GUI／原生实包 | 未执行；编辑模式接入通过类型检查，未声明实包验收 |
| 交付 | 仅源码，未打包 |
