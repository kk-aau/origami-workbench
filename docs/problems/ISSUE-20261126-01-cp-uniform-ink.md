# ISSUE-20261126-01 · 折序 CP 点线尺寸不一致

## 概况与触发结果

| 项目 | 内容 |
|---|---|
| 日期 | 2026-11-26 |
| 状态 | 源码修复，相关测试与类型检查通过；未打包、未进行 GUI 验收 |
| 用户反馈 | 折序绘图 CP 点有大有小、线段有粗有细，要求参考折痕编辑区 |
| 触发 | 查看包含密集和疏松纸面的 CP 卡片／放大预览 |
| 预期 | 普通顶点尺寸一致、普通线段宽度一致；缩放遵循折痕编辑区规则 |
| 原结果 | 小面或短边附近顶点变小、线变细；本步新增折痕额外加粗 |
| 原件 | 本次未提供新工程；源码可直接确认不同密度尺寸公式 |

## 前因后果与文件

`diagramCPHitAreas` 根据边长、纸面内部净空缩小透明命中范围，以保证细窄纸面仍可选。`DiagramCPInteractive.tsx` 又将这些命中尺寸用于可见顶点半径和线宽，因而局部几何密度影响外观。线段额外乘以本步 emphasis 系数，与折痕编辑区不同。

修改 `src/components/DiagramCPInteractive.tsx`：可见线条采用 `defaultCreaseDisplay` 的普通／辅助线宽及 `resolveLineStroke` 的 pixels 模式；去除本步 emphasis 加粗；顶点使用统一半径和描边，按 `CreaseCanvas` 的 `min(DISPLAY_PIXEL_MM, units)` 逻辑换算至 CP 归一坐标。保留 CP 可见空心顶点、山谷颜色和实线语义，不强行复制编辑区默认隐藏顶点的设置。

原始源码 SHA256 留于 `.runtime/cp-uniform1126/source-before.json`。本次不改变几何、折角、选层或文件数据。

## 历史关联与保护

检索 `docs/problems/INDEX.md`、docs 中 CP／点大小／线宽／命中关键词及对应测试。

| 关联 | 结论与保护 |
|---|---|
| `tests/app/diagramCPHitAreas.test.ts` | 共享命中机制：原来缩小透明命中区域是保护密集面可选，本次保留，2 项通过 |
| [CP 联动与折线效果入口](ISSUE-20261125-06-cp-link-crease-action-toolbar.md) | 同一 CP 交互区域、不同根因；不改联动或类型修改事件，未重跑其 GUI 流程 |
| [龙吟剑边界深浅](ISSUE-20261125-07-longyin-boundary-tone.md) | 仅视觉现象类似；彼项是折后模型重合边界，本项是平面 CP 尺寸绑定，不动模型描边 |

选中、悬停、固定和联动高亮仍保留交互提示；透明命中区域仍独立随密度避让。基础顶点尺寸不因固定状态额外放大。

## 验证与交付

| 范围 | 结果 |
|---|---|
| diagramCPHitAreas、creaseLineStyle、adaptiveLineStyle | 23 项通过，仅运行直接关联测试；日志 `.runtime/cp-uniform1126/tests.log` |
| TypeScript noEmit | 通过；日志 `.runtime/cp-uniform1126/types.log` |
| GUI／桌面实包 | 未执行；未生成发行包 |

未决：实际应用缩放及用户工程的视觉验收尚未执行，不将源码检查与关联测试视作已完成实包验收。


2026-11-26 关联：[CP 本步变化开关](ISSUE-20261126-02-cp-step-changes.md)。共享 CP 小窗及显示组件，独立开关叠加差异提示，不改变基础样式、检查或选层事务。
