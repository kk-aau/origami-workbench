"""Render the pipeline's own polygon layers for comparison with the photograph."""
import re
from xml.etree import ElementTree as ET

import cairo
import cv2
import numpy as np


NUMBER_PAIR = re.compile(r"([ML])\s*(-?[\d.]+)\s+(-?[\d.]+)|Z")


def polygon_path(ctx, path):
    ctx.new_path()
    for vertex in NUMBER_PAIR.finditer(path):
        command, x, y = vertex.groups()
        if command == "M":
            ctx.move_to(float(x), float(y))
        elif command == "L":
            ctx.line_to(float(x), float(y))
        else:
            ctx.close_path()


def paint_color(ctx, color, opacity):
    red, green, blue = bytes.fromhex(color[1:])
    ctx.set_source_rgba(red / 255, green / 255, blue / 255, opacity)


def render_layers(svg, export_width=2400):
    # Only the SVG emitted by this engine reaches the intermediate renderer.
    root = ET.fromstring(svg)
    _, _, w, h = map(float, root.attrib["viewBox"].split())
    image_w, image_h = float(root.attrib["width"]), float(root.attrib["height"])
    # Preserve the original preset's 2400px export width on ordinary photos.
    # Bound the supersampled long side for very tall portraits.
    factor = min(export_width / image_w, 4096 / image_h)
    width, height = max(1, round(image_w * factor)), max(1, round(image_h * factor))
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, width, height)
    ctx = cairo.Context(surface)
    scale = min(width / w, height / h)
    ctx.translate((width - w * scale) / 2, (height - h * scale) / 2)
    ctx.scale(scale, scale)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    clip = root.find("{*}defs/{*}clipPath/{*}path").attrib["d"]
    gradients = {node.attrib["id"]: node for node in root.findall("{*}defs/{*}linearGradient")}

    def fill_source(value, alpha):
        if not value.startswith("url(#"):
            paint_color(ctx, value, alpha)
            return
        node = gradients[value[5:-1]]
        gradient = cairo.LinearGradient(*(float(node.attrib[k]) for k in ("x1", "y1", "x2", "y2")))
        gradient.set_extend(cairo.EXTEND_PAD)
        for stop in node:
            rgb = bytes.fromhex(stop.attrib["stop-color"][1:])
            gradient.add_color_stop_rgba(float(stop.get("offset", 0)), *(v / 255 for v in rgb),
                                         float(stop.get("stop-opacity", 1)) * alpha)
        ctx.set_source(gradient)

    def paint(node, inherited):
        if node.tag.rsplit("}", 1)[-1] not in ("g", "path"):
            return
        ctx.save()
        if "transform" in node.attrib:
            x, y = node.attrib["transform"].removeprefix("translate(").removesuffix(")").split()
            ctx.translate(float(x), float(y))
        if node.get("clip-path"):
            polygon_path(ctx, clip)
            ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
            ctx.clip()
            ctx.set_fill_rule(cairo.FILL_RULE_WINDING)
        style = {key: node.get(key, value) for key, value in inherited.items()}
        ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD if style["fill-rule"] == "evenodd" else cairo.FILL_RULE_WINDING)
        opacity = float(node.get("opacity", 1))
        if opacity < 1:
            ctx.push_group()
        if node.tag.endswith("}g"):
            for child in node:
                paint(child, style)
        elif node.tag.endswith("}path"):
            polygon_path(ctx, node.attrib["d"])
            if style["fill"] != "none":
                fill_source(style["fill"], float(style["fill-opacity"]))
                ctx.fill_preserve()
            if style["stroke"] != "none":
                paint_color(ctx, style["stroke"], float(style["stroke-opacity"]))
                ctx.set_line_width(float(style["stroke-width"]))
                ctx.set_line_cap(cairo.LINE_CAP_ROUND if style["stroke-linecap"] == "round" else cairo.LINE_CAP_BUTT)
                ctx.set_line_join(cairo.LINE_JOIN_ROUND if style["stroke-linejoin"] == "round" else cairo.LINE_JOIN_MITER)
                ctx.stroke()
        if opacity < 1:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(opacity)
        ctx.restore()

    defaults = {"fill": "#000000", "stroke": "none", "fill-rule": "nonzero", "fill-opacity": 1,
                "stroke-opacity": 1, "stroke-width": 1, "stroke-linecap": "butt", "stroke-linejoin": "miter"}
    for element in root:
        paint(element, defaults)
    # Cairo ARGB32 on Windows is premultiplied BGRA in memory. The detector
    # expects straight-alpha BGRA. This OpenCV conversion scales each of the
    # three channels by the same alpha, preserving their native BGR order.
    surface.flush()
    storage = np.frombuffer(surface.get_data(), dtype=np.uint8).reshape(height, surface.get_stride())
    premultiplied = storage[:, :width * 4].reshape(height, width, 4)
    return cv2.cvtColor(premultiplied, cv2.COLOR_mRGBA2RGBA)
