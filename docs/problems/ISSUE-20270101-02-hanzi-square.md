# ISSUE-20270101-02 · 汉字方正轮廓与「谈」的上下火

## 概况与发生记录

2027-01-01，迁移版 0.13.53 开发树。用户在 12 格「谈」对照图上标出直头、45° 点和竖提直收口。第一轮方正稿上下火用同样大小的点，用户要求先改下火两点再以此重新制字。属于制字规则更新，无程序报错。

## 触发方式与前因后果

进入创作工具中的汉字网格，输入无个人记录的「谈」。`hanziGridRaster.ts` 查个人库后调用 `hanziObliquePatterns.ts`。原模板里中竖上端横向偏半格，提尖从 (4,8.5) 连到 (4.25,9.75)，都能通过旧版的合法交点检查。方正规则需要另验边方向、起收笔及上下火的比例。旧稿和已有个人修订须保留，任意斜边仍允许自由绘制。改动前的 SHA256 见 `.runtime/hanzi-square-jan/primary-before.sha256` 和 `brush-before.sha256`。

## 与历史问题对比

检索问题索引、汉字网格与汉字单测中的连点、半格、斜交点、斜笔、模板、个人字库和谈。

| 历史记录 | 关联与回归 |
|---|---|
| [20261228-19](ISSUE-20261228-19-hanzi-diagonals.md) | 同一模板层。早先修撇捺的阶梯断点，本次要求连续轮廓另受方向限制 |
| [20261230-01](ISSUE-20261230-01-hanzi-subdivision.md) | 共用手绘取点。保留 1,201 个候选起点，新的可选模式单独判边，不重采样旧图 |
| [20261228-21](ISSUE-20261228-21-hanzi-personal-library.md) | 共用个人覆盖键。更换默认稿时优先读取相同字符与尺寸的个人记录 |

## 解决方法、验证和未完成事项

默认 12 格「谈」从新轮廓生成，独立字稿为 `output/汉字平面折纸实验/方正网格/谈/谈-方正12格.hanzi-grid.json`。8 个轮廓、56 边、40.5 格²。点画保留 45°，上火两点横纵走 1 格，下火两点走 1.5 格。提尖在 x=4 直收。字形进入 `src/app/hanziObliquePatterns.ts`。选用 `hanziSquareRules.ts` 的检查函数时，起点可取任一合法网点，后续各边包括闭合边均须在同网系以半格步长走横、竖、45°、1∶2 或 2∶1。画布预览、鼠标落点、键盘与闭合按钮使用同一检查。其他取点选项仍开放任意方向。凸出画板通过 `ReliefDrawingBoard.tsx` 保留原有选项。

| 范围 | 验证情况 |
|---|---|
| 旧稿与新稿 | `tests/app/hanziObliquePatterns.test.ts` 在旧实现上复现点位及面积不符。新版本逐点、逐边核对并测试已有个人轮廓优先 |
| 手动绘制 | 新增 `tests/app/hanziSquareRules.test.ts`，覆盖两类起点、非法斜率、非半格步长、闭合边、切换及自交 |
| 迁移版 | 汉字相关 77 项通过，TypeScript 无输出检查与架构检查通过。用 `node tools/hanzi-grid/build.mjs` 重新生成独立网页 |
| 隔离浏览器 | 390、980、1390 像素宽度无横向溢出。实测方正模式拒绝 3∶1 边、闭合按钮禁用、Enter 不绕过、补点闭合、撤销、保存重开、斜交点、切换旧模式及旧文稿保真。证据在 `.runtime/hanzi-square-jan/` |
| 额外检查 | 独立的 `reliefAlphabet.test.ts` 中 M 宽度断言失败。直接调用未改动的 `latinGlyph` 返回 1.5 至 10.5，断言预期 2 至 10。没有经本次模板或手绘逻辑，不在本次修改范围内 |

| 文件 | 改前 SHA256 |
|---|---|
| `src/app/hanziObliquePatterns.ts` | 5164269CC52E025CAC83E8F51AD686E55E5D693D833818F25EDCFFE981AB42BD |
| `tests/app/hanziObliquePatterns.test.ts` | 03043AF31A1100027A5D4728882A01089070D809DA06CD0DA326327A720B04FE |
| `src/components/HanziGridCanvas.tsx` | D003740FBA6D6421C3EAE450E0946CA047B837C7E0CE7D80D81D26E6B94F0C59 |
| `src/components/HanziPolygon.tsx` | 1DABABD92FA92F98D53121FCBEC8D1F142BFEAB1CD943B85B521E7B49A5099A1 |
| `src/components/ReliefDrawingBoard.tsx` | 05CDE7172CA9369EBF01D647E242ADA71E64E44156E2E5D379DDFF83999BEDDD |

本次没有桌面发行或实纸试折。网格改稿的 CP 只按新坐标重新验算，旧证书不沿用。
