"""Independent subpixel line-art fixture renderer and local peak evaluation."""
import argparse
import hashlib
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import onnxruntime as ort


def fixture(seed):
    """Sixteen isolated cells per tile. Draw at 4x and area downsample."""
    rng = np.random.default_rng(seed)
    batch = np.ones((512, 512, 3), dtype=np.float32)
    expected = []
    types = ["x", "star", "boundary", "single", "dense", "sparse", "aux", "dash",
             "noise", "thin", "bold", "blank", "grid", "grid", "x", "tee"]
    y, x = np.mgrid[:448, :448].astype(np.float32) / 4 - 55.875
    for i, name in enumerate(types):
        oy, ox = 32 + i // 4 * 112, 32 + i % 4 * 112
        width = rng.uniform(1.1, 3.7)
        if name == "thin":
            width = rng.uniform(.6, 1.1)
        if name == "bold":
            width = rng.uniform(4., 6.)
        angle = rng.uniform(0, np.pi) if name != "grid" else 0
        c, s = np.cos(angle), np.sin(angle)
        rot = np.array([[c, -s], [s, c]])
        bias = rng.uniform(-.5, .5, size=2)
        cell = np.ones((448, 448, 3), dtype=np.float32)
        points = set()
        colors = [(1, 0, .05), (0, .1, 1), (.1, .1, .1)]

        def stroke(a, b, auxiliary=False):
            if not auxiliary:
                points.update((a, b))
            start = rot @ a + bias
            delta = rot @ (np.subtract(b, a))
            along = ((x-start[0])*delta[0] + (y-start[1])*delta[1]) / (delta @ delta)
            u = along.clip(0., 1.)
            mask = ((x - start[0] - u * delta[0]) ** 2
                    + (y - start[1] - u * delta[1]) ** 2 <= (width / 2) ** 2)
            if name == "dash":
                mask &= (u * np.linalg.norm(delta) + 1) % 10 < 7.
            cell[mask] = ((.05, .88, .88) if auxiliary else colors[rng.integers(3)])

        if name in ("grid", "dense", "sparse"):
            gap = {"grid": 14, "dense": 8, "sparse": 26}[name]
            lines = list(range(-28 // gap + 1, 28 // gap + 1))
            for j in lines:
                stroke((gap*j, -34), (gap*j, 34))
                stroke((-34, gap*j), (34, gap*j))
                points.update((gap*j, gap*k) for k in lines)
        elif name != "blank":
            stroke((-40, 0), (40, 0))
            if name == "aux":
                stroke((0, -37), (0, 37), auxiliary=True)
            elif name != "single":
                stroke((0, 0 if name in ("boundary", "tee") else -40), (0, 40))
                points.add((0, 0))
            if name == "star":
                stroke((-30, -30), (30, 30))
                stroke((30, -30), (-30, 30))
        patch = cell.reshape(112, 4, 112, 4, 3).mean((1, 3))
        if name == "noise":
            patch = (patch * .91 + rng.normal(0., .045, patch.shape)).clip(0., 1.)
        batch[oy:oy+112, ox:ox+112] = patch
        # The first four samples average to pixel center -55.5.
        xy = np.asarray([rot @ point + bias + (ox+55.5, oy+55.5)
                         for point in sorted(points)]).reshape(-1, 2)
        expected.append((name, ox, oy, xy))
    return batch.transpose(2, 0, 1)[None].copy(), expected


def peaks(values, threshold):
    heat = values[0]
    max3 = np.lib.stride_tricks.sliding_window_view(heat, (3, 3)).max(axis=(-1, -2))
    y, x = np.where((heat[1:-1, 1:-1] >= max3) &
                    (max3 > np.log(threshold / (1 - threshold))))
    y += 1
    x += 1
    xy = np.stack([x + 3 * values[1, y, x], y + 3 * values[2, y, x]], -1)
    scores = 1 / (1 + np.exp(-heat[y, x]))
    accepted = []
    for i in np.argsort(-scores):
        if not accepted or ((xy[accepted] - xy[i])**2).sum(1).min() >= 1:
            accepted.append(i)
    return xy[accepted], scores[accepted]


def statistics(samples, threshold):
    results = {}
    for xy, scores, expected in samples:
        for name, x, y, truth in expected:
            mask = ((scores >= threshold) & (xy[:, 0] >= x) & (xy[:, 1] >= y)
                    & (xy[:, 0] < x + 112) & (xy[:, 1] < y + 112))
            predicted = xy[mask]
            errors = []
            distances = np.linalg.norm(predicted[:, None] - truth[None], axis=-1)
            if len(truth):
                for row in distances:
                    j = row.argmin()
                    if row[j] <= 2:
                        errors.append(row[j])
                        distances[:, j] = np.inf
            for key in (name, "total"):
                line = results.setdefault(key, [0, 0, []])
                line[0] += len(truth)
                line[1] += len(predicted)
                line[2].extend(errors)
    rows = {}
    for key, (actual, predictions, error) in results.items():
        tp = len(error)
        rows[key] = dict(actual=actual, predictions=predictions, matched=tp,
                         precision=round(tp / max(1, predictions), 4),
                         recall=round(tp / max(1, actual), 4),
                         f1=round(2 * tp / max(1, predictions + actual), 4),
                         mean_px=round(float(np.mean(error)), 4) if tp else None)
    return rows


def stress(session, threshold):
    """Probe shallow angles, wide ink and long straight segments separately."""
    y, x = np.mgrid[:512, :512].astype("float32") - 256.
    widths = (.5, 1., 2., 3., 4., 5., 6., 7., 9., 11.)
    groups = {"ordinary": [0, 0], "acute": [0, 0], "wide": [0, 0]}
    for width in widths:
        for angle in (90, 45, 22.5, 11.25, 7):
            theta = np.deg2rad(angle)
            image = np.ones((3, 512, 512), dtype=np.float32)
            for channel, offset in [(0, x), (2, x*np.cos(theta) + y*np.sin(theta))]:
                alpha = np.clip(.5 * width + .5 - abs(offset), 0., 1.).astype("float32")
                image *= 1-alpha[None]
                image[channel] += alpha
            output, = session.run(["vertices"], {"image": image[None]})
            points, _ = peaks(output[0], threshold)
            points = points[(np.abs(points - 256) < 190).all(1)]
            group = "acute" if angle < 22.5 else "wide" if width > 6. else "ordinary"
            groups[group][1] += 1
            if len(points) == 1 and np.linalg.norm(points[0] - 256) <= 2.:
                groups[group][0] += 1
    return groups


def support(session):
    """Probe both dense output channels on 200px strokes and blank paper."""
    image = np.ones((1, 3, 512, 512), dtype=np.float32)
    palette = {"red": (1, .03, .03), "blue": (.04, .1, 1), "black": (0, 0, 0),
               "cyan": (.04, .9, .9), "light_gray": (.75, .75, .75)}
    for i, color in enumerate(palette.values()):
        image[0, :, 100 + 60*i:102 + 60*i, 150:350] = np.array(color)[:, None, None]
    output, = session.run(["vertices"], {"image": image})
    scores = 1 / (1 + np.exp(-output[0, 3:]))
    results = {}
    for i, name in enumerate([*palette, "paper"]):
        mean = scores[:, 100 + 60*i:102 + 60*i, 165:335].mean(axis=(1, 2))
        results[name] = [round(float(m), 4) for m in mean]
    return results


def paper_contacts(session, threshold):
    """Multi-ray and neighboring edge contacts, with evaluation windows away from tips."""
    rng = np.random.default_rng(308146)
    groups = {"fan": [0, 0], "neighbors": [0, 0]}
    y, x = np.mgrid[:112, :112].astype("float32") - 55.5
    for trial in range(8):
        image = np.ones((1, 3, 512, 512), dtype=np.float32)
        expected = []
        for i in range(16):
            ox, oy = 32 + i % 4 * 112, 32 + i // 4 * 112
            cx, cy = rng.uniform(-.5, .5, size=2)
            theta = ((i % 4) * np.pi / 2 + rng.uniform(-.06, .06))
            c, s = np.cos(theta), np.sin(theta)
            along = (x-cx)*c + (y-cy)*s
            normal = (y-cy)*c - (x-cx)*s
            width = rng.uniform(.85, 5.6)
            paper = rng.uniform(1.4, 7.5)
            cell = image[0, :, oy:oy+112, ox:ox+112]
            if i < 8:
                name = "fan"
                contacts = [0.]
                rays = [(0., angle) for angle in np.linspace(
                    -rng.uniform(.65, 1.2), rng.uniform(.65, 1.2), 2 + (i+trial) % 3)]
            else:
                name = "neighbors"
                gap = rng.uniform(7., 20.)
                contacts = [-gap/2, gap/2]
                rays = [(offset, offset * rng.uniform(.005, .04)) for offset in contacts]
            for j, (offset, direction) in enumerate(rays):
                d = abs((along-offset)*np.cos(direction) - normal*np.sin(direction))
                alpha = np.clip(.5 * width + .5 - d, 0., 1.) * (normal > 0.)
                cell *= 1-alpha[None]
                cell[2*(j % 2)] += alpha
            cell *= np.clip(.5 + abs(normal) - .5 * paper, 0., 1.)[None]
            center = np.array([ox+55.5+cx, oy+55.5+cy])
            expected.append((name, center, center + np.outer(contacts, [c, s])))
        output, = session.run(["vertices"], {"image": image})
        points, _ = peaks(output[0], threshold)
        for name, center, truth in expected:
            local = points[(np.abs(points-center) < 24).all(1)]
            groups[name][1] += 1
            if len(local) == len(truth):
                distances = np.linalg.norm(local[:, None]-truth[None], axis=-1)
                if distances.min(axis=0).max() <= 2.:
                    groups[name][0] += 1
    return groups


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--holdout", action="store_true")
    args = parser.parse_args()
    cfg = json.loads((args.folder / "manifest.json").read_text(encoding="utf-8"))
    assert cfg["model"]["url"] == "model.onnx"
    assert cfg["inference"]["image_size"] == 1024
    assert cfg["inference"]["preprocessing"] == "rgb_chw_float32_0_1_pixel_v1"
    assert cfg["outputs"]["pixel_evidence"] == "vertices"
    weights = (args.folder / "model.onnx").read_bytes()
    assert hashlib.sha256(weights).hexdigest() == cfg["model"]["sha256"]
    assert len(weights) == cfg["model"]["size_bytes"]
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    session = ort.InferenceSession(weights, opts, providers=["CPUExecutionProvider"])
    model_input, = session.get_inputs()
    model_output, = session.get_outputs()
    assert model_input.name == "image" and model_input.shape == [1, 3, 512, 512]
    assert model_output.name == "vertices" and model_output.shape == [1, 5, 512, 512]
    assert model_input.type == model_output.type == "tensor(float)"
    threshold = cfg["inference"]["threshold"]
    assert 0 < threshold < 1
    samples, times = [], []
    for index in range(6 if args.holdout else 4):
        image, labels = fixture((581340 if args.holdout else 51248) + index)
        start = perf_counter()
        tensor, = session.run(["vertices"], {"image": image})
        times.append(perf_counter() - start)
        assert tensor.shape == (1, 5, 512, 512) and np.isfinite(tensor).all()
        samples.append((*peaks(tensor[0], min(threshold, .2)), labels))
    print("Median inference ms, four CPU threads:", round(np.median(times) * 1000, 1))
    if not args.holdout:
        for thr in (.25, .35, .45, .55, .65, .75, .85):
            print(thr, statistics(samples, thr)["total"])
        print("Crossings [matched, total]", stress(session, threshold))
        print("Paper contacts [matched, total]", paper_contacts(session, threshold))
        print("Support [crease, auxiliary]", support(session))
    print(json.dumps(statistics(samples, threshold), indent=2))
