# ISSUE-20261228-21 · 修订字形的本机保存和跨文稿复用

## 概况与发生记录

| 日期与版本 | 用户要求或验证 | 结果 |
|---|---|---|
| 2026-12-28，迁移版开发树及离线总表 | 用户希望自行持续修订字库 | 原稿能保存文稿，重新生成同字仍读取默认字形。已增加个人字库 |
| 同日，隔离桌面宿主 | 在总表修订 12 格「入」，点亮左上角一格，导出备份，退出并在相同数据目录下重新启动 | 端口改变，仍能读取该字形。总表标记、半格掩码、时间和导出记录均符合预期 |

## 触发方式和结果

原流程在网格编辑器手绘一个字后，重新进入总表。旧总表只从模板或本机字体调用 mapGridGlyph，没有个人字形来源。文稿中的修改和同字的默认版本并不关联。此处为用户提出的新工作流，原先保留每份文稿内重复字独立编辑的机制仍然需要。

## 对应文件

| 类型 | 文件／证据 |
|---|---|
| 修改前入口 | [编辑器](../../src/components/HanziGridEditor.tsx) SHA256 `313D7BBA763C9A7D58D7753FC2625248B8A25F3A244C2A855F926EBBB27371C6`，原 [总表](../../src/components/HanziGridGallery.tsx) 为 `EB2807CF997F65CD8F857C044E02CAF0D0DC7DE027284CB5D42F1495CC392542` |
| 宿主基线 | [storage.rs](../../src-tauri/src/backend/storage.rs) 为 `BC534C93B7F03AEB2DB0B84F6BD1D57274BFA8CC31547BE09B456E3DF9DA27C7`，[bridge.js](../../src-tauri/src/bridge.js) 为 `65EF96EB72C2B922CDBFD6D3360833D3CF34D6F8264A8745A8593D9C65FC608B` |
| 新增逻辑 | [字库读写](../../src/app/hanziGlyphLibrary.ts)、[编辑会话](../../src/app/hanziLibrarySession.ts)、[桌面持久化](../../src/app/hanziGlyphNative.ts)、[修字画布](../../src/components/HanziGridStudio.tsx)、[导入导出](../../src/components/HanziLibraryActions.tsx)、[共用编辑网格](../../src/components/HanziGridCanvas.tsx)、[平移镜像](../../src/app/hanziGridTransform.ts) |
| 证据位置 | 本机 `.runtime/hanzi-library/` 下的 before.json、host/before.json、before-kai.json、target-tests.log、rust-final.log、native-check。文档和测试保留复现所需的操作与断言 |

## 前因后果与历史对照

检索字库、网格、持久化、跨窗口、保存、同名设计及创作工具状态。旧的文稿内手绘有独立存储目的，不能为了自动复用而直接改写所有历史文档。桌面宿主端口可变，直接依赖 WebView 源下的浏览器数据库不能保证重启后仍可见。

| 相关记录 | 关系及结果 |
|---|---|
| [16 字形映射](ISSUE-20261228-16-hanzi-grid.md)、[18 半格](ISSUE-20261228-18-hanzi-half-grid.md)、[19 斜笔](ISSUE-20261228-19-hanzi-diagonals.md) | 共用映射与掩码。修字优先读取自定义版本，原模板、旧文档和斜笔连通回归仍通过 |
| [17 保存并关闭](ISSUE-20261228-17-hanzi-grid-close-save.md) | 网格文稿保存和字库备份分开。保留原生保存结果和关闭授权，字库备份不清除原文稿的修改状态 |
| [20 创作工具选择页](ISSUE-20261228-20-generation-picker.md) | 入口和不同工具的未保存状态共享调度。不同工具间切换不移除字库，定向测试及最终开发树的隔离宿主操作通过 |

## 解决方法和保护边界

- 以字符和格数为键。总表点字直接进入自动修订，普通文稿单独编辑，明确选择存入字库才影响以后输入。精修可独立编辑 1/16 格，平移越界时整笔拒绝。
- 桌面用数据目录独立记录 `zhezhi.hanzi-grid-library.v1.json`。普通设置与启动快照不携带整库，数据目录迁移包含该记录。独立页用 IndexedDB。两者可用同一字库 JSON 交换。
- 写入只在事务提交后确认。迟到的读操作不得覆盖新笔画，多次连续修改串行提交，失败保留待写状态并可导出。同字并发冲突由用户选择，导入允许只加新字。空白掩码和删除该条目具有不同含义。

## 验证与交付

最终 TypeScript 检查、Vite 开发构建及架构检查通过。97 项前端相关测试和 4 项 Rust 相关测试通过。Chrome 实测批量选字、12 与 16 格分开保存、修改、翻转镜像、撤销、重做、回读、导入冲突及文稿复用。Tauri 在隔离目录中实际重启，使用测试选址验证原生导出，未手动操作系统文件对话框。未生成发行包。

## 未完成事项与再次触发时的排查方向

先核对当前格数、工作环境、浏览器配置及数据目录。切换浏览器、网页文件位置或桌面数据环境时请先导出字库。单独检查浏览器存储权限、磁盘配额和同字冲突。使用方式见 [汉字网格](../汉字网格.md)。
