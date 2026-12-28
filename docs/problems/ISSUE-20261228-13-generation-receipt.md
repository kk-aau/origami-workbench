# ISSUE-20261228-13 · 桌面保存数字设计已写入却没有回执时间

## 概况与发生记录

2026-12-28 在迁移版 0.13.53 开发树验收时发现并建档。Tauri 原生导出、保存回执与上次保存时间，未出现异常文本。源码已修复，真实桌面开发版写盘和回执时间复测通过。未打包、未发布。

| 日期与版本 | 操作与输入 | 实际结果 |
|---|---|---|
| 2026-12-28 开发树 | 隔离原生开发版进入创作工具，保存默认 2026／24 完整数字设计 | 目标 JSON 已存在，原生返回未绑定的 `binding:null`，回执时间为空 |
| 2026-12-28 修后开发树 | 从工作区选项保存 2026／24 | 写入完整设计后 `savedAt` 有值 |

## 触发方式和结果

在创作工具中选择“保存设计”，原生提交后检查目标文件，再查看宿主上次保存时间及当前编辑器的保存详情。预期只在原生写入成功后更新当前结果的时间和位置。实际文件写入成功，但回执未记录。尚未观察到磁盘文件损坏。

## 对应文件

| 类型 | 文件、修复前 SHA256 与证据 |
|---|---|
| 原生返回 | [desktop.rs](../../src-tauri/src/desktop.rs) 原第 365 行，`E6F99A04725076B3643FF9DBCFF7A23AAD05472C51C05E97A10794252227637D` |
| 前端登记 | [nativeSaveReceipt.ts](../../src/app/nativeSaveReceipt.ts) 的 `rememberNativeSave`，`80664D1D94B54AC7033AF6F46FF7E5ECBE74CD0D4F03E7140ED756163EFB84FA`。[NumberGenerator.tsx](../../src/components/NumberGenerator.tsx) 传入条目 owner |
| 测试与现场 | [回执测试](../../tests/app/nativeSaveReceipt.test.ts) 修复前为 `F2B1382ACA17871B27904C4CB335115DD1D634DC640143248292D156EF37F02A`。本机 `.runtime/auto-generation/main/native-base/exports` 有测试 JSON，`.runtime/auto-generation/issues/before-recovery.txt` 及 `before-bridge.txt` 记录源码基线 |

## 前因后果

`saveNumberOrigami` 将完整设计作为无工程文件绑定的独立导出提交，Rust 把可选绑定序列化为 null。回执层检查 `result.binding!==undefined && result.binding!==owner`，将 null 当成了另一个所有者，直接返回。已有生成回执单测使用省略 binding 的对象，未覆盖原生序列化的显式空值。

## 与历史问题对比

检索索引、[多作品与窗口](../多作品与窗口.md)、回执测试及桌面导出，关键词包括最近一次保存、路径、binding、savedAt、owner、cancelled。

| 记录 | 关系及差异 | 需复核的旧保护 |
|---|---|---|
| [20261214-11](ISSUE-20261214-11-shell-save-context.md)、[20261214-07](ISSUE-20261214-07-save-scope.md) | 共享原生提交回执及路径隔离。新入口没有工程绑定，真实返回值与原测试对象不同 | 有绑定时必须匹配，路径不进入宿主快照。取消、打开、下载和失败不得刷新成功时间 |
| [同期最近生成](ISSUE-20261228-09-generation-history.md) | 同一保存回调。浏览器未确认写入却清标记，本次为原生已提交却漏记回执 | 不同结果各自保留状态，不能冒用其他条目的时间和路径 |
| [工作区选项](ISSUE-20261228-12-generation-options.md) | 后测通过选项提交保存 | 先确认命令送达，再核对写入和回执 |
| [关闭前保存](ISSUE-20261228-15-generation-close-save.md) | 独立保存已提交，但在关闭确认中保存会在选址前受阻 | 没有写入的操作不得刷新时间 |

## 解决方法和保护边界

`rememberNativeSave` 仅为 `generate-file` 允许显式空绑定，继续兼容省略 binding 的旧桥。仍须有 saved 状态、有效路径和当前条目 owner。非空绑定与 owner 不符仍拒绝登记，其他保存种类沿用原判断。保留编辑器内路径隔离。

## 验证与交付

| 验证项 | 结果 |
|---|---|
| 修改前实际写盘与回执 | 隔离 Tauri 开发版已复现，原生调试选址，无用户文件 |
| 修后写盘与时间 | 本机 `.runtime/auto-generation/main/native-verify/exports` 实际写入 2026／24 设计，JSON 大小 261,711 字节。宿主 `savedAt` 有值，界面已显示回执时间和文件位置 |
| 针对性测试 | `main/tests.log` 已通过生成页显式空绑定、拒绝其他工程绑定、取消保留旧回执和按结果隔离时间与路径的测试 |
| 最终开发检查 | 前端定向 82/82、Rust 文档宿主 23/23，类型检查、架构检查与开发构建通过。隔离桌面验证了取消关闭和确认保存，未另行操作系统选址框的取消按钮 |
| 发行状态 | 未打包、未发布 |

## 未完成事项与再次触发时的排查方向

同时核对原生返回、浏览器桥转交、记录所有者及宿主元数据。区分真实写入失败、未记录回执、宿主未刷新和另一个结果已被选中。
