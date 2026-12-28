# ISSUE-20261213-21 · 折序工作区的提交、历史、异步保存与跨窗 CP 回写

## 概况与发生记录

| 项目 | 内容 |
|---|---|
| 建档及最后更新 | 2026-12-13，迁移版 0.13.53-tauri.124 后开发树。依据[软件架构审查](../折纸工坊软件架构审查-20261213.md)第二、五、六节 |
| 触发与期望 | 从主图画线、改样式、插入并接回、撤销重做、保存中继续编辑、切换绘图后再应用 CP。要求独立验证事务边界，保留对象身份、插入外层历史、冲突与未保存状态 |
| 2026-12-13 实际结果 | 静态排查确认上述状态转换嵌在 [DiagramWorkspace](../../src/components/DiagramWorkspace.tsx) 的多个闭包及可变引用中。单独运行 `tsx --test --test-concurrency=3 tests/app/foldAngleApply.test.ts` 时 7 项中 4 项通过，折序的 3 项在执行业务断言前报 `AssertionError [ERR_ASSERTION]: components/DiagramWorkspace.tsx: refreshChangedViewDrawings` |
| 原因及范围 | 旧测试查找组件内部的函数声明，绘图准备逻辑早已移到 diagramProjectPreparation.ts。源码提取失败无法证明或排除撤销时 CP、折角和身份丢失。没有据此认定用户工程已受损 |
| 环境与输入 | 项目本地 Node / tsx，blankDoc 构造的 100×100 纸张、已有折线及插入草稿。未使用私人完整工程。当前为源码整改，未打包 |

## 对应文件与前因后果

组件改前 SHA256 为 `f4b2438f3da77ca5e9c99fe0aee25edbf4dab699c3d1e4a6457d7bba1da2be1b`。[折角回归](../../tests/app/foldAngleApply.test.ts) 改前为 `3f1022e282a0fd76545862c5c3bf9259f3c12fd44b4cb67328cb4cf89c7de3b5`。本机原始摘要见 `.runtime/architecture-upgrade-20261213/baseline.json`，定向基线见同目录 `diagram/base.log`。

主图编辑先选择符号、展示线或物理联动，再维护绘图坐标、插入状态和历史。撤销需保留不进入历史的视口及导出设置。文档库的暂存快照、明确保存快照和外部绑定文件是三个不同基准。跨窗操作既有来源编辑器的会话应答，也有分离预览的文档及历史版本，过期请求必须在修改工程前终止。

## 与历史问题对比

改前检索问题索引、历史档案、架构审查及 tests/app 中的插入、撤销、保存、回写、关闭和继续绘图。以下案例共享事务边界，未据此判定同因复发。

| 旧案例 | 关联、区别与需复核的保护 |
|---|---|
| [连续插入](ISSUE-20261201-06-step-insertion.md) | 共享原工程与插入段的隔离机制。保持现行展开 CP 接回判据和自动承接页规则，检查取消后外层重做、应用后一次撤销 |
| [CP 应用返回](ISSUE-20261201-01-cp-apply-return.md) | 旧因是临时页关闭探针，本次是来源工作区的采纳。保留原会话应答及步骤、共享 CP 所属、修订、工程代次校验 |
| [继续绘图](ISSUE-20261213-05-resume-active-drawing.md) | 同文档回到编辑态保留历史，切换文档才重置。核对折线 ID、撤销及重做 |
| [关闭确认](ISSUE-20261213-16-workbench-appearance.md) | 上游关闭探针依赖本窗口保存结果。保留冲突、取消、保存中再编辑和迟到回执的区分，不能只根据异步调用结束清除脏状态 |

## 解决方法和保护边界

| 职责 | 实际修改及保护边界 |
|---|---|
| 提交 | [diagramWorkspaceCommit.ts](../../src/app/diagramWorkspaceCommit.ts) 根据已显示的标注和当前项目，分别处理纯符号、图片、已有折痕样式、选中纸层、沉折及 CP 联动。复用已有折线事务、绘图准备和插入跟踪。无变化不入栈，笔画比例只取当前工程与步骤 |
| 历史 | [diagramWorkspaceHistory.ts](../../src/app/diagramWorkspaceHistory.ts) 一起返回画稿、两侧历史、插入外层栈和版本。保留 24 次记录上限、视口、浮雕、分支颜色和导出选项。撤销重做先得到完整结果，免去投影失败后两栈已经移动的风险。切换工程才清空历史并递增版本 |
| 文档库保存 | [diagramWorkspaceSave.ts](../../src/app/diagramWorkspaceSave.ts) 读取未失焦文字、首次分配的文档 ID、已确认快照与冲突状态。离开前补写变化，手动保存只确认对应快照。副本写入期间保留在画布上的新编辑。组件保留激活、提示、练习进度与明确备份入口 |
| 文件保存 | [diagramWorkspaceFileSave.ts](../../src/app/diagramWorkspaceFileSave.ts) 分离原文件校验、另存、插入草稿导出和宿主写入结果。保留现有原生保存接口，取消、浏览器下载及过期回执不会重绑文件 |
| CP 回写 | [diagramWorkspaceCP.ts](../../src/app/diagramWorkspaceCP.ts) 先核对窗口、工程代次及忙碌状态，再完成待提交字段并调用原 CP 采纳逻辑。预览窗另核对步骤、修订、文档身份、选面来源和撤销版本。与 [DiagramCPPreviewWindow](../../src/components/DiagramCPPreviewWindow.tsx) 共用操作联合类型，原类型导出保留。该窗口改前 SHA256 为 `360fbb806f31696e5d758f069e6188e4b63ca5ba8905737ea242b95b040cb169` |

