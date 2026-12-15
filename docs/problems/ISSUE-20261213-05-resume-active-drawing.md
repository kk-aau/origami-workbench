# ISSUE-20261213-05 · 继续绘图停在文档库

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／最后更新日期 | 2026-12-13 |
| 模块、关键词、完整错误文本 | Windows 折序文档库，“继续绘图”后显示“该文件已打开。” |
| 当前状态 | 已修复，四个文档库入口与跨标签激活在调试宿主通过 |
| 修复版本与交付状态 | 迁移版 .124 同期源码，调试宿主，未打包 |

| 发生日期与版本 | 输入／前置状态 | 用户动作与触发结果 | 本次结论及证据 |
|---|---|---|---|
| 2026-12-13，用户桌面截图 | 上次绘图与当前工程相同，3 步草稿 | 点击继续绘图，提示已打开，未见画布 | 截图 668834d9cf618eab1e5651e1ffa98d37.jpg |
| 2026-12-13，隔离 WebView2，desk2 | main-square.diagram.json 放置谷折箭头后返回文档库 | 点击继续绘图，标签未增加，仍无画布，出现已打开提示 | output/playwright/gesture-overhaul-20261213/desk2-controls/resume.json、resume-1.png |

## 触发方式、预期和实际结果

当前工程入口、缩略图及卡片应直接回到原标签的编辑态，保留内存项目、未保存内容与撤销。真实桌面重复打开会激活当前标签，编辑态未恢复。未观察到工程被重载。独立的新存储复现一次。

## 对应文件、因果链及历史比对

DiagramLibrary.tsx 交给 onOpen。DiagramWorkspace.tsx 在有 launchFile 时，无条件请求宿主打开，绕过同一 ID 的继续逻辑。desktop_documents.rs 按 library_key 聚焦已打开窗口并发出 zhezhi-file-already-open。App.tsx 只提示，workspaceFileWindow.ts 又给请求方发出同名事件。与 [外部文件统一打开](ISSUE-20261122-09-unified-file-opening.md) 的入口分发有关，不能取消宿主防止重复实例的保护。与 [文档库状态计数](ISSUE-20261127-02-library-status-count.md) 仅界面相同。核对标签归属、草稿及撤销，其他文件继续由宿主打开。

## 修复、验证、交付和未完成事项

[DiagramWorkspace](../../src/components/DiagramWorkspace.tsx) 的 openDrawingEntry 先按文档 ID 匹配当前编辑实例，resumeCurrent 只关闭文档库并清除提示，沿用内存工程和撤销栈。仅浏览、教学练习、忙碌或删除中不走此捷径。不同 ID 仍由原打开流程处理。Rust 保留按 library_key 去重并通知所属 WebView 的逻辑。[App](../../src/App.tsx) 在所属折序标签尝试恢复，[workspaceFileWindow](../../src/app/workspaceFileWindow.ts) 不再给请求方重复派发事件，避免误开另一个工程。

| Windows 调试宿主，WebView2 158.0.4370.61 | `.runtime/gesture-overhaul-20261213/desk26-tabs.log` |
|---|---|
| 继续绘图、继续上次绘图、打开绘图、继续当前绘图 | 四个入口均返回画布，无重复提示。谷折箭头 ID 一致，WebView 页面数始终为 4。 |
| 从另一标签打开同一作品 | 激活原 main-square 标签，未增加页面。撤销后再重做恢复同一箭头 ID。 |

原始源码摘要见同目录 originals.json。实测使用隔离夹具，未取得用户截图中的三步工程，未覆盖独立系统窗口之间的重复打开、进程重启恢复或发行包。复发时先对照请求方、所属标签和库 ID，再检查编辑态与撤销栈。

2026-12-13 关联复核见[20261213-21 折序工作区的提交、历史、异步保存与跨窗 CP 回写](ISSUE-20261213-21-diagram-transactions.md)。
