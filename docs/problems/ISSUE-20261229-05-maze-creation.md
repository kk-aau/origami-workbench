# ISSUE-20261229-05 · 迷宫文字与自绘墙线

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 日期 | 2026-12-29 建档并验证。外站页面首次使用时间待确认 |
| 模块、关键词 | 创作工具、Origami Maze Font、文字、自由绘制。缺少功能入口，无原始异常文本 |
| 当前状态 | 迁移版开发树已接入两种方式并做定向验证 |
| 交付状态 | tauri.135 基础上的本地开发构建，未打包或发布 |

| 日期与输入 | 操作及结果 | 本次结论 |
|---|---|---|
| 2026-12-29 建档，[文字链接](https://erikdemaine.org/fonts/maze/?text=123) | 用户要求在创作工具中使用。原首页无迷宫入口 | 本地 123 和原站按边匹配，桌面导出 FOLD 760 条含纸边线段 |
| 同日，[墙线链接](https://erikdemaine.org/fonts/maze/?maze=xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx) | 11 行交替布置横边与竖边，均为空位 | 还原 6 列 5 行、42 个交点和 0 面墙。桌面导出 FOLD 1810 条含纸边线段 |

## 触发方式和结果

从「创作工具 → 折纸迷宫 → 导入链接」逐个粘贴上述地址。观察文字墙线、自由绘制、立体预览和折痕。任画一笔、撤销、保存重开、导出 FOLD、转入折痕编辑或模拟。预期入口识别来源，平面墙线与折痕一致。修前不存在这两类文档和交互。修后两种输入均可独立编辑。空网格仍有底板折痕。

## 对应文件

| 类型 | 对应文件与职责 |
|---|---|
| 公开参照 | [Origami Maze Font](https://erikdemaine.org/fonts/maze/)、[迷宫字母](https://erikdemaine.org/papers/MazeAlphabet_G4G9/paper.pdf)、[正交迷宫折法](https://erikdemaine.org/papers/MazeFolding_Origami5/paper.pdf)。原站页面只作本机对照，软件运行不请求网站 |
| 输入和算法 | `src/app/mazeDesign.ts`、`mazeText.ts`、`mazeGrid.ts`、`mazeHit.ts`、`mazeFold.ts`、`mazeProjection.ts` |
| 操作和文件 | `src/components/Maze*`、`Generation*`、`src/app/mazeExport.ts`、`mazeFiles.ts`、`src/workers/mazeExport.worker.ts`、`generationTools.ts`、`saveContext.ts`、`src/App.tsx`、`src-tauri/src/desktop.rs` |
| 测试 | `tests/app/maze*.test.ts`、`generationTools.test.ts`、桌面关闭保护测试。下文证据相对本机 `.runtime/maze-1229/`，修前修后摘要见 `hashes.json`、`changes.json` |

## 前因后果

文字与手绘都表示交点之间有无墙。先解析为交替横竖边，再按每个交点四周的连接计算 16 种方向组合，旋转复用六类局部折法。逐段保留 ±90° 和 ±180°，处理重复折线、交点和纸边。立体示意按墙线投影。普通 CP 格式丢失折角，继续编辑应保存设计，交换折角应选 FOLD。

## 与历史问题对比

查阅问题索引、创作工具文档和测试的「迷宫」「文档库」「草稿」「关闭」「后缀」。未见旧迷宫算法回归。

| 历史资料 | 关联与回归 |
|---|---|
| [导航](ISSUE-20261228-10-generation-navigation.md)、[工具选择页](ISSUE-20261228-20-generation-picker.md) | 同一入口的下游，旧三个工具和两个新工具按首次使用加载，独立保留草稿。已回归首页、切换和文件识别 |
| [保存回执](ISSUE-20261228-13-generation-receipt.md)、[后缀校验](ISSUE-20261228-17-hanzi-grid-close-save.md) | 共享保存机制，限定可编辑文件为 `.maze.json`，导出不清除未保存状态。重启复测唯一隐藏稿和多份修改保护 |
| [多层方块](ISSUE-20261229-06-relief-heights.md) | 共用视图和工作区转交，立体形态来源和折法不同。两者并存时确认多稿保护 |

## 解决方法、验证与交付

| 项目 | 结果与证据 |
|---|---|
| 外站对照 | `reference/comparison.json` 104 组字符行为、34 组折痕覆盖与角度比较通过。独立空格的零宽编码仅作字形对照，应用拒绝纯空白文本 |
| 折角 | `pose/results.json` 中 84 组从 CP 沿共边旋转，最大闭合差约 3.87 × 10⁻¹² mm。孤点锁定与小通道组合可能底角外露，界面提示 |
| 桌面交互 | `interaction/run-FoMy4P/evidence/`，画墙、擦除、取消、撤销重做、视角、缩放、非法字符、不同窗口宽度。参数、异常链接和大图导出见 `interaction/run-aStpUx/evidence/` |
| 打开与转交 | `interaction/run-Qjmry6/evidence/`，两份设计和各六种导出经原生宿主落盘，重开设计一致，转入编辑和模拟。Web 构建 `web-preview-WZld3c/` 的 A2+B 导出 1432 条含纸边线段，无页面错误或外站请求 |
| 关闭与重启 | `interaction/run-9KvGiK/`，仅有一份隐藏迷宫稿时保存一次并重开 312。另有数字稿时阻止默认保存其中一份。驱动 10% 时模拟器有运动和折角残差，未验证收敛 |
| 联检 | 共用定向测试 137 项、Rust 关闭相关 3 项、类型和架构检查通过。无安装包和发布操作 |

## 2026-12-29 讲义对照和最终验证

| 触发条件 | 差异及因果 | 修正与验证 |
|---|---|---|
| 用户补充 MIT 第 5 讲图集第 7、9、10 页 | 网格与原站共享，纸张比例相同，三岔口的内部折线不同。第 9 页含一个三岔，第 10 页含六个，不能直接套用在线版实现 | 在 `mazeFold.ts` 加入可选三岔口局部折法。「讲义迷宫」与「三岔示例」都能继续改墙。旧数据与链接使用网站默认，设计文件持久化该选项。分享链接提示网站不支持此折法 |
| 旧自动化只按控件类名查找锁角开关 | 新增开关后匹配两个控件，严格选择器拒绝继续 | 复核脚本改为分别按「锁定无墙交点」与「讲义三岔口」的角色和名称检查。保留旧断言并增加默认值检查。详见 `interaction/run-Oxd0E6/evidence/` |

对照用户图集时只采样线条与角点。墙线第 7、10 页各 49 个位置、第 9 页 12 个位置匹配，讲义折法核验四向三岔口以及三种通道比例的墙高和折角闭合。默认网页折法保留原 34 组对照。详见 `tests/app/mazeLecture.test.ts`、`tests/app/mazeDesign.test.ts`、`interaction/run-kUwC7Z/evidence/`。讲义迷宫有 30 面墙，5 × 4 格，1317 条含纸边线段。三岔示例有 8 面墙，2 × 2 格，451 条含纸边线段。此处的颜色对照不作为物理运动证明。

Windows WebView2 与浏览器开发构建都已复核。工具集定向测试 166 项通过，类型和架构检查通过。13 份设计在最终开发构建下逐字节保存一致，见 `interaction/run-DxdacZ/evidence/summary.json`。其中讲义与网站折法保持独立。

## 未完成事项与再次触发时的排查方向

不支持汉字排版、任意弧形墙或全程无碰撞保证。若示意和折后不符，首先保留原链接与设计，检查通道和锁角参数，再核对 FOLD 折角、模拟器共线合并及实际偏差。详见[操作指南](../创作工具-立方体凸出与折纸迷宫.md)。
