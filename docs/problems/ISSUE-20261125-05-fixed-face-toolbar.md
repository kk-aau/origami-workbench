# ISSUE-20261125-05 · 固定纸面入口移至顶部

| 项目 | 记录 |
|---|---|
| 日期／状态 | 2026-11-25；源码完成，未打包 |
| 触发／输入 | 用户截图 `codex-clipboard-f6190940-4627-498f-ac23-34d74e1d0cfb.png`：CP选中纸面后，固定纸面按钮位于左侧底部，要求移到顶部固定朝向旁，样式相似 |
| 原因 | 固定动作在 `cpSelectionControls` 内，而朝向锁在顶部 `diagram-drafting-bar`，布局分离 |
| 修改 | `src/components/DiagramWorkspace.tsx`：删除左侧固定按钮，将同一 `fixCP(face)` 动作放到顶部“固定设置”组，与固定朝向相邻，共用现有工具条按钮样式 |
| 保持 | CP纸面／顶点选择、多个参考面逐个选择、固定计算和取消固定逻辑不变；无选择时顶部禁用并提示先选择，繁忙／拖角／过期状态禁用 |
| 修改前SHA256 | `AC6143E8EC611E0CCA5776238072F6EE108564F392655DDAB2BF19DA77D0D82D` |
| 历史检索 | 索引中检索固定／朝向／入口；与25-01工具样式统一仅UI一致性相关，无同因几何故障，不改求解与姿态 |
| 验证 | TypeScript通过；Edge实际Workspace选CP纸面后顶部按钮启用，点击后固定数据写入。两按钮同一行，高24px、字号10px、内边距3px 6px、圆角3px，左侧固定按钮为0，无页面错误 |
| 证据 | `.runtime/fixed-toolbar-1125/`：改前哈希、typecheck.log、verify.cjs、browser-result.json、fixed-controls.png |
| 未执行 | 低影响布局调整未新增单元测试或重跑折叠算法；未桌面打包、原生保存或发布；用户工程未变 |

历史关联：[25-01 精确构造入口](ISSUE-20261125-01-precision-predraw-cp-check.md)。此次只调整固定入口，不改变开放沉折／预画线工具。

后续入口关联：[25-06 CP 联动与折线效果入口统一](ISSUE-20261125-06-cp-link-crease-action-toolbar.md)。复用已有预折修改逻辑，不改变几何计算；不代表历史未复现案例已解决。


## 2026-12-13 固定纸面复核

本次改为按固定面的所有角点放置，等距并保留翻面方向，同一物理纸面才能继承锚。实际 24 步工程轮换 845 种起始面均通过。另见 [首次对折引导](ISSUE-20261213-07-first-fold-guidance.md)。 详见 [固定面与接触误差](ISSUE-20261213-18-fold-contact-frames.md)。
