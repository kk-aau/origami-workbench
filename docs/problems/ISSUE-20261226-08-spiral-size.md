# ISSUE-20261226-08 · 螺旋规模限制、参数滑动和解耦手势

2026-12-26，.129 开发树，工作区为[参数化镶嵌设计](ISSUE-20261226-03-pattern-studio.md)。用户要求取消螺旋母网最多 96 面的限制，在参数输入旁加拖动条，并修正解耦后的悬停手势。

## 触发与历史保护

真实 WebView2 旧开发版在 8 臂、0 错层、6 递推层、三点共线反求和三角细分开启时显示“螺旋母网最多 96 面，请减少层数或关闭三角细分。”应得到 64 点、105 面。另一组 8 臂 12 层未细分因 96 点拦截。旧记录见 `.runtime/spiral-unlimit/ui/run-rszwVX/evidence/` 和 `before-spiral.log`。源码原始摘要在 `.runtime/spiral-unlimit/before.json`。

原[规范](../镶嵌参数化设计系统开发规范.md)的 96 点面、192 拼接总量和 256 母面约束用于普通自定义输入及重复扩张。螺旋是有限层递推，继承了同一路径的上限。需要在确认来源、点序和面环后独立处理，保留普通草图、每面 24 边、逐块 36 面、精度、数据体积和计算结果安全保护。原关联测试为 patternSpiral、patternCompile、patternArray 和历史自定义拼接。与[短边误差](ISSUE-20261226-04-pattern-precision.md)处于同一生成链，但这里在发请求之前已被拒绝。相关旋转问题见[独立记录](ISSUE-20261226-09-spiral-symmetry.md)。

参数操作原来仅能逐项键入。应保留精准输入、公式和派生量锁定，拖动可预览，取消不改变源稿，结束只记一次历史。悬停显示禁止的原始原因待确认，需区分选中、真锁定、公式和已脱离实例。

## 2026-12-26 本轮补充

前端递推、阵列检查、编译、读取，后端输入及嵌套母网曾重复套用自由草图上限。现在由 src/app/pattern 下 spiral、array、compile、topology、document，配合 tessellationParameters.ts、backend/tessellation_advanced.py 与 tessellation_spiral_source.py 核对单份螺旋和解除后的编辑点。Rust artwork.rs 读写数值来源。未声明编辑、索引有误或伪造面序列均拒绝。普通草图、逐块和真实拓扑保护继续保留。

右栏 PatternSlider、PatternFields、PatternInspector、PatternStudio 配合 Worker 做暂态预览。用户松手后只提交一次，失焦和 Esc 取消。旧版点与面未按锁定状态区分手势，复测可移动点悬停为 move，面和线为 pointer，无法完全复现用户系统绘制出的禁止图标。新版 PatternCanvas 根据每个对象和多选引用点的可动性决定 grab，沿用统一指针捕获切到 grabbing。与[旧手势](ISSUE-20261213-03-pointer-gestures.md)的原生拖放接管只有现象相似。参数图标题原有抓取正常，保留原实现。

Windows 开发版已验证 105、201、217、277、505 面，及解耦后 105、217 面的点位、改名、保存、重启、拖动和撤销。公式、锁定、窄窗与连续按键均有独立检查。光标证据为计算样式和实际位移，截图未捕获操作系统指针。新暴露的短边误报见[独立记录](ISSUE-20261226-10-spiral-short-contacts.md)。日志与可复验输入见[实测说明](../镶嵌验收/螺旋复核/说明.md)。未打包或发布。


2026-12-26 关联复核 · [自绘母网与方案库](ISSUE-20261226-11-pattern-fields.md)。十二臂七层 97 母面正常生成。保留规则螺旋独立规模规则，普通草图限制另计。

2026-12-26 关联[风筝编织实时调参](ISSUE-20261226-13-pattern-motion.md)。此次间断主要来自高频请求中断及旧画面卸载，复用已有重试、取消和新旧结果隔离。临时画面不获得层序证书。
