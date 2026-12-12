"""Geometry-first local SVG refinements: structural side planes and visible small overlap facets."""
import re
import cv2 as cv
import numpy as np
from .candidates import source_edges
from .micro import take


def k(n):
    return cv.getStructuringElement(cv.MORPH_ELLIPSE, (n, n))


def major(m):
    n, l, s, _ = cv.connectedComponentsWithStats(m.astype("uint8"))
    return (l == 1 + np.argmax(s[1:, 4])) if n > 1 else np.zeros_like(m, dtype=bool)


def contour(m, minarea, eps, W, H, C, label=None):
    c, _ = cv.findContours(m.astype("uint8"), cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE)
    h, w = m.shape
    paths = []
    for p in c:
        if abs(cv.contourArea(p)) < minarea:
            continue
        q = cv.approxPolyDP(p, eps, True).reshape(-1, 2)
        if len(q) < 3:
            continue
        paths.append("M" + "L".join(f"{x*W/w:.2f} {y*H/h:.2f}" for x, y in q) + "Z")
    if not paths:
        return ""
    color = "#" + bytes(np.clip(np.rint(C[::-1]), 0, 255).astype("uint8")).hex()
    ident = "" if label is None else f' id="{label}"'
    weld = "" if label else f' stroke="{color}" stroke-width="1.0" stroke-linejoin="round"'
    return f'<path{ident} d="{" ".join(paths)}" fill="{color}"{weld}/>'


def follow_lower(L, C, fg, e):
    """Follow one neutral crease through short photometric dips, then fit few segments."""
    a = e["a"]
    v = e["v"]
    n = e["n"]
    limit = e["l"]
    seq = np.arange(-0.12 * limit, 1.06 * limit, 2.8, dtype=np.float32)
    offsets = np.arange(-19, 20, dtype=np.float32)
    x = a + seq[:, None, None] * v + offsets[None, :, None] * n
    lo = take(L, x - 2.8 * n)
    hi = take(L, x + 2.8 * n)
    lo_w = take(L, x - 7 * n)
    hi_w = take(L, x + 7 * n)
    weak = np.minimum(lo - hi, 0.62 * (lo_w - hi_w))
    valid = (
        (take(C, x - 5 * n) < 23)
        & (take(C, x + 5 * n) < 23)
        & (take(fg.astype("uint8"), x - 5 * n) > 0)
        & (take(fg.astype("uint8"), x + 5 * n) > 0)
        & (lo_w < 213)
        & (hi_w > 124)
    )
    reward = np.where(valid, np.clip(weak, 0, 15), -4) - 0.067 * np.abs(offsets)[None, :]
    penalty = 0.38 * np.abs(offsets[:, None] - offsets[None, :])
    penalty[np.abs(offsets[:, None] - offsets[None, :]) > 5] = 1e4
    score = reward[0].copy()
    back = []
    for j in range(1, len(seq)):
        S = score[:, None] - penalty
        roots = np.argmax(S, axis=0)
        score = reward[j] + S[roots, np.arange(len(offsets))]
        back.append(roots)
    ids = [int(np.argmax(score))]
    for roots in reversed(back):
        ids.append(int(roots[ids[-1]]))
    ids = np.array(list(reversed(ids)))
    good = reward[np.arange(len(ids)), ids] > 2.2
    if good.sum() < 0.45 * len(ids):
        return None
    arr = np.column_stack([seq[good], offsets[ids[good]]]).astype(np.float32)
    pts = cv.approxPolyDP(arr, 3.7, False).reshape(-1, 2)
    if len(pts) > 7:
        pts = cv.approxPolyDP(pts, 5.2, False).reshape(-1, 2)
    if len(pts) < 2 or len(pts) > 7:
        return None
    return pts


