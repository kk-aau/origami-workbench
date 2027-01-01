# 基础形设计 · COrigami 实施报告

2027-01-01　折纸工坊迁移版 0.13.53 开发环境　Windows x64 / WebView2 159.0.4402.78

**从空白骨架到 CP 和三维整形的主路径已在 Windows 桌面与本地网页版跑通。** 本轮由开发版独立启动，不是安装包。未覆盖正式安装、上传用户工程、发布版本或更新线上网页。

| 入口 | 用途 |
|---|---|
| [开发规范](COrigami基础形工作区开发规范.md) · [使用指南](COrigami基础形设计使用指南.md) | 开发前确定的目标、接口、验收与两节实操 |
| [本机启动](../.runtime/corigami-design-0101/打开折纸工坊-COrigami开发版.cmd) | 保留当前工程目录结构，双击后点「基础形设计」。使用独立数据目录 |
| [34 份工程示例](../.runtime/corigami-design-0101/COrigami-工程示例.zip) · [SHA256](../.runtime/corigami-design-0101/COrigami-工程示例.zip.sha256) | 7 份操作练习、12 份可编辑设计、15 份带配套骨架的官方姿态。先解压再用「打开设计」 |
| [变更和文件校验](../.runtime/corigami-design-0101/changes.json) · [测试索引](../.runtime/corigami-design-0101/acceptance.json) | 本次源码增改、基线摘要、实测目录与运行环境 |

## 实际交互

下图为运行中的工坊。点小猫左后腿，骨架对应枝、二维原纸、三维纸面和右侧整形目标同时变化。

![真实小猫点选](../.runtime/corigami-design-0101/case-qa/web6-1798782192338/小猫-picked.png)

[空白自绘](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/02-drawn.png) · [生成基形](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/03-generated.png) · [二维反查](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/04-cp.png) · [三维拖动弯折](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/07-drag.png) · [三视图](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/11-clean.png) · [平折核验](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/12-verified.png) · [深色主题](../.runtime/corigami-design-0101/web8-theme/dark-cat.png)

## 实现取舍

| 范围 | 代码入口与约定 |
|---|---|
| 既有宿主 | `src/components/DesignWorkspace.tsx`、`src/App.tsx` 保留原树形、方格、文档库、标签、撤销、文件与原生保存，新增可选的立体设计。旧工程转成副本，旧布局与约束保留在原件 |
| 文档和选区 | `src/app/corigami/protocol.ts`、`document.ts`、`src-tauri/src/backend/artwork/corigami.rs` 使用现有基础形 v1 工程扩展。拓扑只有一份。区分骨架来源、整形序列、布局移动和手改稿。三维点选从显示三角形回到原材料面，再查区域和骨枝。共享折边未指明一侧时不擅自选取其中一个纸瓣 |
| 计算 | [固定版上游及修改](../vendor/corigami/UPSTREAM.md) 在同源离线 Worker 中运行。主页面未开放 JavaScript 动态执行。上游生成、本机静态验证、空间边长诊断分别展示。没有用展示模型替代新设计的计算 |
| 布局和整形 | `public/corigami/engine.py`、`layout.py`、`shaping.py`。记录稳定枝键和每次动作，支持紧凑与条带布局、公共边移动、自动姿态、弯折、收窄、压褶、反折、内褶、弧弯。确认后重新计算 CP 与顶点，失败保留原工程 |
| 编辑与核验 | `src/components/corigami/` 显示骨架、布局/CP、空间和检查器。手改按真实铰轴重建，失败保留可修正线稿。工坊的 `computeVerifiedFirst` 只找一份完整证书，保留原编辑器的编号与枚举路径 |
| 互通 | `mesh.ts`、`transfer.ts`、`attach.ts`、`cpModelSources.ts`。支持单帧毫米 FOLD、双帧空间 FOLD、骨架 JSON、设计工程与送编辑。三维文件不包含足够信息还原整形历史，配套骨架按枝名集合严格关联，修改骨架使用新副本 |
| 运行资源 | [本地依赖](../vendor/corigami/runtime-licenses/README.md) 和 [许可](../THIRD_PARTY_NOTICES.md)。新增 public/corigami 约 19.66 MiB 未压缩，按需加载，不代表安装包的体积增量。没有引入常驻服务或要求用户单独安装 Python |

## 验收矩阵

