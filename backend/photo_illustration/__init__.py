"""Offline photograph to editable fold illustration, from the supplied SVG preset."""
import math
from pathlib import PureWindowsPath

import cv2
import numpy as np

from .bands import append_paper_bands
from .chest import render
from .fill import add_rims
from .raster import render_layers
from .refine import apply
from . import dark, facets, micro, pale, relief, structure


def convert_photo(photo: bytes, name: str, *, resolution: int = 800, colors: int = 8,
                  brightness: float = 1.0, paper_edges: bool = True, mode: str = "structure") -> str:
    if mode not in ("classic", "structure"):
        raise ValueError("照片折图模式无效。")
    if type(resolution) is not int or not 320 <= resolution <= 1600:
        raise ValueError("分析分辨率须为 320 至 1600 像素的整数。")
    if type(colors) is not int or not 2 <= colors <= 24:
        raise ValueError("纸面色数须为 2 至 24 的整数。")
    if type(brightness) not in (int, float) or not math.isfinite(brightness) or not 0 <= brightness <= 2:
        raise ValueError("提亮强度须在 0 到 2 之间。")
    if type(paper_edges) is not bool:
        raise ValueError("纸边增强设置无效。")
    if not photo:
        raise ValueError("请选择照片。")
    cv2.setNumThreads(1)
    cv2.setRNGSeed(46)
    cv2.ocl.setUseOpenCL(False)
    try:
        image = cv2.imdecode(np.frombuffer(photo, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error as error:
        raise ValueError("无法读取这张照片，请检查图片尺寸和文件是否完整。") from error
    if image is None:
        raise ValueError("无法读取这张照片，请选择有效的图片文件。")
    title = "".join(c for c in PureWindowsPath(name).stem if c.isprintable())
    svg = render(image, title or "折纸照片", resolution, colors, structure=mode == "structure")
    rendered = None
    if paper_edges:
        svg = append_paper_bands(image, add_rims(image, svg))
        rendered = render_layers(svg)
    svg = apply(image, svg, rendered, brightness)
    del rendered
    if mode == "classic":
        return svg
    svg = facets.apply(image, svg, render_layers(svg, 1600), paper_edges)
    if paper_edges:
        svg = micro.apply(image, svg, render_layers(svg, 1800))
        svg = dark.apply(image, svg, render_layers(svg, 1800))
    # Both relief and pale fold detection compare the same underlying artwork
    # to the photograph. Only the final geometry pass samples their composition.
    underlay = render_layers(svg, 1800)
    if paper_edges:
        svg = pale.apply(image, svg, underlay)
    svg = relief.apply(image, svg, underlay)
    del underlay
    return structure.apply(image, svg, render_layers(svg, 1800))