def side(src, fg, pl, edges, W, H):
    h, w = fg.shape
    D = max(h, w)
    L = pl[:, :, 0]
    C = np.linalg.norm(pl[:, :, 1:] - 128, axis=2)
    yy, xx = np.mgrid[:h, :w].astype(np.float32)
    component = cv.findNonZero(fg.astype("uint8"))
    if component is None:
        return [], None
    _, _, bw, bh = cv.boundingRect(component)
    extent = max(bw, bh)
    primary = [
        e
        for e in edges
        if e["l"] > 0.30 * extent
        and e["agree"] > 0.91
        and e["neutral"] > 0.88
        and 17 < e["dl"] < 63
        and e["L"][0] > 190
        and e["touch"] < 0.022 * extent
        and e["allsafe"] > 0.94
    ]
    for top in primary:
        v, n = top["v"], top["n"]
        a = top["a"]
        P = (xx - a[0]) * v[0] + (yy - a[1]) * v[1]
        Q = (xx - a[0]) * n[0] + (yy - a[1]) * n[1]
        choices = []
        for e in edges:
            disp = (e["c"] - a) @ n
            overlap = (e["c"] - a) @ v
            if (
                e["l"] < 0.24 * extent
                or e["v"] @ v < 0.93
                or not (0.085 * extent < disp < 0.29 * extent)
                or not (-0.02 * extent < overlap < top["l"] * 1.05)
            ):
                continue
            if (
                e["agree"] < 0.70
                or e["neutral"] < 0.81
                or e["allsafe"] < 0.90
                or not (11 < e["dl"] < 48)
            ):
                continue
            choices.append(e)
        if not choices:
            continue
        low = max(choices, key=lambda e: e["l"] * e["agree"])
        col = low["a"]
        m = low["n"]
        R = (xx - col[0]) * m[0] + (yy - col[1]) * m[1]
        shape = follow_lower(L, C, fg, low)
        if shape is not None:
            lv = low["v"]
            t = (xx - col[0]) * lv[0] + (yy - col[1]) * lv[1]
            offset = np.interp(t, shape[:, 0], shape[:, 1]).astype(np.float32)
            R -= offset
        side_min = np.clip(low["L"][1] - 40, 111, 153)
        side_max = np.clip(top["L"][0] + 4, 196, 238)
        # Pale material supports the area; geometry merges its soft wrinkles.
        # Stop before the bright foreground flap and blue underside.
        valid = (
            fg & (Q > 1.1) & (xx > a[0] - 0.035 * extent) & (C < 27) & (L > side_min) & (L < side_max)
        )
        valid = cv.morphologyEx(valid.astype("uint8"), cv.MORPH_CLOSE, k(max(5, int(D * 0.018) | 1))) > 0
        valid &= fg & (Q > 1.1) & (xx > a[0] - 0.035 * extent)
        group = major(valid)
        if not (0.035 * fg.sum() < group.sum() < 0.28 * fg.sum()):
            continue
        # Make side a full surface, not layers of isolated color samples.
        ex, _ = cv.findContours(group.astype("uint8"), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(fg, dtype="uint8")
        cv.drawContours(filled, ex, -1, 1, cv.FILLED)
        group = (filled > 0) & fg
        out = []
        for upper, ident in ((True, "broad-side-upper-plane"), (False, "broad-side-lower-plane")):
            g = group & ((R <= 0) if upper else (R > 0))
            if g.sum() < 0.006 * fg.sum():
                break
            color_core = cv.erode(g.astype("uint8"), k(11)) > 0
            if not color_core.any():
                break
            color = np.median(src[color_core], axis=0)
            p = contour(group if upper else g, 20, 2.3, W, H, color, ident)
            if p:
                out.append(p)
        if len(out) == 2:
            return out, group
    return [], None


def detail(photo, b_rgba, edges, side_mask, W, H):
    src = photo
    h, w = src.shape[:2]
    D = max(h, w)
    D0 = max(W, H)
    f = D / D0
    rgb = b_rgba[:, :, :3]
    fg = b_rgba[:, :, 3] > 128
    # The occluding flap is an unusually long boundary with a bright neutral
    # upper face and materially darker or mixed paper immediately below it.
    cand = [
        e
        for e in edges
        if e["l"] > 0.19 * D0
        and e["L"][0] > 211
        and e["L"][1] < 144
        and e["agree"] > 0.82
        and e["meanC"][0] < 11
        and 0.29 < e["neutral"] < 0.89
        and e["allsafe"] > 0.94
    ]
    if not cand:
        return [], None
    e = max(cand, key=lambda e: e["l"] * e["agree"])
    a = e["a"] * f
    v = e["v"]
    n = e["n"]
    length = e["l"] * f
    yy, xx = np.mgrid[:h, :w].astype(np.float32)
    P = (xx - a[0]) * v[0] + (yy - a[1]) * v[1]
    Q = (xx - a[0]) * n[0] + (yy - a[1]) * n[1]
    R = fg & (P > -0.06 * length) & (P < 0.58 * length) & (Q > -2 * f) & (Q < 0.35 * length)
    if side_mask is not None:
        R &= cv.resize(side_mask.astype("uint8"), (w, h), interpolation=cv.INTER_NEAREST) == 0
    if R.sum() < 200:
        return [], None
    sm = cv.bilateralFilter(cv.medianBlur(src, 3), 9, 15, 5)
    lab = cv.cvtColor(sm, cv.COLOR_BGR2LAB).astype(np.float32)
    C = np.linalg.norm(lab[:, :, 1:] - 128, axis=2)
    B = lab[:, :, 2]
    cool = R & (B < 119)
    neutral = R & (C < 18)
    accepted = []
    # Compare the local artwork against the photo only after identifying the
    # blue/neutral contact. This keeps quiet same-color regions untouched.
    if cool.sum() < 0.22 * R.sum() or neutral.sum() < 0.10 * R.sum():
        return [], None
    core = cv.dilate(cool.astype("uint8"), k(max(7, int(0.052 * length) | 1))) > 0
    near = cv.dilate(neutral.astype("uint8"), k(max(7, int(0.085 * length) | 1))) > 0
    labold = cv.cvtColor(rgb, cv.COLOR_BGR2LAB).astype(np.float32)
    domain = R & (core | near)
    if np.count_nonzero(domain) < 11:
        return [], None
    feat = lab[domain].copy()
    feat[:, 0] *= 0.84
    cv.setRNGSeed(387)
    _, cl, _ = cv.kmeans(
        feat,
        11,
        None,
        (cv.TERM_CRITERIA_MAX_ITER | cv.TERM_CRITERIA_EPS, 35, 0.1),
        2,
        cv.KMEANS_PP_CENTERS,
    )
    lm = np.zeros((h, w), "uint8")
    lm[domain] = cl.ravel() + 1
    lm = cv.medianBlur(lm, 5)
    for i in range(1, 12):
        m = (lm == i) & domain
        n1, label, stats, _ = cv.connectedComponentsWithStats(m.astype("uint8"))
        for j in range(1, n1):
            x, y, bw, bh, ar = stats[j]
            if ar < max(20, 34 * f * f) or ar > 0.145 * R.sum() or min(bw, bh) < 6 * f:
                continue
            g = label == j
            if not np.mean((core & near)[g]) > 0.15:
                continue
            nc = np.median(lab[g], axis=0)
            oc = np.median(labold[g], axis=0)
            if np.linalg.norm(nc - oc) < 8 and ar < 0.055 * R.sum():
                continue
            # Avoid tracing strong antialias halos or bands against the global silhouette.
            if np.count_nonzero(g & ~cv.erode(fg.astype("uint8"), k(5)).astype(bool)) > 0.23 * ar:
                continue
            dc = contour(g, 12 * f * f, 1.45 * f, W, H, np.median(sm[g], axis=0))
            if dc:
                accepted.append((ar, dc))
    selected = []
    # Preserve a continuous occluded neutral surface. Smaller detail
    # polygons sit on top of it instead of leaving bright cracks between them.
    shadow = domain & (C < 23) & (lab[:, :, 0] > 73) & (lab[:, :, 0] < 185)
    shadow = cv.morphologyEx(shadow.astype("uint8"), cv.MORPH_CLOSE, k(max(5, int(5 * f) | 1))) > 0
    n, l, stats, _ = cv.connectedComponentsWithStats(shadow.astype("uint8"))
    for j in range(1, n):
        _, _, bw, bh, ar = stats[j]
        if ar < 95 * f * f or ar > 0.31 * R.sum() or min(bw, bh) < 7 * f:
            continue
        g = l == j
        if np.quantile(Q[g], 0.16) > 25 * f or np.mean(core[g]) < 0.30:
            continue
        p = contour(g, 25 * f * f, 1.5 * f, W, H, np.median(sm[g], axis=0))
        if p:
            selected.append(p)
    selected += [p for _, p in sorted(accepted, reverse=True)[:52]]
    # Recover small neutral paper inserts as whole faces. The combined
    # blue adjacency and occlusion tests prevent a top paper face from
    # being substituted with a bright overlay from the backdrop.
    pale = (C < 18) & (lab[:, :, 0] > 168) & R & (Q > 5 * f)
    pale = cv.morphologyEx(pale.astype("uint8"), cv.MORPH_CLOSE, k(5)) > 0
    n, l, stats, _ = cv.connectedComponentsWithStats(pale.astype("uint8"))
    for j in range(1, n):
        _, _, bw, bh, ar = stats[j]
        if ar < 25 * f * f or ar > 0.145 * R.sum() or min(bw, bh) < 5 * f:
            continue
        g = l == j
        zone = (cv.dilate(g.astype("uint8"), k(13)) > 0) & ~g
        if not zone.any() or np.mean(cool[zone]) < 0.19:
            continue
        shape = contour(g, 15 * f * f, 1.70 * f, W, H, np.median(sm[g], axis=0))
        if shape:
            selected.append(shape)
    return selected, R


def apply(photo, s, raster):
    W, H = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', s).groups())
    rgb = photo
    ram = raster
    f = min(1, 1500 / max(rgb.shape[:2]))
    hw = (round(rgb.shape[1] * f), round(rgb.shape[0] * f))
    rgb = cv.resize(rgb, hw, interpolation=cv.INTER_AREA)
    work = cv.resize(rgb, (W, H), interpolation=cv.INTER_AREA)
    top = cv.resize(ram, (W, H), interpolation=cv.INTER_AREA)[:, :, 3] > 127
    edges, pl, dt, walls = source_edges(work, top)
    sb, sm = side(work, top, pl, edges, W, H)
    lb, lm = detail(rgb, cv.resize(ram, hw, interpolation=cv.INTER_AREA), edges, sm, W, H)
    for id, p in (("structured-overlap-facets", lb), ("structured-flat-side", sb)):
        if p:
            s = s.replace(
                "</svg>",
                f'<g id="{id}" clip-path="url(#body-mask)" fill-rule="evenodd">'
                + "".join(p)
                + "</g>\n</svg>",
            )
    return s
