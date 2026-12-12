# svg2pdf

本目录基于 [typst/svg2pdf](https://github.com/typst/svg2pdf) 发布的 0.13.0，提交 `ccab6d7a3081f512d412dfef456caed2caf3a698`。上游许可证见 `LICENSE-MIT`、`LICENSE-APACHE` 与 `NOTICE`。

折纸工坊修改了 `src/util/context.rs` 和 `src/render/image.rs`。一次转换内，相同格式和完整内容的栅格图共享 PDF 图像对象及其透明蒙版。每次绘制仍在自身的资源字典登记该图像，并保留原有的变换和裁切。

同一页反复交替绘制纸张正、背纹理时，优先对最近两份图像比较格式和已共享的内存引用。其他图像继续按格式和完整字节查找。
