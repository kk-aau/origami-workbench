# 六个工作区和教学编排器的工具区统一

## 发生记录

2026-12-25，.129 之后的开发树。用户要求沿用[画布右栏](ISSUE-20261225-14-canvas-inspector.md)的现代紧凑风格，推广到其他工具区和工作区。原先侧栏、导航、参数、分段按钮和状态区各有一套尺寸。新建空白后依次切换六区，原 1200 × 760 窄窗中导航超宽 1 至 6 像素，部分镶嵌模板按钮超出可用区，三维右栏额外滚动 80 像素，旋转环和控制条有重叠。期望切换后可识别相同的工具和状态，控制区仍能拖动、展开、访问。

与[控件外观](ISSUE-20261201-04-workbench-ui.md)及[教学状态回退](ISSUE-20261225-13-lesson-state-recovery.md)关联。保留原工具 ID、折叠属性和业务组件，在实际编辑器、教学练习与编排器中分别验证。没有改变材料拓扑、求解参数、工程格式或画布投影。

## 实现

| 范围 | 修改位置与作用 |
|---|---|
| 工作台 | `src/main.tsx` 加载 `src/ui/workbenchPanels.css`。提取右栏共用尺寸和配色角色，按容器启用表单、开关、分段操作及滑条样式。保留原生键盘、焦点和高对比回退。工作区导航和状态提示由 `applicationChrome.css` 统一。 |
| 折痕编辑 | `ToolLayoutControls`、`ToolRail`、`CustomToolGroups`、`editingTools.css`、`FoldDisplayBar.css`。分组图标与开合状态、单行线型、搜索、撤销、平折工具、图层、命令条和辅助面板。排版模式沿用原拖拽区。 |
| 基础形与自动预折 | `DesignWorkspace` 和 `PrecreaseWorkspace` 统一骨架、分支、设计视图、规划选项和步序。保留基础形虚拟列表原行高。 |
| 镶嵌与模拟 | `TessellationPanel`、`TessNumberField`、`SimulationControls`、`SimulationNumberSetting` 和 `simRotationGizmo`。模板响应式换列、数值与滑条同步、旋转环与控制条分区、复用纸张正反面紧凑设置。 |
| 折序 | `DiagramWorkspace`、`DiagramPanels.css` 统一标题、操作栏、绘图工具、层序、属性与 CP 卡片。宽屏参数收为一行，窄窗仍可通过抽屉访问。 |
| 教学 | 教程导航和编排器工具栏、模块库与属性区。保持独立作者窗口的局部浅色主题，不改流程引擎和节点位置。 |

第一轮发现基础形按钮单字换行、最窄搜索框空间不足、导航标签溢出、三维工具条挡住旋转环，已修正并复测。所有测试在隔离数据目录完成。

## 实测结果

| 环境与操作 | 结果与本地证据 |
|---|---|
| Windows WebView2 调试宿主 | 原生视口 1440 × 904，另用 WebView2 模拟 1200 × 760。六区各两组，测得页面、导航及工具侧栏横向溢出均为 0。需要滚动的区域能到达末行。前后数据分别见 `.runtime/panels-desktop/native-home-kNFdY8/` 和 `native-home-VkkqyW/` 中的 `summary.json` 及截图。调试宿主显示的版本号不代表发布版本。 |
| 折痕编辑 | Edge 新建、打开图层并切换辅助线、缩放、模型操作、工具目录、类别、选择谷线、搜索、调整左栏至 192 像素、排版与取消、深色和网页平板抽屉均通过。见 `.runtime/workspace-panels/edit3/`。 |
| 基础形、预折、镶嵌 | WebView2 验证基础形四视图、图层切换、画分支和撤销。预折导入十字山谷 CP，三个开关、规划、步骤 1→2→1。镶嵌边数 4→5→6、切换空间构造、自定义及单元扭转。见 `.runtime/panel-design/native-home-zaS0XJ/`、`.runtime/panel-precrease/native-home-Y1RQr1/`、`.runtime/panel-tess/native-home-XtS89d/`。 |
| 三维与折序 | 三维载入真实折痕，模拟设置展开、收起、窄窗显示通过。折序四个属性页和四个窄屏抽屉检查通过，第四课回退、重画、播放动画、确认完成通过。见 `.runtime/panel-diagram/fixed2/`、`.runtime/workspace-panels/lesson3.log`。 |
| 作者 | 网页编排器新建、添加步骤、进入模块库。1440、1024、800 像素宽均未横向溢出。见 `.runtime/panel-author/web2/`。本轮没有重新验收独立作者窗口跨屏拖动或全部录制流程。 |
| 工程检查 | Web 与桌面前端构建、TypeScript 和架构检查通过。72 个相关测试文件共 490 项，489 项通过，无跳过。未修改任何断言。 |

唯一失败是 `diagramGlobalAppearanceIntegration.test.ts:22` 的 SVG 线宽。断言要求 2，实际自适应输出为 0.28600000000000003。使用改前独立源码和同一测试复跑，得到相同 SVG 和断言错误。与[已记录的自适应线宽问题](ISSUE-20261225-05-retire-photo-and-compare.md)现象相似，具体预期需单独核实。本次未改图稿输出逻辑。日志见 `.runtime/workspace-panels/suite.log` 和 `baseline-test.log`。

## 交付与回滚

仅修改迁移版开发树，未打包或发布。未在物理触屏上操作，未遍历每种专用构造弹窗。查看 `.runtime/workspace-panels/工作区改版对照.html` 可切换六个工作区的真实前后截图。24 张图片均已离线解码并核对尺寸。基线在该目录的 `baseline/`、`before.json`，差异清单为 `changes.json`。需要回滚时对照清单核实后续编辑，只恢复涉及文件的本次改动并移除新增样式文件，不必迁移用户数据。


## 2026-12-26 · 镶嵌设计后续

参数化属性栏复用统一字段与紧凑标题，新版窄窗口默认收起覆盖式属性。 见 [20261226-03](ISSUE-20261226-03-pattern-studio.md)。
