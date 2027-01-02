# ISSUE-20261228-14 · 数字设计只写入纸色样式，折痕编辑器读不到双色纸

## 概况与发生记录

2026-12-28 在迁移版 0.13.53 开发树验收四位数字设计时发现并建档。涉及纸张配色、完整设计保存、送到折痕编辑。源码已修复，工作区 4 项测试通过，已在隔离桌面验收纸色及平折。未打包、未发布。

| 日期与版本 | 输入与操作 | 实际结果 |
|---|---|---|
| 2026-12-28 开发树 | 在创作工具生成 2026 或 2027／24，保存完整设计，重开并调用 `readPaperPatterns` | 只有 styles，没有 front、back 图像。颜色设置无法读到字色，2027 的断言报 `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: + actual - expected + undefined - '#1e6550'` |
| 2026-12-28 修后开发树 | 保存、重开 2027 并读取两面实际像素 | 两面均匹配预期颜色，工作区 4 项用例通过 |
| 同日最终桌面开发版 | 将 2027／32 送到折痕编辑，读取两面颜色，应用 32 等分后计算平折 | 正背色值及纸面确认均通过 |

## 触发方式和结果

1. 用 `generateNumberOrigami('2027',undefined,undefined,24)` 生成设计，按 JSON 导出、导入，再调用 `openNumberDesign`。检查 `model.doc.metadata.paperPatterns`。
2. 用折痕编辑器相同的读取函数解析，预期字色面为 `#1e6550`、底色面为 `#fffefb`，两个已绘制的色块应与可编辑样式一致。
3. 原文件中两项颜色字符串均存在，但缺少对应的图像，解析结果为 undefined。隔离桌面开发版写出的 2026 完整设计也只有样式。此问题影响纸张外观，尚无折线、层序或显色几何被改写的证据。

## 对应文件

| 类型 | 文件和证据 |
|---|---|
| 写入端 | [numberOrigamiPaper.ts](../../src/app/numberOrigamiPaper.ts) 的 `assembleNumberOrigami`。本机 `.runtime/auto-generation/main/before-qa.json` 中加入样式前的 SHA256 为 `72B89644EFB91E5A34D8EF618BA33BC49F9190DE84046D315CA5D6C156821C05`，仅有样式的故障版本为 `2683F00D26688DB4A990ADA2E67A732930800390B1EEAC2CD8C16CAA09903013` |
| 色块与样式 | [numberOrigamiPaperGuide.ts](../../src/app/numberOrigamiPaperGuide.ts) 的 `numberPaperGuide` 和 `numberPaperFills`，与 [PaperPatternControls.tsx](../../src/components/PaperPatternControls.tsx)、[fiberPaper.ts](../../src/app/fiberPaper.ts) 的纯色生成方式核对 |
| 保留的读取逻辑 | [paperPatterns.ts](../../src/app/paperPatterns.ts) 原 SHA256 为 `122A9760BE75843594FA50EAD1F0958519C72607B9B1B16A19613B639E32BD58`，历史 [paperPatterns.test.ts](../../tests/app/paperPatterns.test.ts) 为 `0E92C62E4A7F805159855C8245AAAF6647F44ED6D0A369193369D72EAD4B7BB7`，见本机 `main/pre-patterns.json` |
| 针对性测试 | [numberOrigamiWorkspace.test.ts](../../tests/app/numberOrigamiWorkspace.test.ts) 的完整设计往返断言。追加像素核对前 SHA256 为 `C7DE3461C7FF1BF724ECFB07F89E01D777CA42EA6999910CC93FFE0E66876440` |
| 现场 | 本机 `.runtime/auto-generation/main/` 首轮 82 项中 81 项通过，失败位置为上述测试原第 25 行。该轮 `native-verify/exports` 写出的 2026 设计只含 styles |

## 前因后果

折痕编辑器的纯色纸面由 `makePaperImage` 生成 1 × 1 的不透明 PNG，保存时同时保留颜色和纹理选项。`readPaperPatterns` 对 color 模式核验对应面的图像，保证下游绘制时有可用的图像数据。数字设计原先只写两组样式，无法通过这项核验。生成页直接按字色与底色画出的预览不能证明编辑器可恢复相同纸色。

