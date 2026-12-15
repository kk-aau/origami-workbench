# 20261213-42 · 混合迁移少计实际复制的普通偏好

| 项目 | 记录 |
|---|---|
| 触发 | 2026-12-13，0.13.53-tauri.124 开发树。旧浏览器既有已保存图稿又有普通设置。目标已有一个偏好值，另一个空缺 |
| 预期 | copiedValues 只计实际成功写入的项目，保留已有值。旧来源不变，重复读取不能增加计数 |
| 原因与历史 | [入口资源](ISSUE-20261213-23-workspace-resources.md) 拆分时复核发现，冻结版 [原迁移](../../.runtime/architecture-upgrade-20261213/before/src/app/browserPreferenceMigration.ts) 在写入普通偏好后才声明计数，混合路径漏计。单独迁移普通偏好的[原测试](../../tests/app/browserPreferenceMigration.test.ts)已计数，混合测试当时只核对内容与提交顺序。与 [保存目录切换](../PDF首页与保存目录-20261013.md) 的文件计数分属两个入口，尚无丢失记录证据 |
| 验收边界 | 继续要求正文完整验证、写入并发比较、来源只读以及最后提交索引。对照实际目标写入日志和再次迁移结果 |

## 2026-12-13 修复和复查

[新用例](../../tests/app/browserPreferenceMigration.test.ts)用真实文档库保存图稿，核对目标写入记录、保留值和重复导入。[改前](../../.runtime/architecture-upgrade-20261213/mixed-count-before.tap)实际写 3 条只报告 2。[合并入口](../../src/app/browserDrawingMigration.ts)现在仅在普通偏好的并发比较写入成功后计入一条，不改变原来的提交顺序。[改后](../../.runtime/architecture-upgrade-20261213/mixed-count-after.tap) 33/33，首次计数与实际一致，第二次新增为 0。独立桌面加载旧图、首次阻断、再试成功与重复打开见[实测](../../.runtime/architecture-upgrade-20261213/bench/run-migrate-AoEzLG/run.json)。未操作真实用户的旧数据。
