# ISSUE-20261229-01 · 横向四字生成尚未使用新验证的折棱替边方案

## 概况与发生记录

| 项目 | 记录 |
|---|---|
| 日期与范围 | 2026-12-29，Windows x64，创作工具、数字设计和重开 |
| 原状态 | 0.13.53-tauri.134 的数字库与后续独立研究数据分开，未接入 2,019 组数字的 2,063 个布局 |
| 触发 | 在软件里重新生成 9053、8008 和 2027，再对照上一轮的独立试验。原软件可正常生成，但不能重现新结果 |
| 版本 | 0.13.53-tauri.135，源码与数字库复算通过，实包证据另附 |

## 触发方式和结果

原库共有 18,516 组数字与等分组合。9053 最低 24 等分 16 层，8008 最低 24 等分 15 层，2027 的 20 等分最厚 14 层。试验给出的对应值是 22 / 12、21 / 13 和 20 / 12。旧界面还会按因数过滤掉 0881 与 8888 的 23 等分，因此这两份工程虽已通过层序复核但无法从数字工作区正常恢复。

## 对应文件与历史依据

原始数据见本机独立试验的最终对照页，SHA256 为 `aae6ba0fc7fc6d253374353c81b35ab540fd67bcd52867f4c88e30f655349e7c`。更新前文件摘要和一万组菜单基线存于 `.runtime/tauri135-package/before-sha256.json` 和 `before-numbers.json`，均不作运行依赖。

## 前因后果与历史关联

| 历史记录 | 关系与保护 |
|---|---|
| [斜折与纸层](ISSUE-20261228-23-number-oblique.md) | 原方案已经能处理非 45° 结构。新增加的几何复用需要按当前字形重新求山谷、层序和显色，不能只改数字标签 |
| [旧设计恢复](ISSUE-20261228-11-generation-restore.md) | 等分选项限制影响已验证的例外工程。保留原纸、起始面和完整 CP 校验，仅为两个已有实证的布局开放 23 等分 |
| [最近生成记录](ISSUE-20261228-09-generation-history.md) | 同字同等分可对应不同布局。新建、历史和旧设计均按实际文档区分，不用新库替换用户打开的 CP |

## 解决方法和保护边界

保留原有全部格网与斜折材料，通过增量索引复用已知的几何。新方案通过本地求解器进行全纸复核。原纸边与成品色界的对应从实际可见纸层提取。折痕图、设计保存、撤销与原生保存均沿用既有通路。

## 验证与交付

### 触发与回归

| 环节 | 复现与处理 | 验证依据 |
|---|---|---|
| 生成库落后 | 旧版对照测试中 9053 的 22 等分未命中，自动给出 24，0006 镜像方案未通过。复用原有 935 组格网和 1,111 组斜折带，另存 17 组仅有起始几何的独立布局 | [解算](../../src/app/numberOrigamiShortcuts.ts)、[入口](../../src/app/numberOrigami.ts)、[回归测试](../../tests/app/numberOrigamiShortcuts.test.ts) |
| 推荐回退 | 首次接入会将 5439 的 25 等分 14 层改为 24 等分 15 层。5795、8316、8748 有同类现象。常用等分变薄后重新进入 2 层容差，挤掉旧推荐。保存原峰值，在当前倍数筛选内确定原推荐，再从等分和层厚均不增加的选项中取优 | [菜单](../../src/app/numberOrigamiDivisions.ts)、[一万组数字和七种筛选](../../tests/app/numberOrigamiDivisions.test.ts)。全部四个旧推荐保留，旧选项无遗漏 |
| 历史标签 | 打开旧 2027 的 20 等分工程，最厚处实际为 14 层，等分栏却显示新库的 12 层。旧工程的折痕和层序仍在，误标来自只查当前生成库。恢复时让当前项读取实际层数，重新生成后恢复库标签 | [工作区状态](../../src/components/useNumberOrigamiTool.ts)、[历史测试](../../tests/app/numberOrigamiHistoryLabel.test.ts)。修复前失败，修复后通过 14→12→14 和 16 层同厚不同折痕切换 |
| 折棱定位 | 从格网或斜折覆盖分区中的实际顶层取得折棱。投影有原纸边重合的部分不标，包含被遮盖的纸边。指示线不参与实际几何或保存 | [定位](../../src/app/numberOrigamiShortcutGuide.ts)、[回归测试](../../tests/app/numberOrigamiShortcutGuide.test.ts)。8008 的第二段对应两条原纸折线，9053 检查遮挡，0284 保留根式坐标并可重开 |

