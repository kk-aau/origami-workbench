"""Generate a *sample* catalogue of 22.5 degree bases from local grid topologies.

Run prepare.py first for the vendored SEARCH-22.5 kernel. Does not import a
server or open a database. Run with -B. --out must be dedicated to this build.
Increase --count to extend a run. A retained sources.jsonl or the compact
tilings.jsonl.gz archive from pack.py can be replayed with --replay in a
fresh directory without repeating MILP or depending on its seed selection.
Use --merge to append completed builds in input order, keeping the first
representative of each crease pattern under rotations and reflections.
No claim about final layer order is made. In candidates.jsonl 0 means an
unassigned hinge, 1 boundary, 2 mountain and 3 valley. Origin at upper left.
"""
import argparse
import collections
import gzip
import hashlib
import itertools
import json
import math
import multiprocessing
import os
from pathlib import Path
import random
import sys
import time

from prepare import DEPS, REVISION, VENDOR, verify_source

SYMMETRIES = ("book", "diag", "none")
sys.path[:0] = [str(VENDOR), str(DEPS)]


def load_kernel():
    global nx, np, solve_tiling, export_frozen_blob, is_valid_tiling_global
    global build_crease_pattern, add_hinges, load_frozen_blob, cp_to_fold, extract_eigenvalues
    import networkx as nx
    import numpy as np
    from src.engine.topology225 import is_valid_tiling_global
    from src.engine.topology2tiling import solve_tiling, export_frozen_blob
    from src.engine.tiling2cp import build_crease_pattern, add_hinges, load_frozen_blob
    from src.engine.fold225 import cp_to_fold
    from src.engine.tree import extract_eigenvalues


def encode(record):
    return json.dumps(record, separators=(",", ":"), allow_nan=False)


def digest(record):
    return hashlib.sha256(encode(record).encode()).hexdigest()[:20]


def shape_key(record):
    """D4 equivalence of the CP including crease types, independent of ID.

    Quantize once before reflecting. Integer zero has no sign bit, so a
    reflection of a point on either midline cannot affect the hash. Original
    floating coordinates and the first representative's ID remain untouched.
    """
    def grid(x, y):
        return round((x - 0.5) * 10**10), round((y - 0.5) * 10**10)

    def transform(sx, sy, swap):
        def point_at(x, y):
            return (sy*y, sx*x) if swap else (sx*x, sy*y)
        return sorted((t, *sorted((point_at(*a), point_at(*b)))) for t, a, b in segments)

    segments = [(t, grid(x, y), grid(u, v)) for t, x, y, u, v in record["cp"]]
    return digest(min(
        transform(*args) for args in itertools.product((-1, 1), (-1, 1), (False, True))
    ))


def cwks(tree):
    # Same bin order, float32 accumulation and normalization as SEARCH-22.5
    # database/tilings/faiss_cache.py. No FAISS or stored trees required.
    # The index builder explicitly casts the spectrum before taking logs.
    # The upstream *query* path, by contrast, keeps float64 eigenvalues.
    spectrum = extract_eigenvalues(tree).astype(np.float32)
    energies = np.linspace(3.0, 10.0, 64)
    log_values = np.log(spectrum[spectrum > 1e-6])
    delta = energies[:, None] - log_values
    masses = np.exp(-np.square(delta) / (2 * (2 * (7 / 63)) ** 2))
    result = np.cumsum(masses.sum(axis=1).astype(np.float32))
    if not np.all(np.isfinite(result)) or result[-1] <= 0:
        raise ValueError("empty spectrum")
    return (result / result[-1]).tolist()


def point(vertex):
    x, y = vertex.to_cartesian()
    if not (-1e-12 <= x <= 1 + 1e-12 and -1e-12 <= y <= 1 + 1e-12):
        raise ValueError("off paper")
    return [min(1, max(0, x)), min(1, max(0, 1 - y))]


