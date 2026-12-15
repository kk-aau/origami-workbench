# ISSUE-20261213-31 · Node 渲染空间图预览和折序纸层侧栏的回归

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次复核、建档、更新 | 2026-12-13 |
| 环境和版本 | Windows，迁移版 0.13.53-tauri.124 后续开发树，项目工具链 Node 24.16.0，tsx 4.23.13，React 19.3.0 |
| 状态 | 已修正测试加载与按钮断言，旋转环 SVG 标题改用单个字符串。专项 14 项、相关回归 36 项均通过，含两份测试的单独类型检查通过。未打包 |

## 触发、预期与实际

在迁移版目录执行 `. ./scripts/toolchain-env.ps1`，再执行 `node --import tsx --test --test-concurrency=2 tests/app/spatialTileEmbedding.test.ts tests/app/diagramLayerVisibility.test.ts`。不依赖私人工程。

| 用例及输入 | 预期 | 原始结果 |
|---|---|---|
| [空间图放置](../../tests/app/spatialTileEmbedding.test.ts)，`tests/fixtures/constructed_twist_joined_tube.json` 和内置刚性四边形 | 保持折后高度、面序和索引映射，只为当前已验证结果提供放置入口 | Node 在收集测试时遇到 `DiagramRotationGizmo.css`，报 `ERR_UNKNOWN_FILE_EXTENSION`，文件记一次失败，四项数值验证和一项界面验证都未运行 |
| [纸层显隐](../../tests/app/diagramLayerVisibility.test.ts)，100 × 100 纸面，竖向谷折与水平已有折痕 | 未知层序、分析中、分析失败、忙碌四种状态下的命令、纸层列表和显隐行为正确 | 三项失败。旧断言要求无图标、无命令属性的纯文字按钮；第一个失败还遮住了分析失败时的重试断言 |

## 原因与历史比对

- 9 月的[空间图计算与显示契约](../Origamica第33节通用RenderTile三维TObj审计-20260924.md)已有数值与面板混合测试。[11 月三轴旋转环](../三轴旋转环实现说明.txt)通过 `TessRigidPane → useRigidPreviewAxes → DiagramRotationGizmo` 带入组件样式。[此前的模型预览](../三维100%显示与折痕样式-20261014.md)遇到过相同加载限制，涉及另一份 CSS。与[接缝预览](ISSUE-20261202-04-seam-assembly.md)共享旋转环，未涉及转轴求解或指针手势。
- [沉折动画回归](ISSUE-20261213-06-sink-animation.md)的 `.runtime/gesture-overhaul-20261213/scope-end.log` 第 379 至 381 项已出现相同三个纸层失败。10 月的测试沿用纯文字按钮。11 月侧栏已引入 `DiagramLayerSolutions` 工具条，显隐命令有图标和作用域，分析命令有独立属性和重试标题。另见 [已有工具条测试](../../tests/app/diagramLayerSolutions.test.ts)。
- `.runtime/architecture-upgrade-20261213/before.tap` 和 `scope-first.tap` 均复现。两测试、旋转环组件和样式、空间图面板、旋转轴 Hook、空间图放置计算、侧栏组件和样式、层序工具条在本次修正前均与原始副本 SHA256 相同。未发现本轮模块拆分或反向依赖调整引入这些失败的证据。

## 修正方式与保护范围

| 文件 | 实际改动 |
|---|---|
| `tests/app/spatialTileEmbedding.test.ts` | 将真实面板的动态导入限于第五项验证。使用 Node 内置 `registerHooks`，仅匹配旋转环 CSS 的精确文件 URL，读取实际样式并检查根类，导入结束或失败都注销。其余 URL 交给正常加载器。保留原几何、相机、认证与过期断言，增加 X、Y、Z 轴标题检查 |
| [DiagramRotationGizmo.tsx](../../src/components/DiagramRotationGizmo.tsx) | SVG 的 `title` 只接收单个字符串，保留三轴原文字。消除真实面板服务端渲染暴露的多子节点警告，旋转算法及手势不变 |
| `tests/app/diagramLayerVisibility.test.ts` | 将原通配 CSS 钩子收窄到侧栏本身和层序工具条两份真实样式的精确 URL。按命令属性或无障碍名称唯一定位按钮，分别检查文字和禁用状态。分析中确认“分析中”不可触发且两个纸面按钮仍可用，异常后确认“分析层序”可用且标题为“重试层序分析”。新增圆内与整图作用域对照。保留显隐编号、双模式、无效索引及导出再导入验证，显式检查展开和拉动姿态存在 |

项目未单列 `package.json#engines`。当前工具链与[构建说明](../网页版部署与使用.md)使用 Node 24。项目既有测试已采用 `registerHooks`，随项目安装的 `@types/node` 标示该接口自 Node 22.15.0 提供。未引入新的运行时依赖或全局样式加载器。

## 验证与未完成事项

证据位于 `.runtime/architecture-upgrade-20261213/commands/ssr/`。修改前副本与 SHA256 见 `before/` 和 `original.json`。

| 证据 | 结果 |
|---|---|
| `before.tap` | 5 项通过，3 项纸层断言失败，空间图文件载入失败一次 |
| `after.tap` | 纸层 9/9、空间图 5/5。无旋转环标题警告 |
| `related.tap` | 三轴、轨迹球、层序工具条、纸层列表、搜索、局部图示、模型渲染 7 文件 36/36 |
| `tsconfig.json`、`typescript-result.txt` | 扩展项目配置，包含源码和两份目标测试。补充可选姿态的存在断言后 `tsc --noEmit` 退出码 0 |

本轮核对了 React 实际输出的结构和语义。Node 不执行样式布局，不据此认定像素渲染、桌面手势或发行包验收完成。样式路径再变化时应核对真实导入链和文件存在性，保留其他资源的加载错误。
