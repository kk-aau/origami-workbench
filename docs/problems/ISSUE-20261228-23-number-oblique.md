# ISSUE-20261228-23 · 横向四字的方格模型无法表达非 45° 转折，厚区难以分散

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈、建档及更新 | 2026-12-28 |
| 模块与关键词 | 创作工具、横向四字生成、纸张等分、斜折、角平分线、显色和层序 |
| 当前状态 | 已复现并在迁移版开发树通过专项复核。原反馈为构造质量问题，无报错文本 |
| 修复版本与交付状态 | 基于 0.13.53-tauri.133 后的开发树。源码、离线预览和试折资料已完成，未生成新安装包或便携包 |

| 日期及输入 | 操作与触发结果 | 结论 |
|---|---|---|
| 2026-12-28，四位数 2027 | 旧工具自动使用 24 等分，最高 20 层。提供的整格定位参考图为 20 等分、16 层，带七段特殊斜线 | 旧材料网格不能表示关键斜折。独立重建后，参考结构静态闭合，109 个原纸面、918 对重叠关系和 184 个分区通过 |
| 同日，用户补充[姜祯致的设计分析](https://mp.weixin.qq.com/s?__biz=MzI3NTMzNDM5NQ==&mid=2247485286&idx=1&sn=6d3317f2c9b2735f21001e642cb4afaa&chksm=ea8da1a8a291523b50b86bf36b5f5ec8b2f924fe20ca486be3ed34bc16f5b42937c47b95896f#rd) | 研究方向改变、纸层叠加和插带分配，另验角平分线能否使用 | 斜率 1∶2 和 1∶3 的共用结构与 22.5° 结构分别处理。折角功能和成品分支用纸可借鉴，文章未提供四位数字的现成折法 |
| 同日，0284 与 0287 | 检查带根式的原纸点及投影，原坐标 CP 序列化原先会截到小数点后十位 | 保留原坐标的往返精度，验证 27 等分的 0284 含 8 段角平分线，24 等分的 0287 含一段 |

## 触发方式和结果

| 项目 | 内容 |
|---|---|
| 环境与前置条件 | Windows，迁移版的创作工具或折痕编辑器快捷入口。一张正方形双色纸，字色面朝上 |
| 可复现操作 | ① 输入 2027，自动生成并手选 21、22 等分。② 开关网格，查看端点、折后接缝与厚度。③ 保存完整工程再打开，另导出原坐标 CP。④ 送入折痕编辑器计算平折。⑤ 输入 0284 并选择 27 等分检查角平分线 |
| 预期结果 | 保留输入与方纸等分，15 × 5 字形完整，无纸面越界、穿插或反色。手选方案峰值不超过 20 层，减少最高厚度，清楚提示打线面 |
| 原结果 | 水平、竖直和 45° 格线限制了转向方法。2027 的 20 等分结构不在旧库。用每个三角区一个层数描述真正的斜折时会遗漏区内深度变化 |
| 本次结果 | 2027 自动 20 等分最高 14 层，21 与 22 等分均为 12 层。2026、2028、8888 在 24 等分均为 14 层。矩形覆盖与实际顶面显色逐区核对 |
| 范围 | 只改数字生成、相关工程恢复与原坐标 CP 的数值输出。保留常规网格、旧 v2 文件、通用平折及其他编辑入口。用户原图与历史发布目录保持不变 |

## 对应文件

| 类型 | 入口及作用 |
|---|---|
| 输入与夹具 | 原图 SHA256 为 `8282B9C2F4897A669F4A218BC616CC24C17347171E817F8B30D124AD4D7768E7`，不附原件。测试使用数字、网格参数和匿名小型布局 |
| 排查入口 | [生成流程](../../src/app/numberOrigami.ts)、[纸层约束](../../src/app/numberOrigamiLayers.ts)、[纸面数据](../../src/app/numberOrigamiPaper.ts)、[编辑器平折](../../src/app/numberOrigamiAnalysis.ts) |
| 数据与算法 | [构造说明](../四位数字折纸.md)、[带状布局](../../src/app/numberObliqueBand.ts)、[面片与区域](../../src/app/numberObliqueOverlay.ts)、[层序验证](../../src/app/numberOblique.ts)、[根式验证](../../src/app/numberObliqueRadical.ts) |
| 可重跑检查 | [完整验证脚本](../../scripts/verify-number-origami.ts)、[代表方案与损坏工程](../../tests/app/numberOblique.test.ts)、[局部改折](../../tests/app/numberObliquePatch.test.ts)、[纸面与厚度](../../tests/app/numberOrigami.test.ts) |
| 本机证据 | `.runtime/oblique-main/` 中的 `full3-*.csv`、`tests5.txt`、`tsc-final.txt`、`ts-tests.log`、`web-check.log` 和 `desktop-check.log`。另有 `debug-b030d51b19ca483a834d5b0f678ca2eb/` 中的隔离桌面测试记录。临时目录不属于应用运行依赖 |

## 前因后果

原格网用单位正方形和格心定义纸面。每一小片只能在水平、竖直和 45° 方向之间反射。参考图中，从 (10,2) 到 (15,7) 的一段沿折后读图方向从 (6,3) 到 (13,4)。两个向量的长度相同，第二个向量的水平跨度大于旧格网沿该路径能传递的跨度。因此只改变折痕颜色、扩大格数或把斜线直接叠在旧 CP 上都不能表达这一转向。

在同一折痕上可能存在多种合法层序。参考重建时曾出现合法却缺四格笔画的层序。先把目标颜色写入求解约束，再从每个正面积分区的顶面复算颜色。预览、厚度和工程层序使用同一次真实求解。

## 与历史问题对比

按“数字设计、显色、纸面、折痕、起始面、斜折、网格、22.5°”核对旧问题索引、数字工具说明及测试。下列问题涉及相同入口或验证环节，根因分别处理。

| 关联记录 | 关系、边界与复核 |
|---|---|
| [09 最近记录](ISSUE-20261228-09-generation-history.md) | 下游。相同输入和等分可以有不同 CP，v2 与 v3 设计仍按整份文档区分。未保存历史回归通过 |
| [11 设计恢复](ISSUE-20261228-11-generation-restore.md) | 共享机制。v3 复核折痕、原纸点、起始面和完整层序。重开保留文件原名、作者和标注。删除起始面、修改折痕或损坏记录后拒绝复用 |
| [12 工作区命令](ISSUE-20261228-12-generation-options.md) | 共用打开与保存入口。未修改命令分发。测试覆盖工作区保存重开与快捷入口，不外推系统弹窗全部路径 |
| [14 双色纸](ISSUE-20261228-14-generation-paper.md) | 下游。v2 与 v3 共用正反色样和单色图像，桌面编辑器已显示正向绿色数字 |
| [20 工具选择页](ISSUE-20261228-20-generation-picker.md) | 入口保护。进入创作工具先出现工具列表，主动选择后才会生成示例，桌面、浏览器验证通过 |
| [22 汉字平折候选](ISSUE-20261228-22-hanzi-flat-layer-replay.md) | 层序与可见色风险相近。本次仅复用未变动的数字设计证据。未修改通用候选补全，也不宣称已解决汉字裸 CP 的首解问题 |

## 解决方法和保护边界

| 环节 | 实现及保护 |
|---|---|
| 方纸与角度 | 在共用斜折区周围布置折叠带。横纵方向同时调整，保留正方纸。常规几何还可独立或联合替换 2 × 2 三角区、角平分转折及纸角。只在不同面发生折转处画线 |
| 静态验证 | 先核对纸边、连通性与面片等距变换。原纸投影与 300 个比色三角形求精确分区。比色用的虚拟面不计入纸层、铰链或导出。检查全部上下关系、过折线、折口嵌套和顶层色 |
| 数值 | 对 √2 坐标以半格整数系数比较长度与面积，并验证表示为二进制数后交点和沿边次序一致。原坐标 CP 使用可往返数值，默认居中缩放导出保持原规则 |
| 选择与交互 | 实测峰值按等分升序入索引。优先常用等分，若多出至少 3 层则选更薄一组。手选格数不静默改变。热图用实际分区扣除孔洞，斜线悬停按缩放后屏幕距离判断 |
| 存档与降级 | 新记录为 v3，重建后逐段比对。显式约束、改变起始面、已编辑 CP 交回通用计算。裸 CP 仅有几何与山谷，不携带层序。手动平折未引入时限或节点上限 |

## 验证与交付

| 验证项 | 结果和证据 |
|---|---|
| 所有已验证组合 | 10,000 个输入，18,516 个数字与等分组合。均在单张方纸上通过原坐标 CP 和 JSON 往返、独立反射、正面积区域、通用接触校验和完整纸面发布。每组菜单层数一致 |
| 层数与角度 | 自动推荐最厚 12 至 18 层，所有已存方案最厚不超过 20 层。全部组合含非 45° 折线，11 套含 22.5° 或 67.5° 线。原有 17,511 个组合中，17,418 个峰值下降，93 个持平 |
| 回归 | 77 项相关测试通过，覆盖原始格网、等分、局部复用、错误证据、原坐标格式、颜色及图纸。项目与定向测试 TypeScript 检查通过 |
| 浏览器 | 快捷入口、倍数、停止生成、全角前导零、三种预览、下载与重开通过。复查中发现快捷入口在筛选 7 的倍数后仍提示全局推荐的 20 等分，已改为提示当前筛选范围中的 21 等分，并通过浏览器回归。独立预览在浏览器断网测试下可生成、导出并打开保存文件 |
| 调试宿主 | Tauri 隔离数据目录。2027 / 21 的三个文件真实落盘，重新打开后保存的 JSON 全部字段一致，键顺序可变。编辑器显示“计算完成 · 纸面已确认”。0284 / 27 的原坐标 CP 逐段相同且工程可重开 |
| 试折资料 | 10 张横版 A4 的页面文字、180 mm 方框和实际山谷端点已核对。未做实体打印和手工折叠 |
| 交付状态 | 开发树和本机试用资料。未打包、未发布，不会覆盖 .133 |

## 未完成事项与再次触发时的排查方向

尚未验证连续折叠动作和真实纸厚。4881 的 24 等分没有入库，现有 25 至 28 等分可用，不能断言其他构造全都无解。复查时先固定输入和等分，再核实原纸坐标、起始面、交点顺序、最厚区域和层序记录。若裸 CP 重新求解显色改变，需先确认是否保留了原设计的层序。

<details>
<summary>本次源码、数据和关联记录的 SHA256 快照</summary>

| 迁移工程相对路径 | 修改前 SHA256 | 修改后 SHA256 |
|---|---|---|
| [docs/problems/INDEX.md](../../docs/problems/INDEX.md) | `7D33DA5ADC34C45E8BC9364C113E5DE629086EB677717FFA2D68DF73BE3A8AD7` | `CF23DD6C9E2C33E8FA29E6E33BAD4E338B957FE822B7A66B0D1AADB457878986` |
| [docs/problems/ISSUE-20261228-09-generation-history.md](../../docs/problems/ISSUE-20261228-09-generation-history.md) | `6641D9AEA970B639B85755EFCDF59FC963984A9612A77F2C05468D2834E08442` | `A8211B9EF0380BF36D9771E5F61F0D912402799568C0476CD04DD6483D7E0439` |
| [docs/problems/ISSUE-20261228-11-generation-restore.md](../../docs/problems/ISSUE-20261228-11-generation-restore.md) | `1B5F42222E1D4DE73232CDC8A204FC6948021B5580CECAE2525CADAC29544325` | `370BCF7F12FC2DAE24AEB038164EB3C643F955FC24CA5D8A34AE880AC7B117DE` |
| [docs/problems/ISSUE-20261228-12-generation-options.md](../../docs/problems/ISSUE-20261228-12-generation-options.md) | `2F21D89F9AF59BC36C440E22E2833F2B001B5AC005754FB360B3B71E49471AD0` | `EE6CDFD449EE50C0B196D086AE0AD42914C38D1ECC5339D96D819EF6C265A5C0` |
| [docs/problems/ISSUE-20261228-14-generation-paper.md](../../docs/problems/ISSUE-20261228-14-generation-paper.md) | `5D1AC8C1F4037BDCA816D8843B1C4F41E8AABB4883E0D242E92314F299230FBE` | `3B5A2D88094A15D3446429461176AE67BF06E14DB72D07DBF8B3F42072495C1D` |
| [docs/problems/ISSUE-20261228-20-generation-picker.md](../../docs/problems/ISSUE-20261228-20-generation-picker.md) | `B7EE0D6FDE76A835EE11D63443CC7BE1E0181960C0303AFB5A952429CB42C925` | `7439D86D4EAE97AE9C3154F4A3663B3DC16BA280AC87CEAE163D61454D6CFD3D` |
| [docs/problems/ISSUE-20261228-22-hanzi-flat-layer-replay.md](../../docs/problems/ISSUE-20261228-22-hanzi-flat-layer-replay.md) | `72786AC0EC130FEC7DFAF627D82D1B1B97B89E38A3F0D69DC48490D86A32F3A1` | `7D5D912588477CF480FDADD4541330D7D916651CAD4F74C446F42F3E3C845436` |
| [docs/四位数字折纸.md](../../docs/四位数字折纸.md) | `71148A2AEB280EE9008CD35F534F7802720722DBC9FA522D74508A33AB4E17B0` | `D6F1A2434C229D93AA2310DD8FB25D8DAAB8C5041F23D6FA3DE15C9B515FF6D8` |
| [scripts/verify-number-origami.ts](../../scripts/verify-number-origami.ts) | `4904692140F3E98A87A5CE9B8A2EF30C3FE3FFAC4BFC6F207B5EB18BB32FA992` | `C97B72105B1D81C2A9852A99C95F29C103D4B670922DF44A5E60CF18A234D195` |
| [src/app/numberOblique.ts](../../src/app/numberOblique.ts) | 新增 | `748C087330D44D21369D173962D662A078ECA2F6443AD9DE6E572D2010C4894B` |
| [src/app/numberObliqueBand.ts](../../src/app/numberObliqueBand.ts) | 新增 | `CCA9CC91BF5B5EAF8167EA23120F066679D92FAE7DC3C23AEBE7EAC058D8A1AA` |
| [src/app/numberObliqueChoice.ts](../../src/app/numberObliqueChoice.ts) | 新增 | `B46E7703259DD591A15148D274FB1474B80F6CCBDD11B00F6A43991E1443BB03` |
| [src/app/numberObliqueCorner.ts](../../src/app/numberObliqueCorner.ts) | 新增 | `A21C88FB79EFEDD5ADD838B0FDF544CC044FF70B5E505169F98DD5DAE298D83F` |
| [src/app/numberObliqueIndex.json](../../src/app/numberObliqueIndex.json) | 新增 | `0DC346879EC79EC7A7B4E9983225A1A5F675BDE3AFC796241C13B7A3006FC5CB` |
| [src/app/numberObliqueJunction.json](../../src/app/numberObliqueJunction.json) | 新增 | `8DBEFA7AC70CF95C2AC676745088323E48E9F006FCFB744F6B006B98E0A2EB0B` |
| [src/app/numberObliqueNet.ts](../../src/app/numberObliqueNet.ts) | 新增 | `6A914A707742058A7BCBE8754EADDBE498D28DA1A2514F4A995683449AC7E923` |
| [src/app/numberObliqueOverlay.ts](../../src/app/numberObliqueOverlay.ts) | 新增 | `DDFF4530E462CDE1BA03E7FAA2994C425308736321F8AA999E26B5C5E1326069` |
| [src/app/numberObliqueParts.json](../../src/app/numberObliqueParts.json) | 新增 | `7C0D305AAA493DC9B9DFA235A3087F080E41E369571B287E2323A5BE1EF3A2EB` |
| [src/app/numberObliqueParts.ts](../../src/app/numberObliqueParts.ts) | 新增 | `B071E7530C518738D5FC0EB3AD44823104C88E635EA2F7117A6BECF707D46830` |
| [src/app/numberObliquePatch.ts](../../src/app/numberObliquePatch.ts) | 新增 | `BB5FB2CE91B24519C99CCE3F82F07E22E91BAC5F6890393711D48CED8FD3AF85` |
| [src/app/numberObliqueRadical.ts](../../src/app/numberObliqueRadical.ts) | 新增 | `A9841CE43D2B0447C54ABF948FEF1A432260825E7F3B74100A8B1ED310FB5839` |
| [src/app/numberObliqueTurn.ts](../../src/app/numberObliqueTurn.ts) | 新增 | `241B6D73B1A7399C8B1562ECE41F5A54CDA5CF526C5544C3DEC537C1FF5B38CB` |
| [src/app/numberOrigami.ts](../../src/app/numberOrigami.ts) | `84F386F3A4113F08871F97638D11B06C6D380328354340F26FD63D222EAB279E` | `41369DDB98C74979EB45BEDE2A843F9633B2EB7A78F8C140845567FA94A5203F` |
| [src/app/numberOrigamiAnalysis.ts](../../src/app/numberOrigamiAnalysis.ts) | `209F36D8489E47F0D9CB5FA32F80D7FA46E7791018258D8D298CCBE40BDAD2D4` | `5700230B7E57E5AF84BFF040A894095A812001C2DF9177025B59F727044A1871` |
| [src/app/numberOrigamiDepths.json](../../src/app/numberOrigamiDepths.json) | 新增 | `E0C76C3F559F23B7D12241A4557C8811A19F6E1C9A0DCB0FE072CE13AC96A705` |
| [src/app/numberOrigamiDisplay.ts](../../src/app/numberOrigamiDisplay.ts) | 新增 | `8FCB3BAF15113EC33075BD5994D9DD1BF6385FA97ED8BD1B56236626BAB87531` |
| [src/app/numberOrigamiDivisions.ts](../../src/app/numberOrigamiDivisions.ts) | `4D965C936F3E6FAB3849B1EE7AED6B70F2167E84EAEEEA480CF845D05FBAEAAB` | `26942EAE38AF908D65300ADF881DC55EF26C57265EAF2E990EBDE1445A5191C7` |
| [src/app/numberOrigamiImprove.ts](../../src/app/numberOrigamiImprove.ts) | `096F6AE5A18A8E432CAADBAAD57648A1D04D5675E9F0F6E3325DD4E88039D070` | `82C73259EDDE3320AB4C6704A570AA348869F28A5FEC3637CCCA40C3D0949F9F` |
| [src/app/numberOrigamiLayers.ts](../../src/app/numberOrigamiLayers.ts) | `D1CF1AE7174C9828621E8E1642282655A54DBC16613D5857CCC10A78E9C47522` | `BCEDCBC78B60D0FFAE89DF7A2A786467E3FD01CBD098A69FA1E1FA69FB9794CC` |
| [src/app/numberOrigamiLayout.ts](../../src/app/numberOrigamiLayout.ts) | `B11BCE64F60E8B6D908B381C5BFCFF0AFBA5DB01D2D98124FF7704A4EA136FDE` | `8D7B58D22EA61BCA7F5380C6416051670D0F3E492929C76531BC0F30E53BACC3` |
| [src/app/numberOrigamiLayouts.json](../../src/app/numberOrigamiLayouts.json) | `6DE901145606504FC0CFFD2CA5294D2570DFFF00266B3406F55377130393BB7E` | `D77F196E100C8FD82A35266DC4BCA61F7880BF5F80C7FAEDD5F62509465630B3` |
| [src/app/numberOrigamiPaper.ts](../../src/app/numberOrigamiPaper.ts) | `2683F00D26688DB4A990ADA2E67A732930800390B1EEAC2CD8C16CAA09903013` | `8F37CB089B531FEC52E5FD65CC37026FFF4105D35E69C78768B08EA4856C3C7E` |
| [src/app/numberOrigamiPaperGuide.ts](../../src/app/numberOrigamiPaperGuide.ts) | `8B02FF35A28550C8BB3C41FA601BA3D134A4B541898CE03243E48ADAACF40CA5` | `44223FBFFF984E1BC04621EB84B1928FBB8A543CEB80912CF14182BF22126757` |
| [src/app/numberOrigamiSheet.ts](../../src/app/numberOrigamiSheet.ts) | `536285DE31853BFF459FEBC201B31B4BA57057D68DEF5D71C1A7B93CC238DC8B` | `92DCFB0BA1183ECB1D0DA1BF947ECE551B6631C8BEC2CB777FE6ED471B3F47FA` |
| [src/components/NumberGenerator.tsx](../../src/components/NumberGenerator.tsx) | `B04BE6712DC8C120B4D62487381F179F2E14302956D8D436DB3216039AFD2B41` | `995E683D867767E605441A3B88FAA94B57557907D4B685EA7BF4ABBB9BA55F12` |
| [src/components/NumberOrigamiDialog.tsx](../../src/components/NumberOrigamiDialog.tsx) | `A334743F0D01C17D7FF70584430C1D5DC9D9B24108B774DF6F1E75F5AE941E23` | `5A1E51B9B5A1B8FF585B1EAAB7A29B104811B1A37E68EFE7632380C74310C207` |
| [src/components/NumberOrigamiViews.tsx](../../src/components/NumberOrigamiViews.tsx) | `7DB4E16F37064D40D958BE0ACDA38EAE8DBC9D976045D17442B085BC4F5881B6` | `F40CA8B91B061AD11914319716B03B04BF9DB6678DFC090D852B5FBB1BE59E49` |
| [src/components/useNumberOrigamiTool.ts](../../src/components/useNumberOrigamiTool.ts) | `57B3AFB13419E85CC88F705CC1C5E767890FF7ED50E32074638511E01BEC86BD` | `AB2A085F2F42FFC919BC8B0D136E6A0D0369915A3F2457A267D315E7DA093216` |
| [src/core/formats.ts](../../src/core/formats.ts) | `1EB3BD9DEF9388A85B2E0543E84ED9A15628C2F7B4036FC3749B6E710FF6570F` | `5C1123FA3347017D8F4FFE7162D313CBDB1AA9AB9B16D1B49722ED92F0BC499D` |
| [tests/app/numberOblique.test.ts](../../tests/app/numberOblique.test.ts) | 新增 | `064E213732C75EB95BA5C8AEDC65F77548D3CCB2AC663E1B7516E6F7C2D0D6DB` |
| [tests/app/numberObliquePatch.test.ts](../../tests/app/numberObliquePatch.test.ts) | 新增 | `AA2E54493CF010DD6C5D2E54E0B7F06EE8BD9B62F2A29AFC1135A98A7C69F730` |
| [tests/app/numberOrigami.test.ts](../../tests/app/numberOrigami.test.ts) | `7E9A39FB8171045F7E10940461BDBA2CBAE4FE1EC90F3916F207DD9780D50AB9` | `8B8356BFE005DFCF88B9BEF216778ADAE0F9DEF1A415BB49163D5E6BA3519156` |
| [tests/app/numberOrigamiDisplay.test.ts](../../tests/app/numberOrigamiDisplay.test.ts) | 新增 | `72F1EE9634965B2C996E333E6CC51331B1CFA93CE18DEA5D5AD2794ADB24E30A` |
| [tests/app/numberOrigamiDivisions.test.ts](../../tests/app/numberOrigamiDivisions.test.ts) | `69A9CBFA82AECB1E95094E6B0FB380F6A116DF5875E1D6E34E4F6B43F3FFBC9E` | `7523392F47B3339E135B525559FBF318086F445B851D7ED594554281C1D6C36F` |
| [tests/app/numberOrigamiReuse.test.ts](../../tests/app/numberOrigamiReuse.test.ts) | `E3E0F39676EC7A4023B1E291D56F933A224705EF9A2C352E4CD8F05E5C507400` | `079C641903328BA2828D526156F0313F428F4CAC35A41563A027F406AB6AFA9B` |
| [tests/app/numberOrigamiWorkspace.test.ts](../../tests/app/numberOrigamiWorkspace.test.ts) | `C7DE3461C7FF1BF724ECFB07F89E01D777CA42EA6999910CC93FFE0E66876440` | `56BD8C7911583EEE6A37880B8E2F880E4DD0EA75BD7706FEFD06DBF37737723C` |

</details>


## 后续关联

[2026-12-29 四位数字布局更新](ISSUE-20261229-01-number-shortcuts.md)沿用斜折求解器，扩展到几何镜像与折棱替边，2027 的 20 等分由 14 层减为 12 层。

## 后续关联 · 2026-12-29

[四位数字的纸边改道、厚区与同图换字](ISSUE-20261229-03-number-material-and-layers.md)在同一转向区的外框内重新分配纸面，增加可选角平分线折法，并复核特殊折点坐标。

2027-01-01 关联[横向四字自动生成与等分筛选](ISSUE-20270101-01-number-auto.md)。推荐与倍数改为只基于当前纸边下已有解的目录，原来的研究搜索接口保留。
