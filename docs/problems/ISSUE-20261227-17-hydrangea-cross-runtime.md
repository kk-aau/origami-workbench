# ISSUE-20261227-17 · 紫阳花研究备份跨运行环境的层序差异

## 发生记录

| 项目 | 记录 |
|---|---|
| 日期与版本 | 2026-12-27，迁移版 0.13.53-tauri.131 的本地开发宿主和紫阳花图录版前端，未打包 |
| 触发环境 | 用项目现有 Node 工具与 TypeScript 求解这次新制的紫阳花研究图，保存完整层序，在空白 WebView2 数据副本里导入 |
| 预期 | 选中单元后能从 CP 重新验证所存解，并显示正反面 |
| 实际 | 首批 46 份有 4 份提示“重算结果与记录的层序不一致”，未展示未经验证的图面。其余 42 份正常。两件尖叶、两件论文参数变体受影响 |
| 当前状态 | 交付数据已改用目标桌面环境的完整解并实测。不同运行环境的通用一致性仍待研究，没有调整产品规则 |
| 用户影响 | 本次检查中只写独立测试目录。未修改个人库、发布包或站点 |

## 触发步骤与证据

1. 在迁移版下由 `.runtime/hydrangea-cp-research/prepare.ts` 的初始脚本运行 `computeFlatFold` 与 `flatFoldPublication`，调用 `makeHydrangeaSolution` 生成层序。选择同一 CP 和起始面，以干净的测试配置导入并逐个打开。
2. 初次记录见 `qa-OpArLZ/evidence/failure.png`，全量复现见 `qa-O3LGl5/evidence/summary.json`。上述相对路径及下文测试资料均位于该研究目录。原始脚本、宿主和数据摘要见 `before-sha.txt`。
3. 用 `diagnose.ts` 在 Node 侧调用与编辑器相同的 `solveEditorFlatRequest`，分别检验默认解和第 1 解。再用 `desktop-solve.cjs` 在副本中调用开发前端的 `flatFold.worker-BLgHS_u7.js`。核对原始面编号、面轮廓、逐对层序和整体绘制序列。首批复算见 `qa-VKV1TY/evidence/`，后续改用整块方芯的 A 分支另见 `qa-Lsz852/evidence/`。

| 初批记录 | 脚本／桌面有效面关系 | 差别 |
|---|---|---|
| A 尖叶收瓣 | 3143 / 3145 | 面对关系和整体面序都有差异 |
| A 尖叶留整瓣 | 2056 / 2058 | 面对关系有差异 |
| 图 6，r 取 0.15 或 0.10 | 两端均为 768 | 逐对关系相同，整体面序不同 |
| 对照组 A 初稿、图 6 的 0.20 款 | 对应两端均为 716、768 | 两类顺序均相同 |

## 原因和历史关联

导入本身能逐项还原 CP。进入预览时，`src/components/pattern/useHydrangeaFold.ts` 从 CP 与起始面重算，随后由 `src/app/hydrangeaLibrary.ts` 的 `sameHydrangeaSolution` 同时比较逐对关系、整体顺序与约束。上述运行环境产生的层序表示有实际差异，足以触发保护。已排除这些样本在同一脚本中仅因未设置索引或指定索引 0 而变化的解释。跨运行环境差异的更深层数值或执行顺序原因待确认。

| 旧问题或测试 | 联系与复核结论 |
|---|---|
| [首次修改和重复导入](ISSUE-20261227-03-hydrangea-first-save.md) | 旧问题来自序列化字段顺序，当前是导入后独立重算的结果不同。新备份已重做重复导入 |
| [观赏面](ISSUE-20261227-05-hydrangea-orientation.md) | 同一预览链路。换观察方向不会修正层序差异，保留单元本身的正反定义 |
| [SVG 未分段](ISSUE-20261227-16-hydrangea-svg-preparation.md) | 该问题发生在首次诊断之前。本次两边面数及面轮廓编号相同，已经进入完整层序验证 |
| [重算精度和原面认证](ISSUE-20261123-04-longyin-layer-completion.md) | 覆盖认证环节相关，尚无证据证明本次是旧问题回归 |
| `tests/browser/hydrangeaLibraryHarness.tsx` 与 `tests/app/hydrangeaLibrary.test.ts` | 现有测试要求不匹配的记录不能直接显示。未删除或放宽任何断言 |

## 本次处理及验证边界

后续的[自由搭接复核](ISSUE-20261228-01-hydrangea-join-grid.md)在相同保护处发现另一组样本，其中一种触发因素是缩放后近整数的机器尾差。该结论不追溯到所有非整数纸面。

在独立目录中由目标桌面 Worker 重新求解相关 CP，核实与脚本的面序号和各面顶点编号一致，保存同次计算的完整层序与双面轮廓。只有输入摘要匹配时才复用。其他单元也逐项在真实开发宿主导入重开。未裁剪细小区域，未伪造层序，未修改求解器或以预览替代完整计算。

`qa-c51X5V/evidence/summary.json` 首轮扩充后 51 份显示成功。`qa-mOTPlW/evidence/summary.json` 复核重复导入、备份逐字段一致、配叶第 16 解保存及论文第 256 解切换。

最终批次重新核定 A、B 的分支并增加了 CFW 49。真实桌面检查 `qa-LEjkZw/evidence/summary.json` 逐个打开 52 份单元，整库重导出与输入逐字段相同。独立合并副本 `qa-3mIEmP/evidence/summary.json` 共 62 份，原有 10 项不变，配叶选择第 16 解保存、关闭单元库并重开后仍为第 16 解。离线页 `review-uORVyX/report.json` 验证了 272 对可切换的双面图。最终核验和文件摘要在研究目录 `final-checks.json`。当前验证仅适用于这些算例和当前桌面运行环境，其他平台、版本或浏览器升级后仍须重新验证。未实折。

2026-12-28 关联对照见[数字设计恢复](ISSUE-20261228-11-generation-restore.md)。同样涉及起始面及层序校验，数字文件在同一环境恢复时丢失了附加信息。
