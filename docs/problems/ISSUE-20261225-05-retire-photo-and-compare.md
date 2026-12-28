# 移除照片转折图与折序左右对照

2026-12-25 用户明确撤下两个功能。对照[照片入口和矢量图交付](ISSUE-20261202-08-photo-illustration.md)、[照片专用引擎](ISSUE-20261203-01-photo-structure-engine.md)，退出转换和生成，仍要保留已存入旧工程的图片及矢量结果。对照[固定纸面入口](ISSUE-20261225-03-repick-fixed-face.md)、[教学视图和入口](ISSUE-20261225-02-guide-directory.md)，折序不再有整窗左右对照，保留常驻 CP、独立 CP 及主画布。折序图稿中的对比标注和其他工作区的模型比较独立于此模式。

旧代码中 Guide、旧录制视口、相机状态以及当前的 CP 选面、教学目标被同一个模式耦合。迁移时需先核实旧定义再映射，避免直接篡改已启用版本或把不存在的点击算作完成。原始记录在 `.runtime/remove-views-1225/` 及 `.runtime/strip-*-1225/`。

## 实施范围

| 操作与原行为 | 处理及兼容范围 |
| --- | --- |
| 从侧栏或折序入口进入照片转换 | 移除入口、转换界面、Rust 服务、Python 转换模块及其专用依赖。更新 `src/App.tsx`、`src/components/DiagramWorkspace.tsx`、`src-tauri/src/backend/`、`backend/tessellate.py` 及离线引擎构建与检查脚本。仍可插入普通图片，旧工程已保存的矢量作品继续显示和导出。 |
| 在折序宽窗工具栏、窄窗菜单、教学或旧工作状态进入左右对照 | 移除切换命令、专用布局和相机逻辑。保留主图、操作前后 CP 卡片及独立 CP 窗口。旧视口经 `src/tutorial/cardViews.ts` 在播放副本中映射至卡片及整窗，原数据保持不变。旧教程若直接要求点击已移除的对照按钮，提示重新绑定。 |
| 老教程在窄卡片上播放 | `DiagramLearningHost` 和 `DiagramLearningSpotlight` 适配折叠面板与真实选面，`TutorialPlaybackOverlay` 将长说明移出小卡片。展开面板本身不会代替选择纸面。目录及中英文入门图文同步。 |

## 验证结果与限制

- 使用现有 Windows 调试宿主和隔离数据，1784 × 885 及 944 × 885 的工具栏与菜单均无两个入口。「完成第一次对折」通过真实 CP 及固定纸面操作。证据保存在 `.runtime/remove-native-1225/`。窄窗「认识主图与 CP」见 `.runtime/strip-compare-v1-1225/qa/`。
- 最终 Web 构建运行三份 CP 教程的宽窄窗操作，六次完成，记录在 `.runtime/remove-views-1225/` 的 `rB`、`mB`、`dB`、`rnarrowC`、`mnarrowC`、`dnarrowC`。另从「使用教程」重新完成第一次对折，覆盖[画线反馈](ISSUE-20261225-04-stroke-guidance.md)和主图计算。入门截图取自这次运行。
- 类型检查、架构检查及前端生产构建通过。关联测试共 510 项，通过 508 项。`diagramDrawingRotation.test.ts` 的旋转自适应线宽及 `diagramImages.test.ts` 的过程图继承线宽失败。独立提取 .128 源码复跑这两份测试，同样 17 项中 15 项通过，2 项失败。对应 `final-tests.log` 和 `baseline128.log`。保留断言，线宽问题待单独处理。
- 旧矢量图与导出兼容测试通过 4 项，Rust 相关测试通过 7 项，Python 回归通过 1 项。重新构建离线引擎后核对 twist、periodic 和 primal-dual 的几何结果。未压缩引擎目录由 214133974 字节降至 139448390 字节，未测安装包体积。记录见 `.runtime/strip-photo-ui-1225/`、`.runtime/strip-photo-backend-1225/` 和 `.runtime/strip-photo-deps-1225/`。
- 修改前哈希分存于上述执行目录以及 `.runtime/strip-compare-v1-1225/`、`.runtime/strip-compare-v2-1225/`、`.runtime/stroke-core-1225/`。本次变更与文件哈希汇总在 `.runtime/remove-views-1225/final-hashes.csv`。未替换旧版安装或发布附件，未构建新桌面发行包。
