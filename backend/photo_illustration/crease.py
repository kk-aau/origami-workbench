"""Draw only straight, contrast-supported internal paper boundaries."""
import cv2 as cv
import numpy as np


def paths(src, fg):
    h, w = fg.shape
    d = max(h, w) / 800
    lab = cv.cvtColor(cv.GaussianBlur(src, (0, 0), 0.85 * d), cv.COLOR_BGR2LAB).astype(np.float32)
    gray = lab[:, :, 0]
    dist = cv.distanceTransform(fg.astype(np.uint8), cv.DIST_L2, 5)
    lines = cv.createLineSegmentDetector(cv.LSD_REFINE_STD).detect(gray.astype(np.uint8))[0]
    if lines is None:
        return []

    def take(img, p):
        return cv.remap(
            img,
            p[:, 0].astype(np.float32).reshape(1, -1),
            p[:, 1].astype(np.float32).reshape(1, -1),
            cv.INTER_LINEAR,
            borderMode=cv.BORDER_REPLICATE,
        )[0]

    output = []
    used = []
    for coords in sorted(lines.reshape(-1, 4), key=lambda q: -np.linalg.norm(q[:2] - q[2:])):
        a, b = coords.reshape(2, 2)
        v = b - a
        length = np.linalg.norm(v)
        if length < 24 * d:
            continue
        v /= length
        n = np.array([-v[1], v[0]])
        pts = a + np.linspace(0, 1, max(9, round(length / 4)))[:, None] * (b - a)
        t = take(dist, pts)
        if np.median(t) < 7 * d:
            continue
        # Keep only the supported run, never extend through an occlusion.
        l1 = take(gray, pts - 2.8 * d * n)
        r1 = take(gray, pts + 2.8 * d * n)
        l2 = take(gray, pts - 6.2 * d * n)
        r2 = take(gray, pts + 6.2 * d * n)
        diff = r1 - l1
        wide = r2 - l2
        s = np.sign(np.median(diff))
        signed = diff * s
        valid = (t > 4 * d) & (signed > 4.4) & ((wide * s > 2.8) | (signed > 12))
        runs = np.split(np.flatnonzero(valid), np.flatnonzero(np.diff(np.flatnonzero(valid)) > 1) + 1)
        run = max(runs, key=len)
        if len(run) < max(7, len(pts) * 0.60):
            continue
        sharp = np.median(signed[run])
        broad = np.median(np.abs(wide[run]))
        if sharp < 7.5 or sharp / max(broad, 1) < 0.47:
            continue
        p, q = pts[run[0]], pts[run[-1]]
        if np.linalg.norm(q - p) < 22 * d:
            continue
        m = (p + q) / 2
        if any(
            abs(v @ uv) > 0.96
            and abs((m - um) @ un) < 4 * d
            and abs((m - um) @ uv) < 0.42 * (length + ul)
            for um, uv, un, ul in used
        ):
            continue
        used.append((m, v, n, length))
        # Use neighboring paper pigment rather than a uniform black outline.
        sample = take(src, pts[run] + n * (-3 * d if s > 0 else 3 * d))
        col = np.median(sample, axis=0) * 0.73
        color = "#" + bytes(np.clip(np.rint(col[::-1]), 0, 255).astype("uint8")).hex()
        opacity = float(np.clip(0.29 + (sharp - 7.5) * 0.009, 0.29, 0.61))
        output.append(
            f'<path d="M{p[0]:.1f} {p[1]:.1f}L{q[0]:.1f} {q[1]:.1f}" stroke="{color}" stroke-opacity="{opacity:.2f}" stroke-width="{1.35*d:.2f}" stroke-linecap="round"/>'
        )
        if len(output) >= 75:
            break
    return output