def extract(source):
    random.seed(source["seed"])
    blob = dict(source["blob"])
    for key in ("vertices", "pos_4d"):
        blob[key] = {int(i): v for i, v in blob[key].items()}
    graph, pos, faces = load_frozen_blob(blob)
    n = source["n"]
    cp = build_crease_pattern(graph, pos, faces, N=n)
    # Upstream mutates this instance after each chosen hinge. Identical
    # committed states give exactly the same next move. Ignore trial clones.
    visited = set()
    kawasaki_errors = cp.kawasaki_errors
    def watch():
        state = (tuple(cp.vertices), tuple(cp.edges))
        if state in visited:
            raise ValueError("hinge cycle")
        visited.add(state)
        return kawasaki_errors()
    cp.kawasaki_errors = watch
    try:
        add_hinges(cp)
    finally:
        del cp.kawasaki_errors
    if cp.kawasaki_errors():
        raise ValueError("Kawasaki")
    fold = cp_to_fold(cp)
    tree = fold.get_tree_and_packing()[0]
    if len(tree) < 4 or not nx.is_tree(tree):
        raise ValueError("no branching tree")
    indices = {v: i for i, v in enumerate(tree)}
    branches = [[indices[u], indices[v], float(data["length"])]
                for u, v, data in tree.edges(data=True)]
    if any(not math.isfinite(d) or d <= 0 for _, _, d in branches):
        raise ValueError("bad length")
    vertices = [point(v) for v in cp.vertices]
    types = {"h": 0, "b": 1, "m": 2, "v": 3}
    lines = [[types[t], *vertices[u], *vertices[v]] for u, v, t in cp.edges]
    tiles = [[*point(pos[u]), *point(pos[v])] for u, v in graph.edges()]
    # Stable ID for this exact representative. Its float serialization may
    # include signed zero. Actual geometric deduplication uses shape_key.
    def transformed(swap, sx, sy):
        pts = [(round(sx * (x - 0.5), 11), round(sy * (y - 0.5), 11))
               for x, y in vertices]
        if swap:
            pts = [(y, x) for x, y in pts]
        return sorted((t, *sorted((pts[u], pts[v]))) for u, v, t in cp.edges)
    key = digest(min(transformed(*args) for args in itertools.product([0, 1], [-1, 1], [-1, 1])))
    record = dict(id=key, n=n, symmetry=source["symmetry"], tree=branches,
                  cp=lines, vector=cwks(tree))
    return record, dict(id=key, tiles=tiles), dict(source, id=key)


def boundary(n):
    return [((i, j), (i+1, j)) for j in (0, n) for i in range(n)] + [
        ((j, i), (j, i+1)) for j in (0, n) for i in range(n)]


def solve(job):
    if "blob" in job:
        row = extract(job)
        if row[0]["id"] != job["id"]:
            raise ValueError(f"replay mismatch for {job['id']}")
        return [row], []
    n, symmetry = job["n"], job["symmetry"]
    edges = [(tuple(a), tuple(b)) for a, b in job["edges"]] + boundary(n)
    if not is_valid_tiling_global(edges):
        return [], ["invalid topology"]
    graph = nx.Graph()
    graph.add_edges_from(edges)
    nx.set_node_attributes(graph, {u: u for u in graph}, "pos")
    solutions = solve_tiling(graph, N=n, symmetry=symmetry, num_solutions=1)
    if not solutions:
        return [], ["no solution"]
    rows, errors = [], []
    for graph, _, pos, faces, index in solutions:
        blob = export_frozen_blob(graph, pos, index, faces)
        try:
            rows.append(extract(dict(job, blob=blob)))
        except (ValueError, RuntimeError, AssertionError, IndexError, KeyError,
                ZeroDivisionError, OverflowError) as error:
            errors.append(f"{type(error).__name__}: {str(error)[:100]}")
    return rows, errors


