"""Edge-delimited facets for the local origami SVG renderer."""
import re
import cv2 as cv
import numpy as np
from .crease import paths as fold_paths


def k(n):
    return cv.getStructuringElement(cv.MORPH_ELLIPSE, (n, n))


def outline(mask, eps, minimum=0):
    c, _ = cv.findContours(mask.astype("uint8"), cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE)
    pieces = []
    for q in c:
        if abs(cv.contourArea(q)) < minimum:
            continue
        u = cv.approxPolyDP(q, eps, True).reshape(-1, 2)
        if len(u) > 2:
            pieces.append("M" + "L".join(f"{x} {y}" for x, y in u) + "Z")
    return " ".join(pieces)


def encode(bgr):
    return "#" + bytes(np.clip(np.rint(bgr[::-1]), 0, 255).astype("uint8")).hex()


def apply(photo, s, raster, paper_edges):
    w, h = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    src = cv.resize(photo, (w, h), interpolation=cv.INTER_AREA)
    ref = cv.resize(raster, (w, h), interpolation=cv.INTER_AREA)
    if ref.ndim != 3 or ref.shape[2] != 4:
        raise ValueError("RGBA needed")
    fg = ref[:, :, 3] > 127
    area = int(fg.sum())
    scale = max(h, w) / 800
    sm = cv.GaussianBlur(src, (0, 0), 1.0 * scale)
    lab = cv.cvtColor(sm, cv.COLOR_BGR2LAB)
    sharp = cv.Canny(lab[:, :, 0], 10, 28, L2gradient=True)
    for j in (1, 2):
        sharp |= cv.Canny(lab[:, :, j], 19, 44, L2gradient=True)
    dil = int(max(3, round(7 * scale))) | 1
    walls = cv.morphologyEx(sharp, cv.MORPH_CLOSE, k(dil))
    walls = cv.dilate(walls, k(3))
    core = fg & (walls == 0)
    n, labels, stats, _ = cv.connectedComponentsWithStats(core.astype("uint8"))
    paths = []
    crisp = fold_paths(src, fg) if paper_edges else []
    smooth = cv.medianBlur(src, 3)
    for j in range(1, n):
        x, y, ww, hh, a = map(int, stats[j])
        if a < max(32, round(65 * scale * scale)) or min(ww, hh) < 8 * scale or a > area * 0.45:
            continue
        x0 = max(x - 5, 0)
        y0 = max(y - 5, 0)
        x1 = min(x + ww + 5, w)
        y1 = min(y + hh + 5, h)
        sl = np.s_[y0:y1, x0:x1]
        m = labels[sl] == j
        inside = cv.erode(m.astype("uint8"), k(3)) > 0
        if np.sum(inside) < 18:
            continue
        sample = smooth[sl][inside]
        col = np.median(sample, axis=0)
        # Escape texture/gradient islands where a single color would erase detail.
        stat = lab[sl][inside].astype(np.float32)
        if (
            np.mean(np.abs(stat[:, 0] - np.median(stat[:, 0]))) > 19
            or np.median(np.linalg.norm(stat[:, 1:] - np.median(stat[:, 1:], axis=0), axis=1)) > 9
        ):
            continue
        expanded = (cv.dilate(m.astype("uint8"), k(5)) > 0) & fg[sl]
        d = outline(expanded, max(0.85, scale * 1.4), 7)
        if not d:
            continue
        # Suppress tiny texture fragments in broad dark or pale planes.
        if a < 340 * scale * scale and (np.median(stat[:, 0]) < 102 or np.median(stat[:, 0]) > 169):
            neighbors = cv.dilate(m.astype("uint8"), k(9)).astype(bool) & ~m & fg[sl]
            if (
                neighbors.any()
                and abs(np.median(stat[:, 0]) - np.median(lab[sl][:, :, 0][neighbors])) < 20
            ):
                continue
        pull = 0.12
        c = encode(col * (1 - pull) + np.median(ref[sl][inside, :3], axis=0) * pull)
        paths.append((a, f'<path d="{d}" transform="translate({x0} {y0})" fill="{c}"/>'))
    layers = (
        '<g id="face-detail" clip-path="url(#body-mask)" fill-rule="evenodd">\n'
        + "\n".join(p for _, p in sorted(paths, reverse=True)[:240])
        + "\n</g>\n"
    )
    if crisp:
        layers += (
            '<g id="structural-fold-lines" fill="none" clip-path="url(#body-mask)">'
            + "".join(crisp)
            + "</g>\n"
        )
    # Keep trusted existing silhouette and rim strokes on top of the new paper faces.
    anchor = '<path id="silhouette"'
    if anchor in s:
        s = s.replace(anchor, layers + anchor, 1)
    else:
        s = s.replace("</svg>", layers + "</svg>", 1)
    return s