| 编号 | 结果 | 实证与边界 |
|---|---|---|
| C01 | 通过 | 首次计算前不加载 Pyodide。受限 CSP、损坏 WASM 均明确失败，可停止重试。实际本地服务 19 项资源与文件逐字节相同，11 项非授权来源或路径测试均拒绝。[服务](../.runtime/corigami-design-0101/host/final-http.json) · [Worker](../.runtime/corigami-design-0101/worker7.log) |
| C02 | 通过 | 鼠标从空白建立 4 点 3 枝，拖动、分割、删叶、改根、按图长、三投影和斜视。重开后不会把撤销掉的 ID 分配给新枝。[骨架](../.runtime/corigami-design-0101/skeleton/) |
| C03 | 通过 | 三枝 3/3/3 的紧凑解为 6 格、12 面、30 边。异长 2/3/4 可得 7 格、16 面、40 边。200 个随机三叉/四叉重新运行均有完整映射且基形一致。[求解对照](../.runtime/corigami-design-0101/solver/real-replay.log) |
| C04 | 通过，有边界 | 双分叉、猫等 12 例和长尾猫实算。表中 13 份均生成基形和整形几何。复杂输入不保证存在可行布局，局部回撤另计。[示例记录](../.runtime/corigami-design-0101/case-qa/web6-1798782192338/验收说明.md) |
| C05 | 通过 | Windows 真实双向点选与旋转、缩放、改窗、重开通过。相邻纸瓣 3/3/6 竖缝从第 6 格到第 5 格，山谷段数 21→25。再向左会缺失一枝，候选拒绝。另有主界面横向分界撤销、重做、重开和重置通过 |
| C06 | 通过，有边界 | 六种手动操作及自动姿态均有真实几何与折角测试。桌面拖动一次提交 45°，Web 以 40% 位置弯折从 30 边到 44 边。输入不适用时显示错误，不能保证任意角度成立 |
| C07 | 通过 | 步骤顺序改变真实 CP。修改、停用、删除、恢复、撤销及保留已删除分支的失效引用均测试。程序重启后改为 36° 再启用并成功求解 |
| C08 | 通过 | 手改山谷后重建，测试中改为 59° 导致顶点闭合失败，旧三维不可用，手改仍可继续编辑或撤销。新增线跨越已有折线时沿交点细分。缺失的基形角不会伪造 |
| C09 | 通过，有边界 | [13 份新基形](../.runtime/corigami-design-0101/verify/first/web3/summary.md) 全部原图几何与层序通过。另核对上游 15 张提取图，仅 2 份原坐标基形直接通过，11 份只在另存几何副本后通过，金雕与飞马仍有冲突。副本不覆盖原设计 |
| C10 | 通过 | 三种原生导出与设计逐项比对。转编辑以原生 ZCP 重读核对含 ±135° 的 50 条线，另核对 55 条姿态线。[桌面转交](../.runtime/corigami-design-0101/native-qa/run-RsT5ZO/evidence/summary.json) |
| C11 | 通过 | [两进程重启](../.runtime/corigami-design-0101/native-qa/run-elzcA3/restart/summary.json) 后另存哈希一致，继续修改成功。网页 34 份实际导入，刷新重开抽查一致。旧树形和方格转副本后原件哈希不变。完整作品 ORIW 与并发冲突通过业务测试 |
| C12 | 通过 | 首次停止、错误后同线程重试、连改、换页、关闭和资源释放。工作线程以作业号与源对象判断是否接收结果，原始姿态从不当作层序证书。两个最终桌面进程均正常退出 |
| C13 | 通过 | [Windows 桌面实测](../.runtime/corigami-design-0101/native-qa/run-elzcA3/evidence/summary.json) 与 Web 本地生产构建。亮暗主题，1050、790、525 像素等窗口宽度。窄窗切换视图，保留当前选择 |
| C14 | 通过 | [226 项关联 TS 用例](../.runtime/corigami-design-0101/related-final.log)，含补齐三份历史夹具，0 跳过、0 失败。24 项本地 WASM Python 用例、17 项 Rust 宿主与恢复、2 项独立 Edge Worker 场景、7 项完整 Web UI 场景、全项目类型检查和静态依赖检查通过。没有运行无关全仓测试 |
| C15 | 有限支持 | 描述「小猫，尾巴长 5 格」的本机规则结果含 5 格尾枝，可改、生成、保存。当前 Edge 未提供可用本机语言模型。真实模型推理未实测，测试覆盖能力探测、拒绝下载、取消和数据校验 |
| C16 | 通过 | 已固定源码与资源、核对许可证、记录操作指南与独立启动路径。当前交付为开发版，没有生成或发布正式安装包 |

## 性能与剩余风险

