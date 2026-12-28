# ISSUE-20261227-15 · 拖入 CPEditor 的 SVG 折痕图无响应

## 概况与发生记录

| 字段 | 内容 |
|---|---|
| 首次反馈／建档／最后更新 | 2026-12-27 |
| 模块与关键词 | 外部拖放、统一打开、SVG、CP、红蓝折线 |
| 当前状态 | 已复现、修复并在桌面开发宿主验证 |
| 修复版本与交付状态 | 0.13.53-tauri.130 开发版，未打包 |

| 发生日期与版本 | 输入／前置状态 | 用户动作与触发结果 | 本次结论及证据 |
|---|---|---|---|
| 2026-12-27，用户版本待确认，复现源码 package.json 为 0.13.53 | CPEditor 导出的 SVG 折痕图 | 用户反馈“svg格式软件没做兼容么，我拖进来没反应” | 拖放回调未收到文件，识别与解析也缺少对应分支 |

## 触发方式和结果

| 项目 | 内容 |
|---|---|
| 环境与前置条件 | Windows 迁移版，用户所在工作区待确认 |
| 可复现操作 | ① 将该 SVG 拖入应用。② 本地用副本模拟外部文件拖放。③ 分别直接调用识别和读取函数，隔离各层行为。 |
| 预期结果 | 拖入、打开按钮和 Ctrl+O 均能打开可编辑的 CP，保留原坐标和原文件。 |
| 实际结果 | 拖放记录为 received=0、errors=[]、defaultPrevented=true。直接识别提示“不支持这个文件类型。请选择折纸软件支持的工程文件。”强制读取提示“JSON 格式无效，请检查文件是否完整。”后两条仅为诊断结果，用户拖入时未见。 |
| 复现范围 | 已核对函数与桌面 WebView2 文件拖放。原反馈所在标签待确认。 |

## 对应文件

| 类型 | 文件／函数／匿名输入标识 | 用途与证据 |
|---|---|---|
| 用户输入 | SVG 副本 SHA256 为 1C4373496D80E0271EAAE153D33D0C23BF81B91C4830B8050575001C544031A0 | 视框 3000×3000，无物理单位。黑外框 4 段、红山折 128 段、蓝谷折 184 段。原件不随档案提交。 |
| 排查入口 | src/app/projectFileDrop.ts、src/app/projectFileRouting.ts、src/app/importFile.ts、src/core/formats.ts、src-tauri/src/desktop.rs | 拖放、格式识别、读取、JSON 回退与桌面选择器 |
| 实际改动源码 | src/core/svgCreases.ts、svgCreaseStyle.ts、svgStraightLines.ts，src/app 下的 projectFileRouting、projectFileDrop、importFile、projectImportTask、creaseFileSave、creasePatternSVG、drawingObjects，App、CPModelPicker、HydrangeaLibraryDialog、DiagramWorkspace、PrecreaseWorkspace，src-tauri/src/desktop.rs | 原始哈希见 .runtime/svg-open/ 下 before.txt、exchange-before.txt、worker-before.txt、host-before.txt。 本次档案修改前哈希见本机 .runtime/svg-open/issue-before.txt |
| 测试与日志 | 本机 .runtime/svg-open/ 下的 check.ts、before.log、fixture-audit/run.ts | 修改前复现与独立几何基准，临时证据 |

## 前因后果

外部拖入的 SVG 按图片留给原有目标，当前落点没有接收它并建立 CP 的处理逻辑，因此统一打开回调和错误回调均未执行。即使越过拖放层，identifyProjectFile 也未注册 .svg，readProjectFile 会将 XML 交给 importDocument 按 JSON 读取。桌面选择器也缺少该后缀。

## 与历史问题对比

检索 docs/problems/INDEX.md、docs 下历史说明和 tests 中的 SVG 导入、外部拖入、projectFileDrop、identifyProjectFile。未发现同因的 SVG 折痕图打开记录。照片转折图的 SVG 导出、PDF 预览和图线样式记录涉及输出或渲染，无法证明已有 CP 读取能力。

| 历史问题／资料 | 关联类型 | 相同点与不同点 | 证据与不确定性 | 旧案例回归 |
|---|---|---|---|---|
| [统一打开](ISSUE-20261122-09-unified-file-opening.md) | 共享机制 | 同一外部文件分发入口。旧记录保留图片和 SVG 专用目标，未证明统一入口曾支持 SVG 作为可编辑 CP。 | tests/app/projectFileRouting.test.ts 区分工程、图片和内部拖动，暂无证据判为旧功能回退。 | 已验证路由、多文件顺序、内部拖动与图片目标。 |

另见[紫阳花库的 SVG 交点准备](ISSUE-20261227-16-hydrangea-svg-preparation.md)。直接读取折痕后还需完成编辑器的交点分段。

[三角网格案的导出断言](ISSUE-20261224-01-triangular-paper-grid.md)在哈希一致的原始文件副本上同样复现，见 old-style.log。圆头画笔宽 4 px 时，留白需按原自适应规则扩至 4.7 px。测试逐项检查六个分量的同比例调整、笔宽和山谷标记。未改变绘制规则。

## 解决方法和保护边界

| 项目 | 内容 |
|---|---|
| 最终方案／临时绕过 | 静态解析可见线条、分组和变换，按红山、蓝谷、黑边建立折痕图，导入不授予 SVG 回写绑定。工坊导出还保存线型与折角属性。图片、脚本和标注不转换为折痕，遇到曲线路径或无可用线段时明确提示。 |
| 改动目标 | 统一入口识别 SVG 折痕图，按原始坐标建立可编辑 CP，无物理单位时不擅自换算尺寸。 |
| 仍须保留的旧行为 | 保留图片专用目标、内部标签与符号拖动、已有格式分发及 JSON 错误提示。避免覆盖源 SVG。 |
| 未采用方案 | 仅放开后缀仍会进入 JSON 回退，无法读取几何。 |

## 验证与交付

| 验证项 | 结果 | 证据／环境 |
|---|---|---|
| 原触发路径 | 修前捕获 0 次，修后 1 次 | before.log、after.log。桌面通过 WebView2 自动发送文件拖放事件，未做人工资源管理器拖动。 |
| 几何与持久化 | 通过 | 248 顶点、592 段，B 24、M 272、V 296。逐段坐标及类型的摘要与独立基准相同。原件指纹保持不变。 |
| 历史保护、类型检查 | 通过 | 147 项相关前端测试、3 项 Rust 测试、应用与测试 TypeScript 检查，Vite 及开发宿主构建。 |
| 桌面与保存重开 | 通过 | .runtime/svg-open/run-K3ifEn/evidence 验证文件拖入、Ctrl+O、模型选择器、592 段重开。删除 1 段后撤销、重做，Ctrl+S 存入工程库，另存 ZCP 重开与 591 段编辑稿一致。无效 SVG 提示具体错误，保留旧工程。 |
| 库中预览 | 通过 | run-eRK6ty/evidence 验证窗口内拖放、预放与撤销、单元保存、备份及层序恢复。 |
| 交付 | 开发版 | 未打包，未改变系统的 SVG 关联。 |

## 未完成事项与再次触发时的排查方向

再次出现无响应时，检查拖放落点、回调次数、格式识别与分段后的几何。复杂剪裁、引用对象和图文排版不在直线 CP 的几何恢复范围。
