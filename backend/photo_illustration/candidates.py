"""Long source edges with stable two-sided tone and paper support."""
import cv2 as cv, numpy as np
from .micro import take


def source_edges(src, fg):
    gray = cv.cvtColor(src, cv.COLOR_BGR2LAB)[:, :, 0]
    pl = cv.cvtColor(cv.GaussianBlur(src, (0, 0), 1.0), cv.COLOR_BGR2LAB).astype(np.float32)
    L = pl[:, :, 0]
    C = np.linalg.norm(pl[:, :, 1:] - 128, axis=2)
    dt = cv.distanceTransform(fg.astype("uint8"), cv.DIST_L2, 5)
    walls = cv.Canny(cv.GaussianBlur(gray, (0, 0), 1.05), 14, 39, L2gradient=True)
    walls[dt < 3] = 0
    lines = cv.HoughLinesP(walls, 1, np.pi / 360, 25, minLineLength=33, maxLineGap=16)
    out = []
    if lines is None:
        return out, pl, dt, walls
    for x, y, x2, y2 in lines.reshape(-1, 4):
        if x > x2:
            (x, y), (x2, y2) = (x2, y2), (x, y)
        a = np.array([x, y])
        b = np.array([x2, y2])
        d = b - a
        l = np.linalg.norm(d)
        v = d / l
        n = np.array([-v[1], v[0]])
        c = (a + b) * 0.5
        xy = a + np.linspace(0.07, 0.93, 55)[:, None] * d
        A = take(L, xy - 7 * n)
        B = take(L, xy + 7 * n)
        C0 = take(C, xy - 7 * n)
        C1 = take(C, xy + 7 * n)
        dL = A - B
        out.append(
            {
                "a": a,
                "b": b,
                "c": c,
                "v": v,
                "n": n,
                "l": l,
                "dl": float(np.median(dL)),
                "agree": float(np.mean(dL > 4)),
                "neutral": float(np.mean((C0 < 23) & (C1 < 23))),
                "meanC": (float(np.median(C0)), float(np.median(C1))),
                "L": (float(np.median(A)), float(np.median(B))),
                "touch": float(min(take(dt, np.stack((a, b))))),
                "allsafe": float(np.mean((take(dt, xy - 8 * n) > 0) & (take(dt, xy + 8 * n) > 0))),
            }
        )
    return sorted(out, key=lambda q: -q["l"]), pl, dt, walls
