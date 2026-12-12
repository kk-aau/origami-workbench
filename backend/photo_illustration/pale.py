"""Trace low-contrast paper steps with coherent evidence across the two flanks."""
import cv2 as cv
import numpy as np
import re
from .micro import take


def probes(src, rgba):
    h, w = src.shape[:2]
    D = max(h, w)
    d = D / 1344
    fg = rgba[:, :, 3] > 127
    dt = cv.distanceTransform(fg.astype("uint8"), cv.DIST_L2, 5)
    lab = cv.cvtColor(cv.GaussianBlur(src, (0, 0), max(0.75, 1.4 * d)), cv.COLOR_BGR2LAB).astype(
        np.float32
    )
    L = lab[:, :, 0]
    old = cv.cvtColor(rgba[:, :, :3], cv.COLOR_BGR2LAB)[:, :, 0].astype(np.float32)
    high = L - cv.GaussianBlur(L, (0, 0), max(5, 13 * d))
    ls = []
    for ratio in (1.0, 0.65, 0.45):
        for enhance in (False, True):
            lum = np.clip(127 + 4 * high, 0, 255) if enhance else L
            im = cv.resize(lum.astype(np.uint8), None, fx=ratio, fy=ratio, interpolation=cv.INTER_AREA)
            z = cv.createLineSegmentDetector(cv.LSD_REFINE_STD).detect(im)[0]
            if z is not None:
                ls.extend(z.reshape(-1, 4) / ratio)
    results = []
    offsets = np.arange(-4, 4.1, 2) * d
    for seg in sorted(ls, key=lambda p: -np.linalg.norm(p[:2] - p[2:]))[:1100]:
        a, b = seg.reshape(2, 2)
        v = b - a
        length = np.linalg.norm(v)
        if length < 32 * d:
            continue
        v /= length
        n = np.array([-v[1], v[0]], np.float32)
        t = a + np.linspace(0.035, 0.965, max(13, min(94, int(length / (2 * d)))))[:, None] * (b - a)
        if np.mean(take(dt, t) > 9 * d) < 0.75:
            continue
        p = t[None, :, :] + offsets[:, None, None] * n
        left = take(L, p - 3.5 * d * n)
        right = take(L, p + 3.5 * d * n)
        wideL = take(L, p - 8.5 * d * n)
        wideR = take(L, p + 8.5 * d * n)
        chromL = take(lab, p - 4.5 * d * n)[..., 1:]
        chromR = take(lab, p + 4.5 * d * n)[..., 1:]
        ch = np.linalg.norm(chromL - chromR, axis=-1)
        c = right - left
        bdelta = wideR - wideL
        oldc = take(old, p + 3.5 * d * n) - take(old, p - 3.5 * d * n)
        inside = take(dt, p) > 9 * d
        nearcol = (left + right) * 0.5
        # Mild luminance boundary inside one paper color, not a cast
        # shadow boundary on saturated yellow or the black substrate.
        median_chroma = np.linalg.norm((chromL + chromR) / 2 - 128, axis=-1)
        blue = (chromL[..., 1] + chromR[..., 1]) * 0.5 < 120
        paper_ok = (nearcol > 128) & ((median_chroma < 24) | blue)
        for sign in (1, -1):
            q = sign * c
            wide = sign * bdelta
            missing = (sign * oldc < q * 0.68) & (np.abs(oldc) < 21)
            active = (
                inside
                & paper_ok
                & (ch < 8)
                & (q > 3.8)
                & (q < 26)
                & (wide > q * 0.75)
                & (wide < q * 2.35)
                & missing
            )
            scores = np.sum(np.where(active, np.minimum(q, 13), 0), axis=1)
            j = np.argmax(scores)
            ix = np.flatnonzero(active[j])
            runs = np.split(ix, np.flatnonzero(np.diff(ix) > 2) + 1)
            for sel in sorted(runs, key=len, reverse=True)[:1]:
                if len(sel) < max(12, len(t) * 0.46):
                    continue
                start, end = p[j, sel[0]], p[j, sel[-1]]
                span = np.linalg.norm(end - start)
                if span < 33 * d:
                    continue
                med = np.median(q[j, sel])
                wid = np.median(wide[j, sel])
                # Avoid soft broad texture gradients, high-contrast traces
                # and long nearly flat regions without a center step.
                if med < 5.7 or med < 0.49 * wid:
                    continue
                center = (start + end) / 2
                strength = span * (med + 1) ** 0.75
                results.append((strength, center, v, n, span, start, end, sign, med))
    kept = []
    for k in sorted(results, key=lambda k: -k[0]):
        _, m, v, n, size, *_ = k
        if any(
            abs(v @ v1) > 0.96
            and abs((m - m1) @ n1) < 9 * d
            and abs((m - m1) @ v1) < 0.49 * (size + size1)
            for _, m1, v1, n1, size1, *_ in kept
        ):
            continue
        kept.append(k)
        if len(kept) >= 25:
            break
    return kept


def apply(photo, s, raster):
    W, H = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    src = photo
    h, w = src.shape[:2]
    z = min(1, 1600 / max(h, w))
    h, w = round(h * z), round(w * z)
    src = cv.resize(src, (w, h), interpolation=cv.INTER_AREA)
    rgba = cv.resize(raster, (w, h), interpolation=cv.INTER_AREA)
    d = max(h, w) / 1344
    rgb = rgba[:, :, :3]
    paths = []
    grads = []
    for j, (_, m, v, n, size, a, b, sign, c) in enumerate(probes(src, rgba)):
        t = a + np.linspace(0.10, 0.90, 25)[:, None] * (b - a)
        side = n * sign
        # Both bands fade into the local base color. Use the photo's
        # edge polarity but tie pigment to the existing artwork.
        offset = max(2.5, 4.5 * d)
        baseline = np.median(take(rgb, t), axis=0).astype(float)
        if np.max(baseline) < 90:
            continue
        for pol, delta, ww in [(1, c * 0.72, 3.2 * d), (-1, c * 1.04, 4.5 * d)]:
            outward = side * pol
            C = np.clip(baseline + pol * np.clip(delta, 5, 17), 0, 255)
            col = "#" + bytes(np.rint(C[::-1]).astype("uint8")).hex()
            mid = (a + b) / 2
            outer = mid + outward * ww
            gid = f"pale-{j}-{pol+1}"
            grads.append(
                f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{mid[0]*W/w:.2f}" y1="{mid[1]*H/h:.2f}" x2="{outer[0]*W/w:.2f}" y2="{outer[1]*H/h:.2f}"><stop stop-color="{col}" stop-opacity=".92"/><stop offset="1" stop-color="{col}" stop-opacity="0"/></linearGradient>'
            )
            xy = [a, b, b - (b - a) * 0.13 + outward * ww, a + (b - a) * 0.13 + outward * ww]
            q = "M" + "L".join(f"{x*W/w:.2f} {y*H/h:.2f}" for x, y in xy) + "Z"
            paths.append(f'<path d="{q}" fill="url(#{gid})"/>')
    if paths:
        s = s.replace(
            "</svg>",
            "<defs>"
            + "".join(grads)
            + '</defs><g id="low-contrast-paper-folds" clip-path="url(#body-mask)">'
            + "".join(paths)
            + "</g></svg>",
        )
    return s
