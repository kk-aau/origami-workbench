# 20261214-10 · 折序导出的预览、范围和失败页定位

## 概况、触发和历史对照

| 日期和版本 | 操作与预期 | 实际 |
|---|---|---|
| 2026-12-13 迁移版架构验收 | 比较分支排版、旋转画笔和预览交付 | [结果清单](../软件架构整改与桌面复验-20261213.md) 第 84 行保留旧断言 |
| 2026-12-14 .125 后开发源码 | 在迁移版加载 scripts/toolchain-env.ps1，运行 `node node_modules/tsx/dist/cli.mjs --test --test-concurrency=1 tests/app/diagramPDFPreviewArtwork.test.ts tests/app/diagramBranchExport.test.ts tests/app/diagramDrawingRotation.test.ts` | 13 项中 9 通过，4 失败。分支测试第 34 行期望两个子步骤同 Y，第 88 行期望旧箭头属性。旋转第 97 行在 PDF 0° 停止，预览第 42 行比较完整 SVG 文本不同 |

检索问题索引和专项测试中的 PDF、宽纸、预览、导出、箭头、分支及线宽，核对以下历史保护。

| 关联 | 检查边界 |
|---|---|
| [宽纸嵌套画稿](ISSUE-20261208-02-wide-pdf-baseline.md) | 串行化差异需与嵌套图稿实际坐标分开核查 |
| [密排画笔](ISSUE-20261205-02-dense-panel-ink.md) | 不取消实际画布参考线宽和虚线节距保护 |
| [高清导出](ISSUE-20261207-06-pdf-reader-zoom.md) | data-pdf-artwork 是交付时定位独立画稿的属性，不能仅为逐字相等删去 |
| [工程保存范围](ISSUE-20261214-07-save-scope.md) | 本例限定折序图解文件及图片包，不改变工程保存或恢复状态 |

## 对应代码与用户操作

在含分支和过程图的项目打开图解导出，选择全部或当前路线，切换顺序排版和蛇形，查看任意预览页。DiagramPDFExport 的“全部分支 · 同页分叉”无法准确说明顺序模式或跨页排版，页脚没有显示当前范围和过程图。diagramPDF.ts 将本页转换与下页绘制合并等待，出错时原始信息未包含失败的实际页。期望导出前了解完整范围，失败时能核查对应页面。原始 SHA256 在同级本机 .runtime/workflow-reliability-20261214/before.json，初次日志在 print/before.tap。

## 差异复核

| 旧断言 | 输出检查及结论 |
|---|---|
| 同页两个分支必须同高 | 分支项目默认蛇形，允许不同排位。新测逐页核对蛇形、顺序、全部分支及当前路线。全部分支保留原步骤、两支标题及过程图，当前路线不含另一支。未要求所有分叉固定在同一行 |
| 当前路线箭头保留字母 | 文件内部的 data-pdf-step 仍保留含特殊字符的原分支身份，单独导出的路线按可见编号显示 1 → 2。此前测试将内部身份与印刷编号视为同一字段。保留原设置，不改变标签 |
| 旋转 0° 的原画笔文本 | 原测试使用图格最终比例生成预期文本。现有画笔保护使用创作视口的 inkUnits 或按自然图幅限制缩小后的墨迹。新测使用真实平折纸面，分别检查 0°、37°、90° 的画笔、旋转变换及对应长宽互换。不以字符串未匹配证明线宽丢失 |
| 预览与印刷 SVG 逐字一致 | 输出专有的 data-pdf-artwork="true" 用于将纸面在印刷阶段单独栅格化。保留该标识，仅在测试比较时剔除。未改变印刷内容、纸层、彩带或旧断言 |

## 改动和保护

- [图解导出](../../src/components/DiagramPDFExport.tsx)纠正全部分支的同页承诺，汇总真实页格的范围、步骤、过程图、纸张和总页数。图片包单列 PNG 总数。页脚提示即将写入“待计算折图”的数量及第一处页码和步骤，允许有意保留占位的草稿继续导出。更改选项时清除旧保存状态。预检与[画稿生成](../../src/app/diagramPDFPage.ts)共用占位判定。
- [页面导出](../../src/app/diagramPDF.ts)把绘制、转换、合并异常关联到相应的物理页。下页预绘若出错，窗口显示该页并定位预览，保留原因。主动取消保留 AbortError，不报告成功或尝试保存部分文件。
- [交付信息](../../src/app/diagramPDFDelivery.ts)提供共享线型选择逻辑。[图片包](../../src/app/diagramImageExport.ts)原来忽略项目的 adaptiveLines，现在与预览和 PDF 一致，旧文件无此值时沿用默认。部分底层线型本来就强制自适应，未发现足以证明全部旧图片存在视觉差异的证据。

原始文件摘要见 before.json 中的 src/components/DiagramPDFExport.tsx、src/app/diagramPDF.ts、src/app/diagramPDFPage.ts、src/app/diagramImageExport.ts 四项。新增交付信息和专属测试，未改原测试。

## 验证与未完成项

