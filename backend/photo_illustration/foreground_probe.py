"""Isolated second-pass matte proposal for a dim neutral/cool layered paper scene."""
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import cv2 as cv
from .foreground import studio_mask
from .candidates import source_edges
from .structure import side


def recover(src, old):
    a = old.sum()
    if a < 0.04 * old.size:
        return None
    lab = cv.cvtColor(src, cv.COLOR_BGR2LAB)
    cool = (lab[:, :, 2] < 117) & old
    pale = (
        (np.linalg.norm(lab[:, :, 1:].astype(np.float32) - 128, axis=2) < 22)
        & (lab[:, :, 0] > 159)
        & old
    )
    if cool.sum() < 0.18 * a or pale.sum() < 0.30 * a:
        return None
    # OpenCV's RNG is thread-local. The probe re-seeds GrabCut for each exposure
    # and must not alter the RNG used to cluster the original photo's paper faces.
    with ThreadPoolExecutor(max_workers=1) as executor:
        return executor.submit(_candidate_matte, src, old, a).result()


def _candidate_matte(src, old, a):
    h, w = old.shape
    edges, xlab, _, _ = source_edges(src, old)
    zones, _ = side(src, old, xlab, edges, w, h)
    if zones:
        return None
    accepted = []
    for gain in (1.06, 1.10):
        im = np.clip(np.rint(src.astype(np.float32) * gain), 0, 255).astype("uint8")
        cv.setRNGSeed(46)
        new = studio_mask(im, cv.cvtColor(im, cv.COLOR_BGR2LAB), None)
        if new is None:
            continue
        added = new & ~old
        if not (0.055 * a < added.sum() < 0.30 * a) or (new & old).sum() < 0.96 * a:
            continue
        es, lab1, _, _ = source_edges(src, new)
        z, m = side(src, new, lab1, es, w, h)
        if m is None or len(z) != 2 or (m & added).sum() < 0.72 * added.sum():
            continue
        accepted.append((new, m, added))
    if len(accepted) < 2:
        return None
    new, m, g = accepted[0]
    alt = accepted[1][2]
    if (g & alt).sum() < 0.85 * (g | alt).sum():
        return None
    # Only use the shared, source-supported change. Preserve the old mask elsewhere.
    add = g & alt
    return old | add
