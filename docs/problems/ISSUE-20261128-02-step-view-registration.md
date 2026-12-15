# 固定纸层改为步骤动画的三点视角参考

2026-11-28 在绅士 54A 的复杂叠层上发现数值投影错误，缩小运动基准后可复现。修复后保留三点视角，并以实际旋转约 90° 的参照纸片逐帧复核。[54A 复现与验证](ISSUE-20261128-03-step-closed-hinge-projection.md)

| 项目 | 记录 |
|---|---|
| 触发与预期 | 2026-11-28，作者选择纸层之后生成步骤动画。希望同一工程始终先生成同一折叠运动，再让画面跟随选中纸层的朝向。 |
| 原因与历史 | [前一次固定侧修改](ISSUE-20261127-07-step-animation-anchor.md) 已将固定范围从整片纸面缩小到三个材料顶点。这三个顶点仍传入运动求解器，改变了原有根面、约束与柔曲路径。 |
| 轨迹生成 | 平面、立体、短折痕和柔曲路径统一沿用未选参考纸层时的起态与求解基准。选择只记录所选材料位置对应子三角的三个顶点编号。新折痕穿过已经保存的参考点时，按面积与网格顺序确定一个有效子三角。 |
| 观察与导出 | 用三点的一条边和有向法线建立局部坐标系，逐帧把朝向映射到该步起始朝向。绕三点当前重心旋转，允许纸片平移、弯折或发生数值拉伸。手动旋转视角与该映射叠加。画布、截图、过程图和 Blender 动画使用相同朝向。 |
| 连续演示 | 后一步先按材料坐标衔接原始终态和起态，再继承上一步结束的视角映射。静态动作箭头沿同一显示朝向计算，再回到原折图的折轴位置。 |
| 主要源码 | `src/app/diagramAnimationAnchor.ts`、`diagramStepAnimation.ts`、`diagramSpatialStepAnimation.ts`、`diagramPartialCreaseAnimation.ts`、`diagramFullAnimation.ts`、`diagramAutoArrow.ts`、`blenderAnimation.ts`，以及 `src/engine/simStepViewFrame.ts`、`simStepCamera.ts`、`simStepBending.ts`、`simStepAnimation.ts`、`simframe.ts`。 |
| 回归 | 变换检验覆盖相机投影、质心位移、长度保持、形变保留、全程边界以及拖动进度。平折和空间刚体使用相同底层路径，闭环柔曲切换参照后，所有数值关键帧逐坐标相同。 |
| 已有边界 | 原 tauri.104 也能复现的强制数值内翻折用例仍失败。绕过动作规划时未中途打开旧脊，终点误差约 180°；同一材料采用正式开脊规划后，数值终点误差约 1.4 × 10⁻¹⁴°。保留原断言。 |
| 界面验证 | 同一份 0° 至 90° 的两片纸工程，在实际折序界面分别以默认视角和选中右侧子三角回放。两种自动取景的起始 PNG 完全相同，在 50% 和 100% 时分别有 169558、107534 个像素不同。拖动进度和从中途按播放到结尾均使用三点视角。 |
| 证据 | `.runtime/sim-diagram-render-1128/` 下的 `view-anchor-final.log`、`inside-planned-vs-raw.log`、`registration-endpoint-tests.log`、`step-ui.json`、`source-changes.sha256`，以及默认视角和跟随纸层的起点、中间、终点画面。 |


## 2026-12-13 固定纸面复核

已区分仅共点与有面积的旧纸面覆盖，保留真正发生在不同区域的相反顺序及起态认证。原件的单步与后段复核见 [24 步工程](ISSUE-20261213-17-reported-sink-continuity.md)。 详见 [固定面与接触误差](ISSUE-20261213-18-fold-contact-frames.md)。