| 项目 | 结果 |
|---|---|
| 实件 | 用本机既有校徽分块工程副本的 31 步共 7 页检查。每页 SVG 均通过 XML 校验，预览正文加实际底层与上层后，与异步交付 SVG 仅相差上述印刷属性。额外对照同步生成稿，对纹理、折痕剪裁及纸层区域的动态标识按首次使用顺序映射且保留引用关系，7 页均一致。见本机 print/parity-final.ts 和 parity-final.log，未新增原件或成品到仓库 |
| [新增回归](../../tests/app/diagramPDFDelivery.test.ts) | 4 项通过，包括范围和占位、两种分支排版、旋转和线型回退、并行页错误和取消 |
| 关联文件 | print/final.tap 包含 diagramPDFDelivery、diagramPDFGlobalAppearance、diagramPDFPreviewPlan、diagramPDFVector、diagramPDFSequentialBranches、diagramPDFSnake、diagramImageExport、diagramPDFPreviewArtwork、diagramBranchExport、diagramDrawingRotation 共 10 份。63 项中 59 通过、4 条原断言在相同行继续失败，零跳过。原生转换失败、预绘失败及取消的测试使用模拟原生边界。专项 TypeScript 检查通过 |
| 首轮范围 | 首轮比较到送往页面后处理前的 SVG。后续新增真实桌面验证见下文。未打包。 |

## 追加复现 · 当前路线的缩放标记与阅读箭头重叠

2026-12-14，在含自定义分支名和过程图的折序工程中，导出当前路线，关闭彩带，选择蛇形阅读，分别在父步到分支步、分支步到过程图的间隙手动添加放大标记。预期该间隙以缩放标记替代普通箭头，相邻未设置的箭头保留。实际两个间隙都仍有阅读箭头。复现脚本位于本机 `.runtime/workflow-reliability-20261214/print-verify/marker.ts`。

对照 [20261123-01 分支编号与过程图](ISSUE-20261123-01-branch-numbers-process-width.md)，分支内部身份与可见数字有意分开。对照 20261122-06，保留现有分叉格点与跨页次序。现行 `diagramPDFPage.ts` 在绘制标记时按分支原编号记录，绘制阅读箭头时却按印刷编号匹配。该问题与保留旧箭头属性的断言分开处理，不能把可见数字改回分支名。改前 `diagramPDFPage.ts` SHA256 为 `0725B7751169621B4EAF71AF0BA98CBD1796C84264BF3CE66A6E0100C619AA5D`，其余摘要见同目录 `pre-hashes.json`。

修复后，[页面绘制](../../src/app/diagramPDFPage.ts)按每页来源格的位置识别相邻间隙。蛇形阅读箭头与来源格按顺序一一对应，最后一个格子若有跨页缩放标记，不会移除本页其他箭头。保持原分支身份、印刷编号、手动覆盖键和纸张版式。[回归用例](../../tests/app/diagramPDFDelivery.test.ts)同时检查预览和印刷，分别设置放大、缩小、同时设置及删除，修复前检出应移除的 `1-2` 箭头，修复后 5 项全过。

## 独立桌面复验

以下证据位于本机 `.runtime/workflow-reliability-20261214/print-verify/`。独立构建前端，使用已有调试宿主、WebView2 158.0.4370.61、独立测试数据和临时端口。通过真实界面新建“对角折练习”，画出对角谷折线，在操作后 CP 选择并固定右上纸面，进入下一步，填写两步标题和说明后保存。未使用用户工程。原生导出路径由测试目录标记指定，未操作系统另存为对话框。

| 操作 | 实测与本机证据 |
|---|---|
| 两步预览及实际成品 | `check-A1sDOH` 中编辑状态均为 ready。选择直接开始步骤、单步大图，预览显示 2 步、2 页。实际 PDF 130852 字节，pypdf 严格解析两页 A4，提取标题、中文说明及 001、002 页码。Poppler 逐页渲染后与预览目检，第一页为正方形及对角虚线，第二页为折后的三角形，颜色、位置和说明相符。见 `verified.json`、`preview1.png`、`read-1.png`、`read-2.png` |
| 步骤图片 | 同目录 ZIP 288883 字节，通过 CRC 校验，包含按标题命名的两张 PNG。逐张解码，均为 2197 × 2918 RGBA、约 300 DPI。第一步虚线与图片预览相符，第二步的三角形与实际折后纸面相符。见 `image-pre.png`、`image-1.png`、`image-2.png` |
| 分支同位置对照 | 在修复前、后各用相同的两步副本，从第 1 步添加分支，选回 2A，导出当前路线，2 × 2 蛇形、取消显示彩带。删除标记时两版均显示普通阅读箭头。添加放大后，旧版 `branchBaseline-E1IPzY` 预览和实际 PDF 中的直箭头穿过放大图标，新版 `branchUI-jnxTkY` 仅留放大图标。两份实际 PDF 经 Poppler 按 160 DPI 渲染到 1323 × 1871，整页像素差异仅限图标处的 25 × 11 区域。见各目录 `marker.png`、`full-page.png` 和 `page-diff.txt`，两次宿主均正常退出 |
| 重开编辑 | `reopen-Krp7g5` 在新测试配置中从文档库打开首轮真实工程副本，修改第二步为“压实折痕（重新编辑）”。未保存状态先出现，Ctrl+S 后消失。切换单页并翻页，当前预览分别出现第一步原文和第二步新标题。最终两次调试宿主均正常退出 |
| 自动检查 | 首轮 `independent.tap` 的 63 项中通过 59 项。增加该回归以及 diagramExportPanel、diagramPDFDecoration 后，`fixed.tap` 12 份文件共 88 项，84 通过、4 项原断言失败、0 跳过。定向 TypeScript 和独立前端构建通过。旧样例另行记录于 `trace-*.ts.log`。两个分支实际同页，父子关系正确。0°、37° 和 90° 的原画笔均保留 0.02 宽度。三组预览对照的 SVG 各有 7 个印刷专用标记，扣除标记后其余内容一致 |

实际写盘验证涵盖正常导出，未向真实原生转换器注入故障。页面错误及取消仍以原有模拟测试为依据。未打包或发布。
