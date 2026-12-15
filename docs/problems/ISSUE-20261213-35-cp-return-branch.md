# ISSUE-20261213-35 · 撤销后重画同修订号，旧折痕编辑窗口覆盖折序新分支

## 概况与发生记录

| 项目 | 内容 |
|---|---|
| 建档及最后更新 | 2026-12-13，迁移版 0.13.53-tauri.124 后开发树，Windows 隐藏 Tauri 调试宿主、WebView2 158.0.4370.61，隔离数据与用户目录 |
| 触发与期望 | 新建 200×200 折序，在操作后 CP 的独立折痕编辑器画一条谷折对角线，应用并保存。在第二个编辑器加另一条山折，暂不返回。主图撤销，另开第三个编辑器只画该山折，应用并保存。此时第二个编辑器返回应提示来源变化，保留副本和主图 |
| 2026-12-13 实际结果 | 第一次保存与重画后保存的操作后 CP 具有相同 ID、修订号 1 和 5 段线，前者只有谷折，后者只有山折。旧窗口应用后自行关闭，主图变为两线相交的 8 段。断言要求 rejected，实得 closed。已证实内存中的新分支被覆盖，未据此认定磁盘上已保存的版本也被改写 |
| 原因及范围 | 撤销恢复旧修订，分叉再编辑时能够回到相同修订号。独立编辑器回写只核对工程代次、所属步骤、CP ID 和修订号，无法区分这两份 CP。冻结基线 DiagramWorkspace.tsx 第 1411、1421 行和 workspaceFileWindow.ts 第 12 行已有此条件 |
| 初始状态 | 已复现，待修复并复验原分支重做、同号分叉、正常保存重开及过期回写 |

## 对应文件与前因后果

实测证据位于本机 `.runtime/architecture-upgrade-20261213/transactions/desktop/run-editor-pkdOPj/` 的 run.json、branch.png、older-editor.png、branch-after.png 和 branch-after-tabs.json。桌面验证通过真实 UI 操作，读取隔离库中主动保存的版本及各窗口的显示结果。未注入工程或伪造会话回执。

| 文件 | 改前 SHA256 |
|---|---|
| [回写事务](../../src/app/diagramWorkspaceCP.ts) | `de4c0f6de22db6c42c2577dd77d5b122f874610769aa5b9fadbD0edd76ab599a` |
| [窗口载荷](../../src/app/workspaceFileWindow.ts) | `20580675fd9fa0105f90f366430fa336f9fb2bc33338b007be05e5af681ed5ac` |
| [事务回归](../../tests/app/diagramWorkspaceCP.test.ts) | `1ca80572db5128c211a29f7e9131b9c1745a3b2f1045fa4196b9c66a5eaf042d` |

## 与历史问题对比

| 旧案例 | 关联、区别与需复核的保护 |
|---|---|
| [分离预览笔画](ISSUE-20261206-04-cp-popout-strokes.md) | 同样会在撤销重画时复用修订号。该入口已识别不可变 CP 文档，独立折痕编辑器整图返回尚未使用这项保护 |
| [应用并返回](ISSUE-20261201-01-cp-apply-return.md) | 旧问题是成功返回后关闭确认。保留成功才关闭的应答约定，拒绝时保留编辑器、线段及脏状态 |
| [纸张外观](ISSUE-20261201-13-workspace-paper-appearance.md) | 保留折序与编辑器之间既有外观隔离和无变化不提交的行为 |
| [折序事务拆分](ISSUE-20261213-21-diagram-transactions.md) | 桌面复验发现，普通撤销导致修订号变化时能拒绝，撤销后分叉时发生漏判。两种情况都需独立核对 |

## 解决方法和保护边界

打开副本时，来源窗口在原会话目标中记录 [diagramCPDocumentVersion](../../src/app/diagramCPStroke.ts) 返回的不可变 CP 文档标识。回写时先校验窗口、工程代次和忙碌状态，完成待提交的输入，再从当前工程取同一 CP 核对标识。标识不匹配时直接拒绝，保留原编辑器。其余情况仍调用 [applyReturnedDiagramCP](../../src/app/diagramCPEditing.ts) 检查修订号、步骤归属、共享操作前 CP 及折线联动权限。