- 一份 232 面蜘蛛基形在本机由原先 206,928 ms 降为 371 ms。两次均通过 9,581 区、峰值 212 层。背面有 2,309 区所见材料面不同，其中 1,087 区所见正反侧也不同。两份都是有效静态候选，导出裸 CP 后重算可能换解。见[证书复核](../.runtime/corigami-design-0101/verify/first/README.md)。
- Worker 缓存会话内最后一份求解基形，切换或关闭时丢弃。蜘蛛重复弯折中位数由约 6.2 秒降到 156 ms。冷启动、首次搜索和改拓扑仍需要计算。保留两步操作的八枝小猫变体一次约 118 秒；改用堆叠增至 39 格且无法重放原弯折，因此没有用较快的不兼容方案替换用户设计。以上为特定输入实测。
- 猫头鹰、跳蛙、蜘蛛有局部整形被上游舍弃。神仙鱼和蝴蝶有斜率调整。兔子空间姿态在纸宽 400 mm 时最大边长差约 0.1243 mm。界面标记局部调整与近似状态，保留原始基形。极薄或多层模型不等于实纸一定可折。没有验证任意连续运动及碰撞。
- 可移动分界必须具有可恢复的共同边。预留区、镜像复制、无法无损表示的河道等不开放调整。多层完全重合时应从 CP 或骨架选区定位被遮挡的纸。原始上游文件只有姿态时不猜骨架或操作。
- 本次发现和复核的问题见 [问题索引](problems/INDEX.md) 中 20270101-03 至 09。前期同线分段引起判定差异的共用求解器根因仍待查，复原或合段只对独立副本执行。

## 复现与回退

运行目录为 workbench-tauri。先加载 `. ./scripts/toolchain-env.ps1`。上游与离线检查命令见[依赖记录](../vendor/corigami/UPSTREAM.md)。界面测试使用本地 Playwright 路径 `CORIGAMI_PLAYWRIGHT` 与构建目录 `CORIGAMI_WEB_DIST`，运行 `node tests/corigami/studio.mjs`，参数依次可为 walk、edit、seam、live、history、reopen、drag。

修改前 [基线 ZIP](../.runtime/corigami-design-0101/baseline.zip) 的 SHA256 为 `A7C2A54AD5D1518D0CEF52667235DE0433265A366220F45355860CCC242C1F06`。已逐项校验 5325 个文件。回退先备份新改动，再按变更清单只恢复匹配的旧文件，新增的 COrigami 目录和单独新增文件移至隔离区。基线后被其他工作改动的文件应手工合并。另行保留新版设计备份，不还原用户资料库和安装目录。仅需停用试用版时，退出该实例即可。

## 2027-01-01 追加 · 实时调参、高级选项与配纸

本次增量将拖点、骨枝长度和方向、可移动纸瓣分界、三维弯折和整形滑块接入同一真实数值试算链。手势中的结果不作为导出来源。匹配的完整结果可直接晋升，失败和取消保留原稿。显式编辑已有步骤时，切工具仍保留步骤编号和停用状态。另增加[按实际布局和折后等高线核量纸瓣](COrigami基础形设计使用指南.md)及[四组高级选项表](COrigami高级选项.md)。

| 验收 | 证据 |
|---|---|
| 调参与跨端数据 | 63 个字段按 6、26、21、10 分组。21 个求解项含 6 个顶层控制。前端实际编码与桌面恢复交叉测试接受 86 份合成作品，拒绝 9 个无效等高线样本。修正层移路径中未公开的 20 秒截断 |
| 工坊集成 | 263 项相关 TS、Python 46 项、浏览器 Worker 2 项、桌面 Rust 21 项、架构 4 项通过。旧关联夹具在位。原生调试宿主独立测试了两进程保存重开及错误后取消。测试脚本 `tests/corigami/studio.mjs` 含 12 组界面路径 |
| 实测三叉 | 调额外格数，6 格 12 面变 7 格 20 面。宽 2 格的题设开启层移后为 10 格 46 面。桌面纸宽 400 mm 的右下枝实测 80 mm，网页纸宽 180 mm 同部位为 36 mm。另一个徒手骨架层移未能通过检查，保留原图 |
| 证据位置 | 本机 `.runtime/corigami-tuning-0101/` 中的 `native-qa/run-Mj47Uj`、`web-qa/web-b.md`、`core-c.log`、`py-c.log`、`worker-c.log`、`reading/audits/bp/`，以及过期结果和失败路径专项证据。后续开发版从 `output/打开折纸工坊-22.5度树形图开发版.cmd` 启动 |

未启用的能力包括上游未完成的河道铺排、非 Python 的平折后端和额外并行插件。选择内置求解器的两个别名并不增加另一种求解器。同步算子之间检查用户指定的整形期限，强制停止由 Worker 实现。重型骨架的实际更新时间取决于搜索和整形负载。所有结果均限开发构建。详见[拖动和提交](problems/ISSUE-20270101-10-corigami-preview.md)、[高级参数](problems/ISSUE-20270101-11-corigami-options.md)、[配纸](problems/ISSUE-20270101-12-corigami-measure.md)。

