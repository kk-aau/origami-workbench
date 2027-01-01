# COrigami 本地依赖

| 项目 | 来源与用途 |
|---|---|
| 源码 | [google-deepmind/origami-design](https://github.com/google-deepmind/origami-design/tree/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d)，提交 `6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d`。保留原 README、pyproject.toml、LICENSE 以及 src/bp_pipeline 全部文件 |
| 算法 | [COrigami 论文](https://arxiv.org/abs/2606.26299)及上游 Python 布局、山谷、全局平折和整形实现。本项目不包含论文中的 Gemini 模型、训练集、强化学习训练或远程推理服务 |
| 对照 | source-lock.json 中 orig 是固定提交的原始字节 SHA256，sha256 是当前源文件使用 LF 换行时的 SHA256。初次取回逐个核对 Git blob 标识 |
| 运行环境 | [Pyodide 运行时记录](runtime-licenses/README.md)。按需从本机同源加载，初次使用需要创建独立 Worker。运行资产在 `public/corigami/` |
| 上游权利信息 | Copyright 2026 Google LLC。软件 [Apache-2.0](LICENSE)，[Flat-Folder](src/bp_pipeline/third_party/flat_folder/LICENSE) 的 MIT 许可另存。非软件材料依 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。五份示例参考原库的 CAT_SIMPLE、HORNED_OWL、SPIDER_SIMPLE、FROG_LEAPING、QUEEN_ANGELFISH，并作关节命名和坐标转换 |

## 适配与边界

- `pipeline.py` 中仅对未设置的扫描时间保留 None，避免传入 timedelta。显式预算与上层协作取消保留。
- `solving/hinges.py` 的 iter_solutions 在 max_steps 为 None 时使用 itertools.count，从当前步数继续到搜索自身完成。显式步数仍按 range 执行。没有删除铰线、平折或约束检查。
- `solving/level_shifters.py` 中的口袋层移结构沿用调用方的 max_time_limit。工坊未指定时限时传入无穷大，指定时保留原值。移除了该分支额外施加的 20 秒上限，保留层移结构对铰链模式、中心折痕和最终平折的检查。
- `public/corigami/bootstrap.py` 来自固定版本 [py_worker.js](https://github.com/google-deepmind/origami-design/blob/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d/docs/editor/js/py_worker.js) 中的离线辅助库适配。计算包只装入运行需要的代码和许可，不打入上游示例网页。工坊自行实现 JSON 协议、编辑器、取消、选区和数据持久化。
- 计算线程只接受结构化骨架、布局动作和已定义参数。工程文件没有可执行 Python。原始 Python 对象只在单一 Worker 中短期复用。运行缓存不得当作验证结论。
- 两条折角路径单独处理。上游静态结果不代替工坊的独立几何与区域层序复核。保存的姿态不证明连续可折。

## 离线复建

在迁移版根目录先运行 `. ./scripts/toolchain-env.ps1`。完整工作树已附运行资源。需要重建时运行 `python -B scripts/corigami-engine.py`。常规离线检查分别用 `python -B scripts/corigami-engine.py --check` 与 `python -B scripts/corigami-runtime.py --check`。运行时重新准备及下载说明见 [运行时记录](runtime-licenses/README.md)。

运行 `node tests/corigami/python.cjs` 使用交付目录中的实际 WebAssembly 依赖复核上游计算。用本机可用的 Playwright 设置 `CORIGAMI_PLAYWRIGHT`，运行 `node --test tests/corigami/worker.mjs scripts/corigami-runtime.test.mjs`。不需要在用户电脑上安装独立 Python。
