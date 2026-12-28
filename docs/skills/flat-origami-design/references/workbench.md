# 折纸工坊中的设计入口

本页供另有折纸工坊迁移版源码的维护者使用。以下路径相对于 `workbench-tauri/`，均指外部工程。设计新题材时先确认用户约束，沿用一个方法不必继承该工具的界面限制。

| 问题 | 首选入口 | 特别注意 |
|---|---|---|
| 四位数字 | `docs/四位数字折纸.md`、`src/app/numberOrigami.ts`、`src/app/numberOrigamiDivisions.ts` | 数字字色面朝上，原点在左上，横向 15 × 5。先看输入实际可选等分。当前发布候选的 20 层上限只用于这类数字结果 |
| 汉字、笔画、局部斜线 | `docs/汉字网格.md`、`src/app/hanziGrid.ts` | 字形总表与当前文稿相互独立，网格编辑不会自动重算 CP。反推折纸还要单独求材料和层序 |
| 翻片、棋盘、外圈收纸 | `docs/向心翻色板.md`、`src/app/pixelBoard.ts` | 现有向心翻色板是白面朝上打线，背色显像素，原纸和投影各以自身中心为原点。不能照搬数字工具的朝向、格数或限厚 |
| 已有 CP 或设计重开 | `src/app/numberOrigamiPaper.ts`、`src/app/numberOrigamiAnalysis.ts`、`src/core/formats.ts` | 裸 CP 不能唯一指定层序。数字工程用 `.zhezhi.json`，翻色板用 `.oripixel.json`。保留原件，用副本追踪起始面与正反面 |

## 选择小范围复核

在迁移版根目录加载项目工具链。按当前问题选择下列命令，无需每次运行全部测试。

```powershell
. .\scripts\toolchain-env.ps1

# 四位数字。只复核指定输入各自已有的等分
node --import tsx scripts/verify-number-origami.ts 2027 0284

# 局部几何、层序、角平分线和插带
node --import tsx --test tests/app/numberOblique.test.ts tests/app/numberObliquePatch.test.ts tests/app/numberOrigamiGrow.test.ts

# 只检查目标字形与变换
node --import tsx --test tests/app/hanziGrid.test.ts tests/app/hanziGridTransform.test.ts

# 检查现有像素板的几何、翻片和层序
node --import tsx --test tests/app/pixelBoard.test.ts
```

数字复核脚本省略数字会遍历全库，输出是核验数据，不能替代导出工程。需要生成实际文件时，沿用现有生成器和导出入口。保存后读回，核对原坐标、山谷、指定层序和观看方向。测试返回非零退出码要查看错误原因，不能把未完成的结果报告为通过。

## 常见误判

- 2027 的整格七段结构与 0284 的角平分线模板有不同的材料接口，单靠角度接近不能互换。
- 4881 在 24 等分的验证库中缺项，遇到更新先查实际索引。用户锁定 24 时保留约束，搜索失败可附已验证的其他选项，不能替用户换格数。
- 只拿到目标字图不能猜定打线面。对指定正面以实际材料色、山谷和折后朝向核对，必要时把两种解释都列为待验证。
- 相同折痕存在不同层序时，参考 `docs/problems/ISSUE-20261228-22-hanzi-flat-layer-replay.md` 与 `docs/problems/ISSUE-20261228-23-number-oblique.md`，分别核对裸 CP 入口和带层序工程。
