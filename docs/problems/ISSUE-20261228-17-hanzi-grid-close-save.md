# ISSUE-20261228-17 · 汉字网格保存并关闭被数字设计后缀限制拦截

## 概况与发生记录

2026-12-28 在迁移版开发树审查时发现并建档。模块为创作工具、关闭确认与原生保存。源码已修复，纯函数和模拟桥接已验证，未打包或发布。

| 日期与版本 | 输入与动作 | 结果及依据 |
|---|---|---|
| 2026-12-28 开发树 | 汉字网格编辑「明」后选择保存并关闭 | 原后缀判断拒绝 `汉字网格-明-12格.hanzi-grid.json`，函数级复现。桌面交互待验证 |
| 同日修后开发树 | 复测汉字设计和数字设计后缀 | 两者通过，普通 JSON、SVG、CP 和伪后缀仍被拒绝 |

## 触发方式和结果

1. 在独立桌面创作工具中切到汉字网格，编辑有效字形，保持输入已确认且设计未保存。
2. 关闭标签并选择“保存并关闭”。预期只为当前确认开启一次保存选址，提交成功且设计干净才可关闭。
3. 按旧代码，进入选址前确定返回“关闭确认期间只能保存当前数字设计。”。该分支不会写盘。普通保存不带关闭令牌，不经过此判定。实际桌面提示、窗口状态及出现频率仍待确认。

## 对应文件

| 文件 | 证据 |
|---|---|
| [desktop.rs](../../src-tauri/src/desktop.rs) | 唯一改动源码，修前 SHA256 `7FBB7DDEB121F9C452B172609C4AD256FE24AA3AD4E2EDB1E084928FF236F102`。新增测试 `generator_close_accepts_only_editable_design_suffixes` 使用合成文件名，无用户工程 |
| [HanziGridEditor.tsx](../../src/components/HanziGridEditor.tsx)、[HanziGridGenerator.tsx](../../src/components/HanziGridGenerator.tsx)、[App.tsx](../../src/App.tsx) | 只读追查设计命名、选址、关闭信号和回执 |
| [bridge.js](../../src-tauri/src/bridge.js)、[desktop_documents.rs](../../src-tauri/src/desktop_documents.rs) | 只读核对同一信号、令牌与单次选址 |
| 本机 `.runtime/hanzi-design/host/` | `before-close.json`、`isolated.mjs`、`close-bridge.cjs`、`close-test.log` 为本轮验证辅助材料 |

## 前因后果

汉字网格的保存路径将关闭确认的 AbortSignal 传给导出桥。桥只有在信号同一且确认有效时才携带请求 ID 和组令牌。原 `desktop_prepare_export` 只接受数字设计的 `.zhezhi.json` 后缀，因此即使令牌有效，汉字设计也无法进入 `begin_picker`。打开路径使用 project 过滤器，该过滤器已支持 json，编辑器按文档内容校验版本和掩码。

## 与历史问题对比

检索问题索引、历史记录、原生桥和测试中的“保存并关闭”、`close_save`、`zhezhi.json`。

| 历史记录 | 关系与复核 |
|---|---|
| [15 关闭选址](ISSUE-20261228-15-generation-close-save.md) | 共享关闭流程。旧问题出在选址授权，本次发生在其上游文件名校验。保留有效文档、当前请求、正确令牌和一次性选址校验。数字保存、取消经模拟桥复核，原生注册表测试本轮未跑 |
| [13 保存回执](ISSUE-20261228-13-generation-receipt.md) | 下游。旧问题出现在写入后，本次发生在写入前。回执隔离和取消测试通过 |
| [16 字形映射](ISSUE-20261228-16-hanzi-grid.md) | 共享编辑器，字形计算不参与后缀判断。未修改算法 |

## 解决方法

仅在原有可编辑设计白名单增加严格的 `.hanzi-grid.json` 后缀。保留文件名合法性检查、绑定与校验等请求限制、选址锁和写入提交检查。SVG 仍只作单独导出。

## 验证与交付

| 验证范围 | 结果 |
|---|---|
| Rust 隔离函数 | 用 rustc --test 抽取实际后缀判断、打开过滤和可写判断及新增测试。恢复旧后缀条件时在汉字文件断言失败，修后 1/1 通过。未访问共用 Cargo 构建目录 |
| 桥与业务 | 通过 Node VM 调用实际 bridge.js，模拟原生 IPC，汉字和数字设计各自保存、取消共 4 项通过，核对令牌和提交。另用 node --import tsx --test 按名称筛选 desktop-bridge、nativeSaveReceipt、documentRuntime、hanziGrid 共 16 项通过，包含文件读取和错误掩码拒绝 |
| 迁移版开发树复测 | 2026-12-28 在项目 Cargo 环境执行 `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline --lib generator_close`，实际编译通过，两项测试均成功。包含精确后缀及待关闭文档单次选址授权。TypeScript 类型检查通过，Chrome 可下载网格文件并重开。未做真实原生选址或打包 |

## 未完成事项与再次触发时的排查方向

### 2026-12-28 追加 · 向心翻色板接入

tauri.133 开发时复查同一后缀门禁。原有白名单仍会拒绝翻色板的 `.oripixel.json`，普通打开与保存不经过此关闭专用校验。现只追加该设计后缀。重新验证 9 个文件名，只有翻色板的正确设计后缀由拒绝变为允许。保留数字设计、汉字网格和一次性选址保护，普通 JSON、CP 与 SVG 不能充当关闭保存。4 项 Rust 宿主测试通过。隔离调试宿主已实测从工具列表取消关闭、保存唯一后台草稿后关闭、再打开并保存，文件逐字节一致。修前 `src-tauri/src/desktop.rs` 的 SHA256 为 `FAAEE9256FBF486BB970C3D2C0D8C7E8E302A885FA51AC844A04999F9C1A0E45`。关联[工具选择页与未保存状态](ISSUE-20261228-20-generation-picker.md)。最终双包验收以发行目录同版本记录为准。

实机仍需核对原生标签关闭、取消、保存重开与多文档关闭。若再触发，依次核对设计后缀、关闭信号、选址授权、提交和最终 dirty 状态。