def topology_samples(n, symmetry, seed, exhaustive=False):
    """Pick whole reflection orbits. Crossing diagonals and loose ends are excluded."""
    rng = random.Random(f"{seed}/{n}/{symmetry}")
    cells = list(itertools.product(range(n), repeat=2))
    edges = set()
    crossing = {}
    for x, y in cells:
        if x:
            edges.add(((x, y), (x, y+1)))
        if y:
            edges.add(((x, y), (x+1, y)))
        d, e = ((x, y), (x+1, y+1)), ((x, y+1), (x+1, y))
        crossing[d], crossing[e] = e, d
        edges.update((d, e))
    def mirror(x, y):
        if symmetry == "diag":
            return y, x
        if symmetry == "book":
            return n - x, y
        return x, y
    orbits = set()
    for edge in edges:
        other = tuple(sorted(mirror(*u) for u in edge))
        if crossing.get(edge) != other:
            orbits.add(tuple(sorted({edge, other})))
    orbits = sorted(orbits)
    seen = set()
    def masks():
        if n == 2 or exhaustive:
            for k in range(1, len(orbits)+1):
                yield from itertools.combinations(orbits, k)
        else:
            for _ in range(300000):
                yield rng.sample(orbits, rng.randint(2, len(orbits) * 2 // 3))
    for groups in masks():
        if exhaustive:
            sample = tuple(sorted(itertools.chain.from_iterable(groups)))
            if any(crossing.get(e) in sample for e in sample):
                continue
            degree = collections.Counter(u for edge in sample for u in edge)
            if any(d == 1 and 0 not in u and n not in u for u, d in degree.items()):
                continue
            yield dict(n=n, symmetry=symmetry, edges=sample, seed=rng.getrandbits(32))
            continue
        active = set()
        for group in groups:
            if not any(crossing.get(e) in active for e in group):
                active.update(group)
        while active:
            degree = collections.Counter(u for edge in active for u in edge)
            dangling = {u for u, d in degree.items() if d == 1 and 0 not in u and n not in u}
            if not dangling:
                break
            active = {e for e in active if dangling.isdisjoint(e)}
        if not active:
            continue
        sample = tuple(sorted(active))
        if sample in seen:
            continue
        seen.add(sample)
        yield dict(n=n, symmetry=symmetry, edges=sample, seed=rng.getrandbits(32))


def make_jobs(args):
    if args.replay:
        opener = gzip.open if args.replay.suffix == ".gz" else open
        with opener(args.replay, "rt", encoding="utf-8") as file:
            for line in file:
                yield json.loads(line)
        return
    groups = [topology_samples(n, sym, args.seed, args.complete_small)
              for n in args.grids for sym in args.symmetries
              if not args.complete_small or n == 2 or (n == 3 and sym != "none")]
    for batch in itertools.zip_longest(*groups):
        for job in batch:
            if job and (not args.max_edges or len(job["edges"]) <= args.max_edges):
                yield job


def existing(path):
    if path.exists():
        with path.open("rb+") as stream:
            while line := stream.readline():
                if not line.endswith(b"\n"):
                    stream.truncate(stream.tell() - len(line))
                    break
                yield json.loads(line)


def merge(out, paths, seen, shapes, groups):
    """Append completed, trusted local runs. Keep a separate build manifest."""
    manifest = out / "merged.json"
    builds = json.loads(manifest.read_text()) if manifest.exists() else {}
    for folder in groups:
        if folder.resolve() == out:
            raise ValueError("merge source is also output")
        settings = json.loads((folder / "build.json").read_text())
        if settings["revision"] != REVISION:
            raise ValueError("cannot mix kernel revisions")
        source_ids = set()
        selected = set()
        with (folder / paths[0].name).open("rb") as f:
            for line in f:
                record = json.loads(line)
                key = shape_key(record)
                if key not in shapes:
                    selected.add(record["id"])
                    shapes[key] = record["id"]
        for i in (2, 1, 0):
            ids = set()
            src = folder / paths[i].name
            with src.open("rb") as f, paths[i].open("ab") as dest:
                for line in f:
                    key = json.loads(line)["id"]
                    if key in ids or not line.endswith(b"\n"):
                        raise ValueError(f"incomplete or duplicate record in {src}")
                    ids.add(key)
                    if key in selected and key not in seen[i]:
                        dest.write(line)
                        seen[i].add(key)
            if i == 2:
                source_ids = ids
            elif ids != source_ids:
                raise ValueError(f"catalogue ID mismatch in {src}")
        builds[folder.name] = dict(options=settings, count=len(source_ids))
        manifest.write_text(encode(builds))
    if seen[0] != seen[1] or seen[1] != seen[2]:
        raise ValueError("merged catalogue is incomplete")
    if not (out / "build.json").exists():
        (out / "build.json").write_text(encode(dict(revision=REVISION, merged=True)))
    print("merged candidates", len(seen[0]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--replay", type=Path)
    mode.add_argument("--merge", type=Path, nargs="+")
    parser.add_argument("--complete-small", action="store_true",
                        help="enumerate N=2 and symmetric N=3 topology masks without sampling")
    parser.add_argument("--symmetries", nargs="+", choices=SYMMETRIES, default=list(SYMMETRIES))
    parser.add_argument("--max-edges", type=int, help="sample only grids with at most this many internal edges")
    parser.add_argument("--grids", type=int, choices=(2, 3, 4, 5), nargs="+", default=[2, 3, 4, 5])
    parser.add_argument("--count", type=int, default=500)
    parser.add_argument("--max-jobs", type=int, help="stop after this many topology proposals")
    parser.add_argument("--seed", type=int, default=2250101)
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) // 2))
    args = parser.parse_args()
    verify_source(VENDOR)
    if any(value is not None and value < 1
           for value in (args.workers, args.count, args.max_edges, args.max_jobs)):
        parser.error("counts must be positive")
    if (args.replay or args.merge) and args.max_jobs:
        parser.error("--max-jobs applies only to topology generation")
    if args.complete_small and (4 in args.grids or 5 in args.grids or args.max_edges):
        parser.error("use --complete-small only with --grids 2 and/or 3 and no edge limit")
    out = args.out.resolve()
    out.mkdir(exist_ok=True, parents=True)
    for key in ("OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "OMP_NUM_THREADS"):
        os.environ[key] = "1"
    os.environ["MPLBACKEND"] = "Agg"
    for key in ("TEMP", "TMP", "MPLCONFIGDIR"):
        os.environ[key] = str(out)
    start = time.monotonic()
    paths = [out / (name + ".jsonl") for name in ("candidates", "tiles", "sources", "jobs")]
    shapes = {shape_key(row): row["id"] for row in existing(paths[0])}
    seen = [set(shapes.values()), *({row["id"] for row in existing(path)} for path in paths[1:])]
    if args.merge:
        return merge(out, paths, seen, shapes, args.merge)
    if (out / "merged.json").exists():
        parser.error("use a new --out for generation after merging")
    config = dict(revision=REVISION, seed=args.seed, grids=args.grids,
                  replay=str(args.replay) if args.replay else None)
    if args.complete_small:
        config["completeSmall"] = True
    if args.symmetries != list(SYMMETRIES):
        config["symmetries"] = args.symmetries
    if args.max_edges:
        config["maxEdges"] = args.max_edges
    manifest = out / "build.json"
    if manifest.exists() and json.loads(manifest.read_text()) != config:
        parser.error("use a separate --out for new build options")
    manifest.write_text(encode(config))
    if not args.replay and len(seen[0]) >= args.count:
        return
    # Raise import errors here instead of repeatedly respawning failed workers.
    load_kernel()
    jobs = (j for j in itertools.islice(make_jobs(args), args.max_jobs) if digest(j) not in seen[-1])
    files = [path.open("a", encoding="utf-8", buffering=1) for path in paths]
    errors = collections.Counter()
    try:
        with multiprocessing.Pool(args.workers, initializer=load_kernel) as pool:
            for batch in iter(lambda: list(itertools.islice(jobs, 80 * args.workers)), []):
                for job, (rows, issues) in zip(batch, pool.imap(solve, batch)):
                    errors.update(issues)
                    for group in rows:
                        first = shapes.setdefault(shape_key(group[0]), group[0]["id"])
                        if first != group[0]["id"]:
                            continue
                        for i in (2, 1, 0):
                            key = group[i]["id"]
                            if key not in seen[i]:
                                files[i].write(encode(group[i]) + "\n")
                                seen[i].add(key)
                    job_id = digest(job)
                    files[-1].write(encode(dict(id=job_id, issues=issues,
                                                 results=[g[0]["id"] for g in rows])) + "\n")
                    seen[-1].add(job_id)
                    if len(seen[-1]) % 100 == 0 or len(seen[-1]) == 1:
                        print(len(seen[-1]), len(seen[0]), round(time.monotonic()-start, 2),
                              errors.most_common(4), flush=True)
                    if not args.replay and len(seen[0]) >= args.count:
                        return
    finally:
        for f in files:
            f.close()
        print("jobs", len(seen[-1]), "candidates", len(seen[0]), "seconds", round(time.monotonic()-start, 2))


if __name__ == "__main__":
    main()
