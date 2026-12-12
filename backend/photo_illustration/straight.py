"""Straighten digital stair steps without moving the underlying thin branches."""
import cv2 as cv
import numpy as np


def fit_corner_lines(raw, poly, d):
    p = poly.reshape(-1, 2).astype(np.float32)
    raw = raw.reshape(-1, 2)
    where = {tuple(x): i for i, x in enumerate(raw)}
    ix = [where[tuple(x)] for x in p]
    fitted = []
    for a, b, left, right in zip(ix, ix[1:] + ix[:1], p, np.roll(p, -1, axis=0)):
        end = b if b > a else b + len(raw)
        pts = raw[np.arange(a, end + 1) % len(raw)].astype(np.float32)
        length = np.linalg.norm(right - left)
        if length < max(9, 10 * d) or len(pts) < 7:
            fitted.append(None)
            continue
        cut = max(1, int(0.08 * len(pts)))
        vx, vy, x, y = cv.fitLine(pts[cut:-cut], cv.DIST_HUBER, 0, 0.01, 0.01).ravel()
        fitted.append((np.array([vx, vy]), np.array([x, y])))
    out = p.copy()
    for i, c in enumerate(p):
        a, b = fitted[i - 1], fitted[i]
        if a is None or b is None:
            continue
        v, x = a
        u, y = b
        A = np.column_stack((v, -u))
        if abs(np.linalg.det(A)) < 0.22:
            continue
        q = x + np.linalg.solve(A, y - x)[0] * v
        if np.linalg.norm(q - c) < 1.65 * d:
            out[i] = q
    return out


def _raster(polys, shape):
    mask = np.zeros(shape, np.uint8)
    cv.fillPoly(mask, [np.rint(p * 16).astype(np.int32) for p in polys], 1, shift=4)
    return mask.astype(bool)


def _topology(m):
    fg = cv.connectedComponents(m.astype("uint8"), connectivity=8)[0]
    bg = cv.connectedComponents((~m).astype("uint8"), connectivity=4)[0]
    return fg, bg


def simplify(c, d):
    raw = c.reshape(-1, 2)
    base = cv.approxPolyDP(c, max(0.42, d * 0.61), True).reshape(-1, 2)
    if len(base) < 4:
        return base
    mn = raw.min(0) - 5
    mx = raw.max(0) + 6
    shape = (int(mx[1] - mn[1]), int(mx[0] - mn[0]))
    old = _raster([base - mn], shape)
    core = cv.erode(old.astype("uint8"), cv.getStructuringElement(cv.MORPH_ELLIPSE, (3, 3))) > 0
    area = np.count_nonzero(old)
    thin = np.count_nonzero(core) < 0.20 * area
    for mult in (1.5, 1.1, 0.82) if thin else (2.25, 1.85, 1.45, 1.1, 0.82):
        p = cv.approxPolyDP(c, max(0.66, mult * d), True)
        if len(p) < 3 or len(p) >= len(base):
            continue
        plain = p.reshape(-1, 2)
        fit = fit_corner_lines(raw, p, d)
        for candidate in (fit, plain):
            m = _raster([candidate - mn], shape)
            diff = np.count_nonzero(old ^ m) / max(1, area)
            if diff > 0.10 or np.count_nonzero(core & ~m) > max(1, 0.008 * core.sum()):
                continue
            if _topology(old) != _topology(m):
                continue
            # A long narrow tip must not vanish simply because it is small.
            dst = cv.distanceTransform((~m).astype("uint8"), cv.DIST_L2, 5)
            if dst[old].max() > max(1.5, 2.35 * d):
                continue
            return candidate
    return base