## 与历史问题对比

检索问题索引、[四位数字折纸](../四位数字折纸.md)、纸张外观、双面图案、颜色、纹理、paperPatterns 和相关测试。

| 记录 | 关系及差异 | 需复核的旧保护 |
|---|---|---|
| [20261201-13](ISSUE-20261201-13-workspace-paper-appearance.md) | 共享双面纸张格式。旧问题是工作区间错误传递外观，本次是生成设计本身缺图 | CP 画布及导出保留素纸。平折结果按可见面用色，折序、模拟和既有工程仍保留各自纸张 |
| [设计恢复](ISSUE-20261228-11-generation-restore.md) | 同一次文件往返。名称和标注在读取阶段丢失，纸色图像则在生成阶段就没有写入 | 恢复已验证的原文档，不以默认纸色覆盖自定义设置 |
| [生成记录](ISSUE-20261228-09-generation-history.md) | 同一轮测试存在纸色失败，不影响不同折法的记录身份判断 | 重开后保留各自设计 |

## 解决方法和保护边界

在 WebView2 采用无纹理纯色纸的画法生成两枚 1 × 1 PNG，随 `numberPaperFills` 提供给无 DOM 的生成 Worker。新设计把图像和可编辑样式一起写入 `metadata.paperPatterns`。保留读取器原有图像校验和上传纹理逻辑，未给普通 CP 增加专属配色字段。

## 验证与交付

| 验证项 | 本轮结果 |
|---|---|
| 原故障 | 往返后读取字色得到 undefined，名称、作者和标注的断言已先通过 |
| 修复后完整设计 | [工作区测试](../../tests/app/numberOrigamiWorkspace.test.ts) 4 项通过。解析出的两面样式及 [diagramPaperColorPixel](../../src/app/diagramPaperColorPixel.ts) 读取的两面实际像素分别为 `#1e6550` 和 `#fffefb` |
| 隔离桌面 | `main/native-final` 中从“创作工具 → 横向四字生成”将 2027／32 送到折痕编辑，正面色值为 `#1E6550`，背面为 `#FFFEFB`。应用 32 等分并计算平折后显示“计算完成 · 纸面已确认”。`main/native-fold.png` 可见绿色数字 2027 和字色面朝上打线提示 |
| 设计文件 | `main/native-final/exports` 的 2027／32 设计为 512,428 字节，正背样式与界面一致，SHA256 为 `39CD7EF15D1A6B0C48CD04D8886A68AF81CFE5ECE2D177EEBC06899E98264667` |
| 历史保护与开发检查 | `main/tests.log` 前端定向 82/82，含工作区纸张隔离、CP 导出素纸、平折导出按可见面用色及真实像素复核。浏览器 `workflow.cjs`、类型检查、架构检查和开发构建通过 |
| 交付 | 开发阶段，未打包、未发布 |

## 未完成事项与再次触发时的排查方向

再次触发时分别读取 JSON 内的原始样式与图像、解析结果和实际色块。本次只修正新生成文件，旧开发样本不自动补图。

2026-12-28 关联验证见 [横向四字斜折升级](ISSUE-20261228-23-number-oblique.md)。v3 与 v2 复用正反面色值及单色图像。桌面调试宿主已核对送入编辑器后折出的双色 2027。

## 后续关联 · 2026-12-29

[四位数字的纸边改道、厚区与同图换字](ISSUE-20261229-03-number-material-and-layers.md)角平分线与同图换字沿用字色面朝上打线，增加折点精确定位和分组工程说明。

2026-12-30 关联研究见[四位数字的整格方案与取线](ISSUE-20261230-03-number-grid-marking.md)。原网格与局部对半共用字色面朝上提示，打线图用原纸网格标尺。

2027-01-01 关联[2027 的字色与整片背面](ISSUE-20270101-19-number-back.md)。保留字色面朝上的打线方向，另按实际纸栈计算成品背面的颜色。
