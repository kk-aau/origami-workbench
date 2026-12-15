# 20261213-01 · 材料曲线参数重放的薄面层序断言与当前结果不一致

## 概况与发生记录

| 日期与版本 | 触发条件与结果 | 状态 |
|---|---|---|
| 2026-10-09 旧验收记录 | 两组相交的椭圆。第二组横半径改成 14 时，旧实现无法证明辅助片的可见核 | 当时的预期为 `unsupported` |
| 阶段 8F 基线和退出 | [已知问题第 46 项 R1](../../TUTORIAL_V21_PHASE8F_KNOWN_ISSUES.md) 记录同名测试返回 `solved` | 历史差异，根因待核 |
| 2026-12-13 建档并复现，迁移版 0.13.53-tauri.124 | [软件架构审查](../折纸工坊软件架构审查-20261213.md) 中重跑原测试，额外检查同一输入的覆盖证书和纸面输出 | 已复现。未修改求解器、断言或发布状态 |

## 触发方式和结果

1. 在迁移版根目录使用项目工具链运行 `node node_modules/tsx/dist/cli.mjs --test --test-name-pattern="parameter replay retains" tests/core/materialCurveModel.test.ts`。
2. [原测试第 31–36 行](../../tests/core/materialCurveModel.test.ts) 用 100 × 100 方纸，中心为 (45, 50) 和 (70, 50) 的两组 F 椭圆，纵半径 15，旋转 13°，采样偏差 1。第一组横半径 28，第二组由 12 分别编辑到 13、14。每次从相同的两组参数起步。
3. 原测试期望横半径 14 返回 `unsupported` 及“过薄辅助片”。实际在第 35 行状态断言处终止，报 `ERR_ASSERTION: Expected values to be strictly equal`，实际 `solved`，预期 `unsupported`。此后的原断言没有执行。
4. 独立脚本按同一输入调用生产函数，分别检查 13、14 和原始 12。每项报告四个原面、四个覆盖区域、四个已认证区域、最大深度 1，覆盖区域合计 10,000 平方模型单位。正反面数据均存在，纸面状态为 `complete`，输入 JSON 在计算前后相同。仅有 B 和 F 指派。未使用私人作品，也未验证其他相交曲线。

## 对应文件与因果链

| 文件 | 用途 |
|---|---|
| [材料夹具](../../tests/fixtures/materialModel.ts) 和 [原测试](../../tests/core/materialCurveModel.test.ts) | 测试文件 SHA256 为 `6cda7aa3791ce555f476580396b76636f97d92e7a25d0e88e31ca5445c0f041c`，与 .124 一致 |
| [材料参数模型](../../src/core/materialCurveModel.ts) | `editMaterialCurveModel` 重建第二组参数。检查材料拓扑与曲线模型均有效 |
| [平折](../../src/core/flatFold.ts) | 当前消息对应 `solveConcaveLayerGeometry` 的原面统一层序分支。该分支收到完整结果后按原面生成层序 |
| [覆盖认证](../../src/core/flatLayerSelfDiagnosis.ts) 和 [纸面交付](../../src/app/flatFoldPublication.ts) | 返回 `selfDiagnosis.status = verified` 与零缺失关系，纸面交付也未报错 |
| [复核脚本](../../.runtime/software-architecture-20261213/thin.ts)、[逐例数据](../../.runtime/software-architecture-20261213/thin.json)、[测试日志](../../.runtime/software-architecture-20261213/tests.tap) | 本机诊断证据。业务源码无修改 |

## 历史关联、处理与验证

检索了问题索引、阶段 8F 清单、P42 记录、测试和当前求解器中的“过薄辅助片”、原面层序、覆盖认证及原测试名。

| 记录 | 关系与处理 |
|---|---|
| [P42 参数重构验收](../P42-已提交曲线参数组重构与验收-20261009.md) | 同一参数边界，旧断言用于防止未经证明的结果显示为已解。仍需确认旧辅助片对应到当前原面的方式 |
| [8F 第 46 项](../../TUTORIAL_V21_PHASE8F_KNOWN_ISSUES.md) | 测试名、实际值和预期值均一致，沿用 R1。尚未定位首次改变返回值的版本 |
| [鸟基层序计数](ISSUE-20261208-07-bird-base-count.md) | 共享精确覆盖检查。鸟基涉及计数语义，本例涉及能否给出层序。此次 `geometry.test.ts` 已运行通过，不能据此关闭本例 |

**处理决定**　保留原失败和全部断言。现有认证支持继续检查旧预期，单凭同一引擎产出的证书尚不能独立裁定该薄片是否得到正确处理，也无证据表明模块循环导致此差异。

**下一步**　保存参数重放前后的环边与原面映射，用独立几何参照核查薄片归属、交点和覆盖，再补入真正无法认证的反例。若发现漏面、错误合面或层序遗漏，先修复求解路径。若能独立证明该例已可解，再按新证据审阅旧断言，并保留不可认证时拒绝的负例。未做界面、实包或全仓验收。

2026-12-13 关联复核见[20261213-19 前端运行依赖与架构检查](ISSUE-20261213-19-architecture-check.md)、[20261213-20 材料编辑、参数重放和边界几何互相依赖](ISSUE-20261213-20-material-boundaries.md)、[20261213-27 第 37 节独立三角切分产生空包围盒](ISSUE-20261213-27-p37-independent-triangulation.md)。
