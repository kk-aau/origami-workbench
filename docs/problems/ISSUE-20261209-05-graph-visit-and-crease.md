# 图教学的折痕身份、拖线修订及恢复位置

| 触发 | 观察与原因 | 修复及检验 |
|---|---|---|
| 在真实折痕画布反向提交正确谷折 | 业务提交自然改变几何修订，作者视口投影修订与提交前模型修订并非同一读数；直接比较会丢失合法输出 | 分开记录入步视口票据、业务 before/after 修订、实际 action。检查本次生产来源、线型和整段覆盖。C1 单段及有交点的两段均从实际选区完成 |
| 在节点画布把检测器输出端拖到空处 | React Flow 的平移或适配布局可在一次拖线中另行提交布局，原先只按通用修订拒绝了仍有效的连接 | GraphCanvas 同时记录手势来源的语义对象。仅布局变化可接续提交；源步骤、目标、flow 或槽变动仍受修订检查保护 |
| 正式学习绕过分支，再重启或回退 | 线性下标无法标识分支访问或循环预算。错把数组前缀当历史会阻止继续学习或虚增完成数 | GraphRoutePolicy 重演已提交的实际入口／出边；学习库按 attempt 和 head 确认固定 mark。真实进程重启、Windows 文件占用、IndexedDB abort 和双标签 CAS 验证 |
 
复查入口为 `tests/app/tutorialGraphRouting.test.ts` 及阶段 8D 交付包中的 `slot-case.cjs`、`cross-case.cjs`、`resume-c3.cjs`、`idb-check.cjs`。历史整窗拾取见 [上一条记录](ISSUE-20261209-04-semantic-picking.md)。
