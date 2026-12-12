"""Trace narrow dark junctions in the full-resolution photo, without inferring hidden links."""
import re
import cv2 as cv
import numpy as np
from .straight import simplify, _raster, _topology


def extract(src, fg):
    h, w = fg.shape
    d = max(h, w) / 1344
    lab = cv.cvtColor(cv.GaussianBlur(src, (0, 0), max(0.45, d * 0.60)), cv.COLOR_BGR2LAB).astype(
        np.float32
    )
    L = lab[:, :, 0]
    C = np.linalg.norm(lab[:, :, 1:] - 128, axis=2)
    pig = (C > 38) & (L > 117) & fg
    width = max(9, int(35 * d) | 1)
    near = cv.blur(pig.astype(np.float32), (width, width))
    Lback = cv.blur((L * pig), (width, width)) / np.maximum(near, 0.001)
    Cback = cv.blur((C * pig), (width, width)) / np.maximum(near, 0.001)
    floor = cv.distanceTransform(fg.astype(np.uint8), cv.DIST_L2, 5)
    allowed = (
        (near > 0.27) & (floor > max(1.4, 2 * d)) & (L < 102) & (Lback - L > 54) & (C < 0.64 * Cback)
    )
    hard = allowed & (L < 85) & (Lback - L > 69) & (C < 0.55 * Cback)
    n, label, stats, _ = cv.connectedComponentsWithStats(allowed.astype("uint8"))
    # Require an actual dark core, not an isolated dim speck from illumination.
    good = []
    area = fg.sum()
    for j in range(1, n):
        a = stats[j, 4]
        if a < max(10, 13 * d * d) or a > area * 0.04:
            continue
        z = label == j
        if hard[z].sum() >= max(5, 0.23 * a):
            good.append(j)
    seed = np.isin(label, good)
    if not good:
        return seed, 0
    # Relax color only near confirmed near-black segments. This restores
    # photographed partial-dark edge pixels without drawing across yellow.
    ring = cv.distanceTransform((~seed).astype("uint8"), cv.DIST_L2, 5)
    more = (
        (near > 0.16)
        & (floor > 2 * d)
        & (ring < 8 * d)
        & (L < 95)
        & (Lback - L > 53)
        & (C < 0.78 * Cback)
    )
    broad_size = max(15, int(65 * d) | 1)
    field = cv.blur(pig.astype(np.float32), (broad_size, broad_size))
    nativeL = cv.cvtColor(src, cv.COLOR_BGR2LAB)[:, :, 0]
    # Thin runs can sit in a shaded pocket. Use the broader surrounding
    # paper cue but keep the continuation on observed near-black pixels.
    more |= (field > 0.25) & (floor > 2 * d) & (nativeL < 78) & (C < 42) & (ring < 36 * d)
    n, lab2, _, _ = cv.connectedComponentsWithStats((seed | more).astype("uint8"))
    seed = np.isin(lab2, np.unique(lab2[seed]))
    return seed, len(good)


def apply(photo, s, raster):
    W, H = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    src = photo
    h, w = src.shape[:2]
    scale = min(1, 1800 / max(h, w))
    h, w = round(h * scale), round(w * scale)
    src = cv.resize(src, (w, h), interpolation=cv.INTER_AREA)
    rgba = cv.resize(raster, (w, h), interpolation=cv.INTER_AREA)
    mask, count = extract(src, rgba[:, :, 3] > 127)
    if count:
        contours, _ = cv.findContours(mask.astype(np.uint8), cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE)
        original = []
        fitted = []
        for c in contours:
            if abs(cv.contourArea(c)) < 3:
                continue
            raw = cv.approxPolyDP(c, max(0.42, max(h, w) / 2200), True).reshape(-1, 2)
            if len(raw) < 3:
                continue
            original.append(raw)
            fitted.append(simplify(c, max(h, w) / 1344))
        if not original:
            return s
        old_mask = _raster(original, (h, w))
        new_mask = _raster(fitted, (h, w))
        same_topology = _topology(old_mask) == _topology(new_mask)
        close = (old_mask & new_mask).sum() >= 0.90 * (old_mask | new_mask).sum()
        paths = []
        for p in fitted if same_topology and close else original:
            paths.append("M" + "L".join(f"{x*W/w:.2f} {y*H/h:.2f}" for x, y in p) + "Z")
        color = np.percentile(src[mask], 42, axis=0)
        pigment = "#" + bytes(np.clip(np.rint(color[::-1]), 0, 255).astype(np.uint8)).hex()
        layer = (
            '<g id="native-dark-junctions" clip-path="url(#body-mask)" fill-rule="evenodd">'
            + f'<path d="{" ".join(paths)}" fill="{pigment}"/></g>'
        )
        s = s.replace("</svg>", layer + "</svg>")
    return s
