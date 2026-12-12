"""Editable, bounded light-and-shade patches on pale or cool paper."""
import re
import numpy as np
import cv2 as cv


def apply(photo, s, raster):
    W, H = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    h, w = round(H * 1.4), round(W * 1.4)
    src = cv.resize(photo, (w, h), interpolation=cv.INTER_AREA)
    rgba = cv.resize(raster, (w, h), interpolation=cv.INTER_AREA)
    fg = rgba[:, :, 3] > 127
    dist = cv.distanceTransform(fg.astype("uint8"), cv.DIST_L2, 5)
    src = cv.bilateralFilter(cv.medianBlur(src, 5), 19, 18, 9)
    lab = cv.cvtColor(src, cv.COLOR_BGR2LAB).astype(np.float32)
    ref = cv.cvtColor(rgba[:, :, :3], cv.COLOR_BGR2LAB).astype(np.float32)
    A = lab[:, :, 1] - 128
    B = lab[:, :, 2] - 128
    L = lab[:, :, 0]
    cr = np.linalg.norm(lab[:, :, 1:] - 128, axis=2)
    cref = np.linalg.norm(ref[:, :, 1:] - 128, axis=2)
    gate = dist > 4
    white = gate & (cr < 23) & (L > 135) & (cref < 29) & (ref[:, :, 0] > 101)
    blue = gate & (B < -12) & (L > 95) & (ref[:, :, 2] < 120) & (ref[:, :, 0] > 92)
    area = fg.sum()
    paths = []
    for sel, step, kind in ((white, 12, "pale"), (blue, 13, "blue")):
        if sel.sum() < 0.04 * area:
            continue
        strength = 0.82 if kind == "pale" else 0.42
        med = cv.medianBlur(np.minimum((L / step).astype("uint8"), 254), 5)
        for v in sorted(np.unique(med[sel])):
            z = sel & (med == v)
            if z.sum() < 190:
                continue
            n, labels, stats, _ = cv.connectedComponentsWithStats(z.astype("uint8"))
            for j in range(1, n):
                x, y, bw, bh, ar = map(int, stats[j])
                if ar < max(150, area * (0.00115 if kind == "pale" else 0.003)) or min(bw, bh) < 6:
                    continue
                sl = np.s_[y : y + bh, x : x + bw]
                patch = labels[sl] == j
                photoL = np.median(L[sl][patch])
                diff = photoL - np.median(ref[:, :, 0][sl][patch])
                if abs(diff) < 5 and ar < area * 0.035:
                    continue
                color = np.median(src[sl][patch], axis=0)
                contours, _ = cv.findContours(
                    patch.astype("uint8"), cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE
                )
                d = []
                for c in contours:
                    if abs(cv.contourArea(c)) < 50:
                        continue
                    ps = cv.approxPolyDP(c, 2.15, True).reshape(-1, 2)
                    if len(ps) < 3:
                        continue
                    d.append("M" + "L".join(f"{(xx+x)*W/w:.2f} {(yy+y)*H/h:.2f}" for xx, yy in ps) + "Z")
                if not d:
                    continue
                pigment = "#" + bytes(np.rint(color[::-1]).astype("uint8")).hex()
                paths.append((ar, f'<path d="{" ".join(d)}" fill="{pigment}" opacity="{strength}"/>'))
    if paths:
        layer = (
            '<g id="pale-paper-relief" fill-rule="evenodd" clip-path="url(#body-mask)">'
            + "".join(s for _, s in sorted(paths, reverse=True)[:140])
            + "</g>"
        )
        anchor = '<g id="structural-fold-lines"'
        if anchor in s:
            s = s.replace(anchor, layer + anchor, 1)
        else:
            s = s.replace("</svg>", layer + "</svg>", 1)
    return s
