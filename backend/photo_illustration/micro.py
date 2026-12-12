"""Narrow highlight/shadow strips supported by both sides of the source image."""
import re
import numpy as np
import cv2 as cv


def take(im, p):
    shape = p.shape[:-1]
    q = p.reshape(-1, 2).astype(np.float32)
    return cv.remap(
        im,
        q[:, 0].reshape(1, -1),
        q[:, 1].reshape(1, -1),
        cv.INTER_LINEAR,
        borderMode=cv.BORDER_REPLICATE,
    ).reshape(shape + im.shape[2:])


def detect(src, fg, ref=None):
    h, w = fg.shape
    D = max(h, w)
    d = D / 1100
    dist = cv.distanceTransform(fg.astype(np.uint8), cv.DIST_L2, 5)
    sm = cv.GaussianBlur(src, (0, 0), 0.72 * d)
    L = cv.cvtColor(sm, cv.COLOR_BGR2LAB)[:, :, 0].astype(np.float32)
    candidates = []
    for ratio in (1.0, 0.68):
        img = cv.resize(L, None, fx=ratio, fy=ratio, interpolation=cv.INTER_AREA)
        lines = cv.createLineSegmentDetector(cv.LSD_REFINE_STD).detect(img.astype(np.uint8))[0]
        if lines is not None:
            candidates.extend(lines.reshape(-1, 4) / ratio)
    chosen = []
    delta = np.arange(-5, 5.01, 1.0) * d
    for seg in sorted(candidates, key=lambda q: -np.linalg.norm(q[:2] - q[2:]))[:900]:
        a, b = seg.reshape(2, 2)
        v = b - a
        length = float(np.linalg.norm(v))
        if length < 22 * d:
            continue
        v /= length
        n = np.array([-v[1], v[0]], np.float32)
        t = a + np.linspace(0.035, 0.965, max(10, min(82, int(length / (2 * d)))))[:, None] * (b - a)
        if np.mean(take(dist, t) > 6 * d) < 0.72:
            continue
        coords = t[None, :, :] + delta[:, None, None] * n
        center = take(L, coords)
        left = take(L, coords - 4.4 * d * n)
        right = take(L, coords + 4.4 * d * n)
        innerL = take(L, coords - 2.4 * d * n)
        innerR = take(L, coords + 2.4 * d * n)
        for sign in (1, -1):
            sig = np.minimum(sign * (center - left), sign * (center - right))
            narrow = np.minimum(sign * (center - innerL), sign * (center - innerR))
            val = (sig > 5.1) & (narrow > 2.2) & (take(dist, coords) > 6 * d)
            j = int(np.argmax(np.sum(np.where(val, np.minimum(sig, 32), 0), axis=1)))
            ids = np.flatnonzero(val[j])
            runs = np.split(ids, np.flatnonzero(np.diff(ids) > 2) + 1)
            run = max(runs, key=len)
            if len(run) < max(8, 0.43 * len(t)):
                continue
            p, q = coords[j, run[0]], coords[j, run[-1]]
            ll = float(np.linalg.norm(q - p))
            if ll < 19 * d:
                continue
            contrast = float(np.median(sig[j, run]))
            side = np.median(np.abs(left[j, run] - right[j, run]))
            if contrast < 6.8 or side > max(17, contrast * 2.7):
                continue
            if ref is not None:
                xy = coords[j, run]
                rr = np.minimum(
                    sign * (take(ref, xy) - take(ref, xy - 4.4 * d * n)),
                    sign * (take(ref, xy) - take(ref, xy + 4.4 * d * n)),
                )
                if np.median(rr) > 0.72 * contrast:
                    continue
            rgb = np.median(take(sm, coords[j, run]), axis=0)
            if sign > 0 and np.max(rgb) < 100:
                continue  # suppress glints on dark surfaces
            if sign < 0 and np.max(rgb) < 94:
                continue
            mid = (p + q) / 2
            if any(
                abs(v @ v1) > 0.96
                and abs((mid - m1) @ n1) < 4.5 * d
                and abs((mid - m1) @ v1) < 0.47 * (l1 + ll)
                for m1, v1, n1, l1, *_ in chosen
            ):
                continue
            chosen.append((mid, v, n, ll, p, q, contrast, rgb, sign))
            if len(chosen) >= 95:
                break
        if len(chosen) >= 95:
            break
    return chosen


def apply(photo, s, raster):
    W, H = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    src = photo
    h, w = src.shape[:2]
    ratio = min(1.0, 1600 / max(h, w))
    h, w = round(h * ratio), round(w * ratio)
    src = cv.resize(src, (w, h), interpolation=cv.INTER_AREA)
    rgba = cv.resize(raster, (w, h), interpolation=cv.INTER_AREA)
    fg = rgba[:, :, 3] > 127
    ref = cv.cvtColor(rgba[:, :, :3], cv.COLOR_BGR2LAB)[:, :, 0].astype(np.float32)
    nodes = []
    for mid, v, n, ll, p, q, c, rgb, sign in detect(src, fg, ref):
        d = max(h, w) / 1100
        width = d * np.clip(1.4 + 0.035 * c, 1.7, 3.3)
        # Taper the observed in-plane feature into the neighboring face.
        contour = [
            p,
            p + (q - p) * 0.14 + n * width / 2,
            q - (q - p) * 0.14 + n * width / 2,
            q,
            q - (q - p) * 0.14 - n * width / 2,
            p + (q - p) * 0.14 - n * width / 2,
        ]
        path = "M" + "L".join(f"{x*W/w:.2f} {y*H/h:.2f}" for x, y in contour) + "Z"
        pigment = "#" + bytes(np.clip(np.rint(rgb[::-1]), 0, 255).astype(np.uint8)).hex()
        opacity = np.clip(0.5 + (c - 7) * 0.022, 0.5, 0.95)
        nodes.append(f'<path d="{path}" fill="{pigment}" opacity="{opacity:.2f}"/>')
    if nodes:
        s = s.replace(
            "</svg>",
            '<g id="fine-lips-and-seams" clip-path="url(#body-mask)">' + "".join(nodes) + "</g>\n</svg>",
        )
    return s
