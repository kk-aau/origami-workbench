# 20261213-36 · 采用参数构造的 CP 后留在镶嵌窗口

2026-12-26 [镶嵌创作调查](ISSUE-20261226-01-tessellation-create.md)实测自定义结果能进入折痕副本，仍需单独核对新标签初始撤销历史。

| 项目 | 记录 |
|---|---|
| 环境和触发 | 2026-12-13，迁移版 0.13.53-tauri.124 开发树。使用隔离桌面 WebView2，从空白折痕进入镶嵌设计 → 空间构造 → 五种原单纸基础模型 CP 构造，首次生成后关闭再打开，采用原单位盒 |
| 应有结果 | 经过真实验证的独立 CP 应能在折痕编辑中打开、修改源参数和保存。原镶嵌及原折痕作品各自保留 |
| 实际结果 | [arcDesk4 现场](../../.runtime/architecture-upgrade-20261213/bench/run-tool-bc58kc/adopt.png) 弹出“已采用”，[窗口记录](../../.runtime/architecture-upgrade-20261213/bench/run-tool-bc58kc/run.json) 只有原折痕和镶嵌标签。镶嵌标签被改为原单位盒，点击“折痕编辑”只显示文档库，无法在目标画布继续改参 |
| 原因 | [原入口](../../.runtime/architecture-upgrade-20261213/before/src/App.tsx) 第 388 行约束窗口模式，第 1908 行起单纸工具直接调用本地工程替换。迁移后的 [参数入口](../../src/components/useParameterTools.tsx) 原样继承。桌面窗口固定工作区，替换当前文档并不能切到折痕。当初仅回读参数、验证来源和提示，漏测了实际目标窗口 |
| 历史 | [统一文件打开](ISSUE-20261122-09-unified-file-opening.md) 将独立 CP 归入折痕编辑，并要求桌面保留原作品。常规 adoptTess、adoptWovenCP 和 adoptBaseDesign 已转交新窗口，空间构造分支未走此通道。[采用返回菜单](../镶嵌采用返回下拉修复-20261003.md) 同路径但当时已进入折痕编辑，根因是原宿主确认框焦点。[入口资源](ISSUE-20261213-23-workspace-resources.md) 的按需加载成功与否也无法代表目标已打开 |
| 边界 | 保留来源验证、参数重建时的原工程身份及未存更改确认。桌面新增独立工程走既有 CP 通道，来源工具不代替目标窗口报告写盘成功。不得破坏折序 CP 的带会话返回 |

## 2026-12-13 修复和复查

[App](../../src/App.tsx)在桌面镶嵌标签新增图稿时复用 [CP 转交](../../src/app/workspaceFileWindow.ts)。[参数核对](../../src/app/parameterSources.ts)确认工具来源、几何与元数据后交给折痕工作区，新窗口实际接受后显示提示。重建已有参数仍按原工程身份和未保存修改确认处理，折序受控回写不走此分支。

[实测](../../.runtime/architecture-upgrade-20261213/bench/run-activate-zmTXuW/run.json)原标签标题不变，新建一个折痕标签。[工作区](../../.runtime/architecture-upgrade-20261213/bench/run-activate-zmTXuW/adopt.png)有 19 条实际线段，点击“修改单纸基础模型参数”可[回读](../../.runtime/architecture-upgrade-20261213/bench/run-activate-zmTXuW/re-edit.png)，取消后所有线段一致。27 组来源规则见[专项用例](../../tests/app/parameterSources.test.ts)。真实桌面重点核对原单位盒、原圆例，未逐一手工打开 29 个参数窗口。另见[参数历史](ISSUE-20261213-39-parameter-window-history.md)与[采用取消](ISSUE-20261213-41-source-adoption-session.md)。


## 2026-12-26 · 镶嵌设计后续

新建折痕副本以采用结果作为首次历史，实机 Ctrl+Z 不再暴露宿主的 13 条示例线。原标签不改写。 见 [20261226-03](ISSUE-20261226-03-pattern-studio.md)。