### 复验结果

| 检查 | 结果 |
|---|---|
| 源码 | TypeScript 类型检查通过。数字模块与层序共 60 项测试通过，Rust 创作工具、原生导出、资源定位和关闭保护 6 项通过 |
| [优化方案复验](../../scripts/verify-number-shortcuts.ts) | 2,063 组均重新生成并打开，1,985 组替换旧峰值、78 组新增。对照试验数据，折线、山谷、层序、2,878 段色界与 3,125 段对应折棱一致 |
| [全部组合复验](../../scripts/verify-number-origami.ts) | 0007、2026、2027 单独回归。按每批 100 个输入遍历 0000–9999 共 18,594 个组合。原坐标 CP 及设计往返、精确覆盖、通用接触层序复核均通过。两轮复算只有上述 4 组的推荐选择有变化 |
| 推荐对照 | 1,976 组峰值降低，80 组等分减少，其中 57 组同时降低，合计 1,999 组改善。保留原来每一种可验证等分。手选最高 20 层，默认最高 18 层 |
| 构建 | Vite 8.3.0 首次转换退出 3221226505，未生成可用前端。原日志没有更具体的原因，历史记录暂未找到同因证据。保持输入不变，将构建并发设为 4，Rust 最小线程栈 16 MiB，Node 老生代上限 8 GiB 后成功。未调整应用计算参数，退出原因待确认 |
| 交付边界 | 冻结源码以后的实包核对、版本化归档和交付 SHA256 见本机 `output/tauri-release-0.13.53-tauri.135/` 与 `release/Tauri-0.13.53-tauri.135/`。原始改动清单另存 `changes.json`。静态求解未涵盖连续动作、纸厚及实纸试折。折棱替边不能单独证明全图纸边利用率大于 1 |

### 变更摘要

[数字说明](../四位数字折纸.md)列出菜单、两组 23 等分、定位格、示例和数据结构。改动仅限创作工具数字功能、对应测试、说明和版本选择。旧文件和试验对照页保持不变。以下为冻结前的核心输入 SHA256。