恢复折角测试后，3 项断言都发现撤销结果额外出现 `exportSettings: undefined`。旧的 keepCurrentViews 无条件显式写入此可选字段。对照绘图准备和内容比较，导出选项要保留当前值，未配置时也要保留键的缺席。修正后继续用严格深比较核对撤销前、重做后整个工程。未调整工程版本、折角、纸面求解、手动停止、缩略图预算或原生关闭探针。

## 验证与交付

| 检查 | 结果 |
|---|---|
| 折角旧例 | 原 4/7，改后 7/7。折序部分直接调用生产转换，保留纸层、折角、预折、撤销和重做的业务断言。基线、首次运行及修正证据为本机 diagram 目录下的 base.log、transactions.log 和 recheck.log |
| [提交与历史](../../tests/app/diagramWorkspaceTransactions.test.ts) | 3 项通过。单笔、样式、CP 与对象 ID 重开、相机、栈上限、插入内部撤销、取消后外层重做、接回后一次撤销和重开草稿后接回 |
| [跨窗 CP](../../tests/app/diagramWorkspaceCP.test.ts) | 3 项通过。过期来源不提交待输入文字，重复修订下不同文档被拒，预览历史版本和 CP 采纳资格受检 |
| [异步保存](../../tests/app/diagramWorkspaceSave.test.ts) | 7 项通过。用实际文档库与内存存储制造并发冲突，验证暂存与主动保存、迟到成功与失败、新编辑、另存及重读。外部文件使用实际索引编解码和受控宿主回执，核对取消、失败、校验、浏览器下载与插入草稿 |
| 定向回归 | 在迁移版加载 toolchain-env.ps1 后以 `tsx --test --test-concurrency=3` 运行下列 29 个文件，含以上新旧用例共 271/271 通过，0 跳过，退出码 0。本机日志 `.runtime/architecture-upgrade-20261213/diagram/suite-final.log` |
| 类型 | `tsc --noEmit --pretty false` 通过。统一 CP 类型后，以同目录 tsconfig.json 覆盖 src 和三个新增测试再次检查，退出码 0，见 tsc-target.log |
| 界面与交付 | 上述测试只覆盖源码调用和受控回执，真实 WebView2 多窗口、原生磁盘与关闭实操按本轮主流程另记。未生成发行包，未宣称有性能收益 |

定向测试文件均在 `tests/app/` 下，后缀为 `.test.ts`。

| 范围 | 文件名 |
|---|---|
| 工作区与 CP | diagramWorkspaceCP、diagramWorkspaceSave、diagramWorkspaceTransactions、foldAngleApply、diagramCPEditing、diagramCPEdgeEdit、diagramEditorCP、diagramFoldTransactions、diagramLineEditScope |
| 插入与画稿 | diagramInsertionJoin、diagramInsertionFile、diagramInsertionDrawing、diagramInsertion、diagramManualDeadlines、diagramProjectPreparation、diagramProjectContent、diagramPrecreaseAdvance、diagramPrecrease、diagramSavedSnapshot、diagramStepInsert |
| 文档库与文件 | diagramFilePreparation、diagramLibrarySaveTask、diagramLibraryConcurrency、diagramLibraryBackgroundSave、diagramLibraryAsync、diagramLibrary、diagramColdImportSave、diagramIndexedFile、documentRuntime |

## 未完成事项与再次触发时的排查方向

核对工程代次、历史版本、活动步骤 ID、CP 修订与待提交文字，再按原始来源分别检查文档库和外部文件回执。

## 2026-12-13 追加桌面复验

独立隐藏的 Tauri 调试宿主和 WebView2 158.0.4370.61 使用空数据目录。从界面新建 200×200 折序，打开操作后 CP 的独立折痕编辑器，用直线工具连接两个对角并应用返回。以下证据位于本机 `.runtime/architecture-upgrade-20261213/transactions/desktop/`。常规流程分别在 arcDesk4 的 run-all-Yj7xbw 和 cpDesk35 的 run-all-qMYYr0 通过。

| 检查 | 实测结果 |
|---|---|
| 跨窗口及历史 | 独立编辑器与主图宿主窗口 ID 不同。收到成功答复后编辑器关闭。操作后 CP 由 4 段变为 5 段，撤销回到 4 段，重做恢复谷折及端点。按钮保存后宿主报告成功且主图未保存标记消失 |
| 普通撤销后的旧返回 | 第二个编辑窗口增加相交山折。主图撤销后拒绝旧返回，保留原图 4 段及编辑副本 8 段，副本仍标为未保存。主图重做后恢复已保存状态 |
| 关闭重开 | 主图由宿主关闭、从文档库重开，新的 WebView 显示同一谷折及坐标。对照打开前后磁盘主动保存记录，文档 ID、步骤 ID、前后 CP ID、修订号、操作前 4 段数量及操作后 5 段的 ID、类型、折角和坐标一致 |
| 同号分叉 | 此前重复修订的单测覆盖分离预览笔画。独立折痕编辑器整图返回还需区分撤销后重画的分支，另见[同号分叉覆盖修复及复验命令](ISSUE-20261213-35-cp-return-branch.md)。分叉拒绝和原分支重做后正常采纳均已实测 |

以上未模拟跨窗口回执。异步磁盘失败、外部文件对话框和迟到的保存回执仍按前述定向测试记录，不计入本组桌面实测。

2026-12-13 关联复核见[20261213-19 前端运行依赖与架构检查](ISSUE-20261213-19-architecture-check.md)。

2026-12-28 关联复核见[数字设计保存并关闭](ISSUE-20261228-15-generation-close-save.md)。同样要求确认提交并复查迟到的修改，本次故障发生在原生选址前。