来源窗口使用 [App.tsx](../../src/App.tsx) 已持有的会话目标，接收端无法用返回文档自行指定来源标识。标识只在当前进程内比较，不写入工程，也不保留额外整份 CP。撤销后重做至原 CP 或单改步骤标题会保留该标识。窗口载荷里的可选 adoptionNotice 供另一项采纳提示使用，与身份校验无关。

## 验证与交付

2026-12-13 修复后，以下检查通过。日志、截图、窗口状态与独立数据都在本机 `.runtime/architecture-upgrade-20261213/transactions/desktop/`，每次运行的 run.json 记录测试宿主、前端构建、逐步观测及异常。

| 检查 | 结果与证据 |
|---|---|
| 修复前后生产事务 | 新回归先对未修复代码运行，4/5 通过，同号分叉报 Missing expected exception，原分支重做可提交。修复后两项均通过，另验证标题保留、拒绝前后完整工程与编辑副本深比较。见 regression35-before.log、regression35-after.log |
| 旧例与类型 | 8 个文件共 56/56，零跳过。覆盖共享 CP、插入、异步保存、纸张外观及撤销后折角。tsc 覆盖 src 和新增回归文件，退出码 0。独占桌面前端构建成功，有大分块警告。见 tsc35.log、build35.log |
| 同号分叉 editor | 改前 arcDesk4 的 run-editor-pkdOPj 失败。改后 cpDesk35 的 run-editor-OtwChi 通过。旧窗口提示“来源 CP 已修改”，8 段和未保存标记保留。主图维持 5 段、已保存，库内主动保存记录复读一致。见 branch-rejected.png、branch-after-tabs.json |
| 重做原图 restored | run-restored-i2GYdS 通过。第二窗口已画山折，主图撤销再重做，窗口正常回写并关闭。主动保存后的操作后 CP ID 不变，修订号 1 变 2，8 段线 ID、类型和端点与编辑器一致，山谷折角分别为 −180°、180° |
| 普通撤销及重开 all | run-all-qMYYr0 通过。修订号不同的旧编辑器也被拒绝，主图恢复已保存分支，关闭后从文档库重开。复核结果见[折序事务](ISSUE-20261213-21-diagram-transactions.md)。三组新宿主均无页面异常 |

在迁移版目录执行的复验命令如下。构建目录为本次独占输出，脚本使用已构建的调试宿主，分别启动隐藏应用和独立数据目录。

```powershell
. ./scripts/toolchain-env.ps1
$d = '.runtime/architecture-upgrade-20261213/transactions/desktop'
$build = '.runtime/gesture-overhaul-20261213/cpDesk35'
& ./node_modules/.bin/tsx.cmd --test --test-concurrency=3 tests/app/diagramWorkspaceCP.test.ts tests/app/diagramWorkspaceTransactions.test.ts tests/app/diagramWorkspaceSave.test.ts tests/app/diagramCPEditing.test.ts tests/app/diagramEditorCP.test.ts tests/app/paperPatterns.test.ts tests/app/diagramInsertion.test.ts tests/app/foldAngleApply.test.ts
& ./node_modules/.bin/tsc.cmd -p "$d/tsconfig35.json" --pretty false
& ./node_modules/.bin/vite.cmd build --outDir $build
node "$d/desktop.cjs" $build editor
node "$d/desktop.cjs" $build restored
node "$d/desktop.cjs" $build all
```

## 未完成事项与再次触发时的排查方向

本次实测使用新建绘图、真实折痕编辑窗口和文档库，未在本组测试里另行重放教程录制、练习和外部文件另存，也未打包。再次触发时同步保留源会话、步骤与 CP 身份、原分支与新分支的线段记录、主动保存时点及窗口脏状态。

2026-12-13 关联复核见[20261213-39 参数修改弹窗打开时，宿主仍能撤销来源](ISSUE-20261213-39-parameter-window-history.md)。
