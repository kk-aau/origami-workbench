# ISSUE-20261126-03 · 切换分支缩略图消失及工程内持久化

## 反馈与触发

| 项目 | 内容 |
|---|---|
| 日期 | 2026-11-26 |
| 用户操作 | 折序步骤列点击不同分支 |
| 实际结果 | 其他步骤缩略图时有时无；重开文件需要重新生成 |
| 预期 | 切换分支保留其余步骤缩略图；将缩略图保存到文件，重开直接复用 |
| 状态 | 源码修复，26 项关联测试与类型检查通过；未打包、未进行真实工程 GUI 验收 |

## 根因及对应文件

`DiagramWorkspace.tsx` 用 `project.steps` 构建缩略图缓存 prune 白名单；切换分支会将未选链路步骤放到 `branchSteps`，但它们仍存在于分支树。缓存误认为这些步骤已经删除，释放图片并使重新访问时重新生成。原 `DiagramThumbnailCache` 明确为 session-only Blob URL，不写入工程。

| 文件 | 修改 |
|---|---|
| `src/app/diagramThumbnailCache.ts` | 全分支步骤 ID 集合；小尺寸 PNG 的可移植缓存、内容摘要、有效性检查、保存快照合并；32 MiB 字符串估算预算 |
| `src/components/DiagramWorkspace.tsx` | 按所有步骤及分支清理缓存；加载缓存，保存前附加；有效保存缩略图跳过仅为缩略图的后台层序准备 |
| `src/app/diagramProject.ts` | 工程增加可选 thumbnails 字段；旧工程无该字段仍兼容 |
| `tests/app/diagramThumbnailCache.test.ts` | 跨分支保留／真删除回归；JSON、分块、旧格式导出导入复用及编辑失效 |

原源码 SHA256：`.runtime/thumbnails1126/source-before.json`。未修改用户工程。

## 解决方案与保护边界

图片是现有 rasterizer 的最长边 512 像素 PNG；保持完整 PDF／主画布从原始数据生成。只存已生成图片，不因保存同步重算全工程。未访问步骤仍按需生成，下一次保存后可复用。内容摘要覆盖 CP、几何、显示层序、空间状态、纸面变形、颜色视角、标注图片、线型、裁切及尺寸；排除仅运行时的层序诊断文案和 JSON 稀疏数组差异。对象摘要 WeakMap 不强持有旧几何；生成图片的旧任务版本保护保持。

加载仅接受 PNG base64 记录，不执行缓存中的标记。持久图片字符估算内存预算 32 MiB，超出则淘汰旧缓存；原工程数据不受预算影响。运行时图片原 32 MiB LRU 保留；两者为不同预算，不宣称整个程序内存限定于此。改变步骤内容使保存图签名不匹配时按需重绘。主画布实际编辑的模型校验照常。

## 历史关联

检索缩略图缓存源码、缓存测试，以及问题索引的打开／保存／内存记录。

| 历史记录 | 关联、区别与验证 |
|---|---|
| [保存结果直接恢复](ISSUE-20261123-08-cold-open-save-computation.md) | 同为避免打开重复计算；本次只增加非权威 PNG 缓存，不将图像当作模型证明；savedSnapshot 相关测试通过 |
| [编辑后增量保存](ISSUE-20261123-09-incremental-edited-save.md) | 工程新增缓存字段须保留保存链路；indexedFile／filePreparation 相关测试通过，未测真实工程保存耗时 |
| [内存不足](ISSUE-20261123-06-gentleman-out-of-memory.md) | 图片缓存有预算，不恢复所有缩略 SVG 树常驻；未执行整机内存峰值基准，不宣称 OOM 已解决 |

## 验证与交付

| 范围 | 结果 |
|---|---|
| 缩略图缓存专项 | 11 项通过，包括跨分支切换保留、真正删除释放、保存重开零渲染、编辑后失效、旧图保留及 LRU |
| 关联保存恢复测试 | 合计 26 项通过：diagramThumbnailCache、diagramIndexedFile、diagramSavedSnapshot、diagramFilePreparation |
| 类型检查 | `tsc --noEmit` 通过 |
| 日志 | `.runtime/thumbnails1126/related-tests.log`、`types.log` |
| 用户工程／浏览器／原生实包 | 本次未执行，不以函数测试代替真实界面验收 |
| 发行 | 未打包 |

未决：复杂用户工程中的实际缓存命中率、额外文件体积和打开时长仍需实测。旧文件需先生成缩略图并保存；本次不会为未生成步骤在保存时强制计算。

另见[密集折痕工程缩略图](ISSUE-20261127-04-dense-cp-thumbnail.md)。折痕库从工程摘要读取 CP 的 SVG，该入口与本记录的折序分支 PNG 分别验证。
