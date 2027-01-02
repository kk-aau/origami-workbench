# 自动预折引擎来源

- 上游：https://github.com/zacharyfmarion/ori-studio
- 固定提交：`00b0028dd800deac6e9d142984cab81ce94bfb87`，引入日期：2026-12-10。
- 范围：`crates/oristudio-geometry`、`crates/oristudio-precrease` 完整目录；`third_party/reference-finder/src/core` 和其原始 LICENSE、README、包元数据；预折结果的 TypeScript 数据定义和 References 使用说明。
- 下载通过 GitHub 文件接口按上述提交逐文件获取。上游源码未修改；根目录 Cargo.toml 为两个 crate 的独立工作区适配，原清单在 Cargo.upstream.toml。
- 两个 Rust crate 均为 MIT OR Apache-2.0，作为原生库运行。此副本独立于 `vendor/design/ori-studio` 的历史固定版本，不升级原基础形引擎。
- ReferenceFinder 源自 Robert J. Lang，经 Mu-Tsun Tsai、Omri Shavit 与 Ori Studio 修改。保留上游 GPLv2 许可和 package.json；不对后续修改擅加 or-later 授权。
- ReferenceFinder **独立编译成进程**，不与工作台或 Rust 规划器静态/动态链接。工作台通过标准输入输出发送纸张、目标直线与搜索参数，接收构造直线。独立适配器 `src-tauri/reference-finder/main.cpp`、`native_types.h` 按 GPL-2.0-only 提供，完整源码和构建脚本随对应源码附件交付。
- Windows 编译适配以强制包含完整类型修复 MSVC 的 class/struct 前置声明符号差异；不改搜索算法。使用静态 C++ 运行库，用户无需额外安装编译工具。程序内嵌独立引擎可执行文件，运行时在专属数据目录按 SHA256 校验后提取；不联网下载计算资源。
- 结果调度、本机取消、中文工作区、持久化和折序转换为工作台自有适配层。规划按上游几何证书验证外部构造；正常手动计算不限时，启发式搜索边界、近似误差和未解出目标如实保留。
- 完整副本中的上游 NOTICE/LICENSING 涉及其整个项目，仅作归属追溯，不表示引入所有组件。ReferenceFinder 的原始 `utils.h` 是未参与本机编译的 WebAssembly 控制台依赖；本机程序不编译上游 `main.cpp`。
