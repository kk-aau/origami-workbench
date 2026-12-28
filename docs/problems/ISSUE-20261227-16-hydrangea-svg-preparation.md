# ISSUE-20261227-16 · 紫阳花库直接读取 SVG 未分段，首次诊断超过 300 项

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次发现／建档／最后更新 | 2026-12-27，SVG 导入开发联调发现 |
| 模块与关键词 | 紫阳花单元库、折痕来源、交点分段、issue-limit |
| 当前状态 | 已复现、修复并验证 |
| 修复版本与交付 | 0.13.53-tauri.130 开发版，未打包 |

| 日期与版本 | 前置状态 | 动作与结果 | 证据 |
|---|---|---|---|
| 2026-12-27，0.13.53 开发源码，已能解析 SVG | 同一份 CPEditor 红蓝折痕图副本 | 直接导入紫阳花库，首次诊断中止。独立调用编辑器导入准备后，诊断清空。 | 本机截图与同输入两组诊断计数见下 |

## 触发方式和结果

| 项目 | 内容 |
|---|---|
| 环境与操作 | Windows 开发环境。① 在紫阳花单元库选择从文件读取折痕。② 选取含未分段交点的 SVG。③ 检查首次诊断。另以相同副本运行 prepareProjectImport 对照。 |
| 预期 | 与普通工作区一致，先在交点分段，再按真实几何诊断和求解。 |
| 实际 | 316 段触发 221 项 t-junction、80 项 intersection，随后出现 issue-limit “检测项较多，仅展示前 300 项；完整检查尚未完成，请先合并重复线或简化图形。”诊断提前结束，未进入求解。 |
| 复现范围 | 该样本对照成立。其他直接读取入口是否出现相同提示待验证。 |

## 对应文件

| 类型 | 文件／标识 | 用途 |
|---|---|---|
| 匿名副本 | SHA256 1C4373496D80E0271EAAE153D33D0C23BF81B91C4830B8050575001C544031A0 | 黑框 4 段、山折 128 段、谷折 184 段。私人文件仅供本机验证，不作为源码夹具。 |
| 读取与导入 | src/components/pattern/HydrangeaLibraryDialog.tsx、src/app/importFile.ts、src/App.tsx、src/workers/projectImport.worker.ts、src/app/prepareProjectImport.ts | 比对直接读取与工作区后台准备路径 |
| 诊断 | src/core/diagnostics.ts | issues.length > 300 时加入提示并提前返回 |
| 实际改动源码 | src/app/projectImportTask.ts、HydrangeaLibraryDialog.tsx、DiagramWorkspace.tsx、PrecreaseWorkspace.tsx、tests/app/svgCreases.test.ts | 原始哈希见 .runtime/svg-open/ 下的 before.txt 和 worker-before.txt。 问题索引修改前哈希见本机 .runtime/svg-open/issue16-before.txt |
| 本机证据 | .runtime/svg-open/diagnoses.log、.runtime/svg-open/run-T2OF7J/evidence/local-unit.png | 分段前后计数、首次诊断截图 |

## 前因后果

普通工作区调用 startProjectImport(file,true)，由 Worker 执行导入准备。联调时紫阳花库直接把 readProjectFile 返回的原始线段交给 receive，遗漏交点分段。端点落在另一线段内部及线段相交都被诊断器报告。达到上限时检查提前返回，已有计数仅代表中止前发现的问题。

## 与历史问题对比

检索问题索引、紫阳花相关档案、历史导入说明及 tests 中的 prepareProjectImport、交点分段、issue-limit 和 HydrangeaLibraryDialog。旧单元库保存冲突、作品来源判环与扩充朝向发生在其他阶段，未发现同因记录。

| 记录 | 关联类型 | 依据与差异 | 待复核 |
|---|---|---|---|
| [SVG 拖入无响应](ISSUE-20261227-15-svg-cp-import.md) | 上下游 | 同一样本。前案在分发和解析前受阻，本案已读出线段，遗漏下游几何准备。 | 普通打开与单元库导入的分段结果一致 |
| [百万折痕 CP 导入响应修复](../百万折痕CP导入响应修复-20261027.md) | 共享导入机制 | 历史大图已在交点分段，性能验证不能覆盖未分段 SVG。 | tests/app/prepareProjectImport.test.ts 中真实交点、已分段数据、材料切口及源数据保护 |

## 解决方法和保护边界

readCreaseSource 对 SVG 调用 startProjectImport(file,true)，在后台读取并分段后交给单元、作品、折序或预折入口。保留其他格式的原有读取路径。保留诊断阈值、真实几何错误提示和求解器行为。提高上限无法补齐交点。独立准备后的诊断对照仅用于定位原因。

## 验证与交付

| 项目 | 结果与证据 |
|---|---|
| 修改前对照 | 316 段触发上限。相同输入经 prepareProjectImport 得 592 段，诊断 0 项。尚不能由此推断求解成功。 |
| 修后入口与历史保护 | 普通打开、模型窗口、紫阳花单元库均为 592 段。诊断 0 项，345 个纸面已求解层序并验证遮挡。损坏输入仍报错。 |
| 测试、类型检查、保存重开与桌面验收 | 147 项前端测试、应用及测试 TypeScript 检查通过。run-eRK6ty/evidence 的 verified-open.png 和 summary.json 记录单元保存、备份和重新打开后的遮挡校验。预折与折序使用同一读取函数，未单独实测其界面。 |
| 交付版本 | 未打包 |

## 未完成事项与再次触发时的排查方向

复发时先核对进入诊断前的线段数及 Worker 准备阶段，再区分几何诊断与求解结果。