| 输入 | 变更前 | 变更后 |
|---|---|---|
| [desktop-tauri/release.json](../../desktop-tauri/release.json) | `f62bcf4af92ef035ab30d28ab0999bcd7ca2725f5bf6314996529d306adf6784` | `0da74e449a0748e71ab8040baebe4d7fc3e4495a9aff0e2316ae3846d4179714` |
| [desktop-tauri/使用说明.txt](../../desktop-tauri/使用说明.txt) | `0f5f450bdfb780e4fb518ae8ac91f70d30f1643bc375929f44e6bd1a99226bc1` | `2f8b3accf4e5c9f5e0b80186e4cedd1e64d2ba3b6150c1462827fac11a635cce` |
| [docs/四位数字折纸.md](../../docs/四位数字折纸.md) | `d6f1a2434c229d93aa2310dd8fb25d8daab8c5041f23d6fa3de15c9b515ff6d8` | `cb29bf6fa9c5cfaa43089ebcf95091927597cec656fbab9856df3a7af55cf9f5` |
| [scripts/verify-number-shortcuts.ts](../../scripts/verify-number-shortcuts.ts) | 新增 | `8912236be059db5b43b81e57f40dd91e615b34ea280b67ba868b8542792a48c2` |
| [src/app/numberOblique.ts](../../src/app/numberOblique.ts) | `748c087330d44d21369d173962d662a078eca2f6443ad9de6e572d2010c4894b` | `d90472600360674bf7c5d76d617ef26402348f432d12ac6cedaafdaf7dbbb81a` |
| [src/app/numberOrigami.ts](../../src/app/numberOrigami.ts) | `41369ddb98c74979eb45bede2a843f9633b2eb7a78f8c140845567fa94a5203f` | `2630776e7b6a9d521abaf31eaa7193ba77ec5c15b31cb15089e8165121a74e06` |
| [src/app/numberOrigamiDepths.json](../../src/app/numberOrigamiDepths.json) | `e0c76c3f559f23b7d12241a4557c8811a19f6e1c9a0dcb0fe072ce13ac96a705` | `c26673e87ec7263968b4f050215eb4237c46d1d69f1f7456fbeb19b512e6f6af` |
| [src/app/numberOrigamiDivisions.ts](../../src/app/numberOrigamiDivisions.ts) | `26942eae38af908d65300adf881dc55ef26c57265eaf2e990ebde1445a5191c7` | `c966601a3ac0f8582064be0d84324024fedb6a80e5d64f18ca2a142e0f6f0440` |
| [src/app/numberOrigamiPaper.ts](../../src/app/numberOrigamiPaper.ts) | `8f37cb089b531fec52e5fd65cc37026fff4105d35e69c78768b08ea4856c3c7e` | `146343c6628e6c81c63557b7917fe1da156916115dbc90c8e36aedd8136c648a` |
| [src/app/numberOrigamiShortcutGeometry.json](../../src/app/numberOrigamiShortcutGeometry.json) | 新增 | `56e9afd672343b920f6cc86dbd4b387e6b0ff5c1e381a18ce8aade22a8e0f595` |
| [src/app/numberOrigamiShortcutGuide.ts](../../src/app/numberOrigamiShortcutGuide.ts) | 新增 | `d7ac14516ec18e23e1deca2fa0b336d23d0bf2e17fad44a676c33d97e5ce95b8` |
| [src/app/numberOrigamiShortcuts.json](../../src/app/numberOrigamiShortcuts.json) | 新增 | `cb20a8443de3968fbb4985928ec193158addc735e7a4b4dc0b685bf955978f0f` |
| [src/app/numberOrigamiShortcuts.ts](../../src/app/numberOrigamiShortcuts.ts) | 新增 | `9b987511af736248e22f90f16c73403e6714df64e9c96caed165ab0fcd9cbea5` |
| [src/components/GenerationWorkspace.css](../../src/components/GenerationWorkspace.css) | `cb3da3a332a8ee103b9742887145b5a19319563f3de054a2d9d4ad360e1e2ca6` | `a0be63e7e893e7b3b390090e00ea3cc12f604342c2434bec65029b4064d7e678` |
| [src/components/NumberGenerator.tsx](../../src/components/NumberGenerator.tsx) | `995e683d867767e605441a3b88faa94b57557907d4b685ea7bf4abbb9ba55f12` | `bf724021321d60d21f56bb5640ccfdeb4a6ed272bf6040cf4fb90225b6c2f733` |
| [src/components/NumberOrigamiViews.tsx](../../src/components/NumberOrigamiViews.tsx) | `f40ca8b91b061ad11914319716b03b04bf9db6678dfc090d852b5fbb1be59e49` | `2965f4be98d2989215980a010709dfd9cf62abb8070d53d4f2f085a9d9fe25f5` |
| [src/components/useNumberOrigamiTool.ts](../../src/components/useNumberOrigamiTool.ts) | `ab2a085f2f42ffc919bc8b0d136e6a0d0369915a3f2457a267d315e7da093216` | `abcfbe5f460758765c9f1283ef22e1db2ca75e9e9c343c2cd7cbded3ee451175` |
| [tests/app/numberOblique.test.ts](../../tests/app/numberOblique.test.ts) | `064e213732c75eb95ba5c8aedc65f77548d3ccb2ac663e1b7516e6f7c2d0d6db` | `1ae70a78e185c7dda3ae0939ac69381103351d4f4a9d3815565170b905749c09` |
| [tests/app/numberOrigamiDivisions.test.ts](../../tests/app/numberOrigamiDivisions.test.ts) | `7523392f47b3339e135b525559fbf318086f445b851d7ed594554281c1d6c36f` | `01318f3b92fd7b5fb21c90255107f56cd6f056f6327b16607f75b7d4ff79c092` |
| [tests/app/numberOrigamiHistoryLabel.test.ts](../../tests/app/numberOrigamiHistoryLabel.test.ts) | 新增 | `eecc7c340aac5703e2538df0b9de9a25ffff5cb0a3cfd32b96442947ae9fbc19` |
| [tests/app/numberOrigamiShortcutGuide.test.ts](../../tests/app/numberOrigamiShortcutGuide.test.ts) | 新增 | `13255e8ecdb145a62581d0d91be6322407def9b48009ff8eea6738371191a8b1` |
| [tests/app/numberOrigamiShortcuts.test.ts](../../tests/app/numberOrigamiShortcuts.test.ts) | 新增 | `b13a888224fb5b8460db50eda1d76f63a59e0a964cbccf69b276b175899ee18d` |

## 后续关联 · 2026-12-29

[四位数字的纸边改道、厚区与同图换字](ISSUE-20261229-03-number-material-and-layers.md)延伸了折棱替边，补齐 4881 的 24 等分。原有 2,063 个布局保留独立复算入口。
