"""Offline COrigami worker entry point. Only JSON values cross this boundary."""

from __future__ import annotations

import json
import logging
import math
import time
from collections import Counter, deque
from copy import deepcopy
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta, timezone

import bp_pipeline as bp
from bp_pipeline import timeout
from bp_pipeline.packing import stacking
from bp_pipeline.solving import hinges

import layout
import tuning


@dataclass(frozen=True)
class _SessionBase:
    """Owned by this worker only. No user file can supply the solved object."""

    key: str
    design: bp.DesignTree
    solved: bp.SolvedCreasePattern
    snapshot: str
    token: object = field(default_factory=object)


_last_base: _SessionBase | None = None


def _cache_key(tree, strategy, recipe, moves, options):
    # Preserve list order and numeric types (e.g. a boolean isn't an ID).
    # Shaping never changes the solved base and is replayed on each request.
    base_options = {k: v for k, v in options.items() if not k.startswith("shaping.")}
    return json.dumps((tree, strategy, recipe, moves, base_options), sort_keys=True,
                      separators=(",", ":"), allow_nan=False)


def _finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def _id(value):
    return type(value) is int and 0 <= value <= 2**53 - 1


def _figure(tree):
    """Orient an undirected tree away from its root, keeping material IDs stable."""
    if not isinstance(tree, dict) or not isinstance(tree.get("nodes"), list) or not isinstance(tree.get("edges"), list):
        raise ValueError("骨架须包含节点和骨枝列表。")
    points = {}
    for node in tree["nodes"]:
        if not isinstance(node, dict) or not _id(node.get("id")):
            raise ValueError("节点编号无效。")
        key = node["id"]
        if key in points:
            raise ValueError(f"节点 {key} 编号重复。")
        xyz = tuple(node.get(axis) for axis in "xyz")
        if not all(map(_finite, xyz)):
            raise ValueError(f"节点 {key} 的坐标无效。")
        points[key] = xyz
    if not points:
        raise ValueError("请先绘制至少有三个末端的骨架。")
    root = tree.get("root")
    if not _id(root) or root not in points:
        raise ValueError("根节点不存在。")
    if not _id(tree.get("nextId")) or tree["nextId"] <= max(points):
        raise ValueError("新节点编号不能与已有编号冲突。")
    links = {i: {} for i in points}
    for edge in tree["edges"]:
        if not isinstance(edge, dict):
            raise ValueError("骨枝格式无效。")
        a, b = edge.get("n1"), edge.get("n2")
        if not all(_id(i) and i in points for i in (a, b)):
            raise ValueError(f"骨枝 {a}–{b} 的端点不存在。")
        if a == b or b in links[a]:
            raise ValueError(f"骨枝 {a}–{b} 自连或重复。")
        length, width = edge.get("length"), edge.get("width")
        if not _finite(length) or not 0 < length <= 2**53 - 1 or length != int(length):
            raise ValueError(f"骨枝 {a}–{b} 的长度须为正整数。")
        if not _finite(width) or not 0 < width <= 2**53 - 1 or (width > 1 and width != int(width)):
            raise ValueError(f"骨枝 {a}–{b} 的宽度须为正数，大于 1 时须为整数。")
        links[a][b] = links[b][a] = int(length), width

    queue = deque([root])
    parent = {root: None}
    children = []
    while queue:
        a = queue.popleft()
        for b, (length, width) in links[a].items():
            if b == parent[a]:
                continue
            if b in parent:
                raise ValueError(f"骨枝 {a}–{b} 形成回路。")
            parent[b] = a
            queue.append(b)
            dx, dy, dz = (v - u for u, v in zip(points[a], points[b]))
            if not any((dx, dy, dz)) or not all(map(math.isfinite, (dx, dy, dz))):
                raise ValueError(f"骨枝 {a}–{b} 两端重合或方向无效。")
            # render_3d maps figure axes to camera coordinates (-x, z, y).
            elevation = math.degrees(math.atan2(-dy, math.hypot(dx, dz)))
            # At a vertical pole azimuth is undefined. Trigonometric imports
            # can leave sub-ULP horizontal offsets whose signs flip symmetry.
            azimuth = 0.0 if abs(elevation) == 90 else math.degrees(math.atan2(dx, dz))
            children.append({
                "name": f"s{min(a, b)}_{max(a, b)}",
                "start": f"n{a}", "end": f"n{b}",
                "length": length, "width": width,
                "azimuth_angle": azimuth, "elevation_angle": elevation,
            })
    if len(parent) != len(points):
        raise ValueError(f"节点 {min(points.keys() - parent.keys())} 未连接根节点。")
    if sum(len(neighbors) == 1 for neighbors in links.values()) < 3:
        raise ValueError("请至少绘制三个末端，形成分叉后再生成基形。")
    return {"name": "COrigami", "category": "custom", "complexity": 1,
            "root": children[0]["name"], "children": children}


def _recipe(strategy, resume):
    if strategy not in ("auto", "stack", "pack"):
        raise ValueError("未知的布局策略。")
    if resume is None:
        return None
    # Never deserialize a user-supplied Python object, cached crease pattern
    # or flat-foldability verdict.
    try:
        state = json.loads(resume) if isinstance(resume, str) else None
    except ValueError:
        state = None
    if (not isinstance(state, dict)
            or set(state) - {"asymmetric"} != {"version", "request", "strategy", "guided"}
            or ("asymmetric" in state and (state["asymmetric"] is not True or state["strategy"] != "pack"))
            or type(state["version"]) is not int or state["version"] != 1
            or state["request"] != strategy or state["strategy"] not in ("pack", "stack")
            or strategy not in ("auto", state["strategy"]) or type(state["guided"]) is not bool):
        raise ValueError("布局恢复参数无效或已过期，请重新生成基形。")
    return state


def _pack(design, strategy, warnings, *, asymmetric=False, start=None, extra=0, options=None):
    options = options or {}
    if strategy == "stack":
        if _packing_options(options):
            warnings.append("当前选择条带堆叠，已保留但未使用紧凑布局的任务与铺排参数。")
        try:
            return bp.stack(design)
        except bp.PackingFailedError as exc:
            if not design.source.is_symmetric_tree:
                raise
            warnings.append(f"对称堆叠未得到布局，已重试非对称堆叠（{exc}）。")
            return bp.stack(design, force_asymmetric=True)
    if asymmetric:
        # Disable symmetry only for the placement search. Keep both stick
        # figures, their lengths, original poses and chain mappings untouched.
        design = replace(design, is_symmetric=False)
    if options.get("packing.use_level_shifter"):
        for stick in design.merged.children:
            if stick.requires_level_shifter and stick.width != 2:
                raise ValueError(f"层移结构仅支持宽度为 2 的宽枝，请检查 {stick.name}。")
    requested = options.get("packing.start_stick_name")
    if requested:
        if requested != start:
            warnings.append(f"起始骨枝 {requested} 所在的连续枝已合并，实际起点为 {start}。")
            options = {**options, "packing.start_stick_name": start}
        if asymmetric:
            warnings.append("已指定起始骨枝，使用完整骨架铺排，避免对称半图重选起点。")
    config = tuning.packing_config(options, start, asymmetric, extra)
    # The packer logs rejected grid sizes at ERROR before continuing its
    # search. Report these trials separately from a failure of the whole run.
    rejected = Counter()

    def capture(record):
        if record.levelno == logging.ERROR and record.module in ("tiling_solver", "utils_solver"):
            rejected[record.getMessage()] += 1
            return False
        return True

    logger = logging.getLogger()
    logger.addFilter(capture)
    try:
        return tuning.pack(design, config, options, warnings)
    finally:
        logger.removeFilter(capture)
        for message, count in rejected.items():
            reason = message
            if message.startswith(("Initial packing of squares FAILED", "Initial packing failed")):
                reason = "初始方块未能排入"
            elif message.startswith("Tiling solver failed to find a perfect tiling"):
                reason = "未找到完整铺排"
            warnings.append(f"紧凑布局搜索中有 {count} 次候选未采用（{reason}）。")


def _deadline(seconds):
    if seconds is None:
        return timeout.cooperative_timeout(None)
    try:
        duration = timedelta(seconds=seconds)
        if duration <= timedelta(0):
            raise ValueError("设定的时间上限小于离线引擎的计时精度。")
        datetime.now(timezone.utc) + duration
    except OverflowError as exc:
        raise ValueError("设定的时间上限超出离线引擎的计时范围，可清空该参数以不限时。") from exc
    return timeout.cooperative_timeout(duration)


def _search(packed, config, progress, *, scale=1):
    # The upstream metric callback reports the actual expanded step. Its
    # default logger alone cannot provide worker progress notifications.
    steps = 0
    last_report = None

    def report(metrics):
        nonlocal steps, last_report
        steps = metrics.step + 1
        if config.log_progress:
            now = time.perf_counter()
            if last_report is None or now - last_report >= 0.15:
                progress("solve", f"第 {steps} 步 · 待解顶点 {metrics.unsolved_vertices} · "
                         f"搜索状态 {metrics.states} · 已找到 {metrics.solutions} 个候选")
                last_report = now

    if config.log_progress or config.max_steps is not None:
        config = replace(config, custom_metric_callback=report)
    limit = config.max_time_limit if math.isfinite(config.max_time_limit) else None
    try:
        with _deadline(limit) as timer:
            try:
                solved = bp.solve_best(packed, config=config, scale_factor=scale)
            except bp.SolvingFailedError as exc:
                if limit is not None and timer.expired:
                    raise ValueError(f"本次山谷搜索达到设定的 {limit:g} 秒时限。") from exc
                if config.max_steps is not None and steps >= config.max_steps:
                    raise bp.SolvingFailedError(f"本轮已搜索 {steps} 步，达到设定的步数上限") from exc
                raise
    except timeout.CooperativeTimeoutError as exc:
        if limit is None:
            raise
        raise ValueError(f"本次山谷搜索达到设定的 {limit:g} 秒时限。") from exc
    if config.log_progress and steps:
        progress("solve", f"已搜索 {steps} 步，正在复核候选")
    return solved


def _candidate(packed, config, progress, warnings):
    solved = _search(packed, config, progress)
    # A plain square passes flat-foldability tests. It is not a base for a
    # branched figure. Keep the same layout and ask the solver for half units.
    if not any(c.mountain_or_valley() for c in solved.creases.creases):
        progress("solve", "当前候选没有山谷折线，按半格重新求解")
        warnings.append("原格候选没有山谷折线，已尝试半格细分求解。")
        solved = _search(packed, config, progress, scale=2)
        if not any(c.mountain_or_valley() for c in solved.creases.creases):
            raise bp.SolvingFailedError("细分后的候选仍没有山谷折线")
    # SolverResult defaults its flag to True even when a search filter was
    # disabled. Check every skipped condition before advertising a solution.
    local = not config.check_local_flat_foldability
    global_ = not config.check_global_flat_foldability
    if local or global_:
        label = "和".join(name for name, needed in (("局部", local), ("全局", global_)) if needed)
        progress("solve", f"补检候选的{label}平折条件")
        if not hinges.valid_crease_pattern(solved.creases, solved.grid_size, local, global_):
            raise bp.SolvingFailedError(f"候选未通过最终{label}平折检查")
        warnings.append(f"搜索阶段关闭了{label}平折筛选，最终候选已补检通过。")
    return solved


def _packing_options(options):
    return any(key.startswith(("task.", "packing.")) for key in options)


def _plans(design, strategy, recipe, options):
    start = options.get("packing.start_stick_name")
    if strategy != "stack" and start:
        matches = [key for key, members in design.merged_from.items() if start in members]
        if len(matches) != 1:
            raise ValueError(f"骨架中找不到唯一的起始骨枝 {start}，请重新选择。")
        start = matches[0]
    if recipe:
        order = [recipe["strategy"]]
    elif strategy == "auto" and _packing_options(options):
        # Do not silently bypass a requested packing constraint with stack.
        order = ["pack"]
    else:
        order = [strategy]
        if strategy == "auto":
            order = ["pack", "stack"] if len(design.source.children) <= 8 else ["stack", "pack"]
    for method in order:
        if method == "pack" and start:
            # utils_solver replaces the supplied start stick when packing a
            # symmetric half. Use the whole tree to preserve the chosen name.
            if recipe and recipe.get("asymmetric", False) != design.is_symmetric:
                raise ValueError("起始骨枝和恢复参数不匹配，请重新生成基形。")
            yield method, design.is_symmetric, start, 0
            continue
        # XY sketches can have all azimuths equal to ±90°. The detector
        # may then put an entire branched tree on one axis. Apply the same
        # axis-linearity criterion as the upstream stacking solver.
        branched = design.is_symmetric and not stacking._is_axis_linear(design.merged)
        if method == "pack" and (recipe.get("asymmetric", False) if recipe else branched):
            # Start with a non-root flap to leave the long strip for the
            # trunk. Retry other traversal origins for a small star only
            # when a prior solution lacks a material region.
            tree = design.merged
            leaves = [s.name for s in tree.children if s.is_flap and s.name != tree.root]
            yield method, True, leaves[0] if leaves else None, 0
            if len(tree.children) in (3, 4) and len(leaves) == len(tree.children) - 1:
                for start in leaves[1:] + [tree.root]:
                    yield method, True, start, 0
                if "task.extra_grid_size" not in options and options.get("task.use_sweep", True):
                    yield method, True, None, 1
        if not recipe or not recipe.get("asymmetric"):
            yield method, False, None, 0


def _config(guided, options=None):
    return tuning.solver_config(options or {}, guided)


def _level_shift_guides(options, recipe, warnings):
    # Pocket templates in the pinned solver require these constraints.
    # Expose the actual mode rather than claiming that it followed a guide.
    if options.get("solver.hinges_from_stick_figure") or (recipe and recipe["guided"]):
        raise ValueError("本次层移结构要求自由搜索铰链，请关闭骨架引导或关闭层移结构。")
    if options.get("solver.allow_misaligned_symmetric_hinges") is False:
        raise ValueError("本次层移结构要求允许对称铰链错位，请调整设置。")
    if options.get("solver.remove_central_crease"):
        raise ValueError("层移结构需要保留中心折痕，请关闭移除中心折痕。")
    warnings.append("层移结构使用自由铰链搜索，并允许对称铰链错位。")
    return [False]


def _solve(design, strategy, recipe, options, progress):
    methods = list(_plans(design, strategy, recipe, options))
    guides = [recipe["guided"]] if recipe else [True, False]
    if "solver.hinges_from_stick_figure" in options:
        guides = [options["solver.hinges_from_stick_figure"]]
    remaining = options.get("task.timeout_seconds") if strategy != "stack" else None
    # A cold replay checks just the accepted layout/guide combination.
    # Diagnostics of discarded alternatives belong to the initial run only.
    history = []

    def chosen(solved, state, base, notices):
        warnings = [message for _, _, _, group in history for message in group]
        replay_warnings = [
            message for mode, asym, guided, group in history
            if mode == state["strategy"] and asym == state.get("asymmetric", False)
            and guided in (None, state["guided"])
            for message in group
        ]
        return solved, state, base, warnings + notices, replay_warnings + notices

    partial = None
    for method, asymmetric, start, extra in methods:
        title = "条带堆叠" if method == "stack" else ("非对称紧凑布局" if asymmetric else "紧凑布局")
        progress(method, title)
        warnings = []
        began = time.perf_counter()
        try:
            # Upstream checks timeout_seconds between grids. Its cooperative
            # context also covers the search within a single grid.
            with _deadline(remaining):
                packed = _pack(design, method, warnings, asymmetric=asymmetric,
                               start=start, extra=extra, options=options)
        except timeout.CooperativeTimeoutError as exc:
            raise ValueError("紧凑布局达到设定的时间上限。") from exc
        except bp.PackingFailedError as exc:
            warnings.append(f"{title}未得到布局（{exc}）")
            packed = None
        history.append((method, asymmetric, None, warnings))
        if remaining is not None:
            remaining -= time.perf_counter() - began
            if remaining <= 0:
                raise ValueError(f"紧凑布局达到设定的 {options['task.timeout_seconds']:g} 秒时限。")
        if packed is None:
            continue
        active_guides = guides
        if packed.level_shift_reservations:
            active_guides = _level_shift_guides(options, recipe, warnings)
        for guided in active_guides:
            warnings = []
            history.append((method, asymmetric, guided, warnings))
            progress("solve", f"{title} · {packed.grid_size} 格 · " + ("骨架引导" if guided else "重新搜索铰链"))
            try:
                config = _config(guided, options)
                if packed.level_shift_reservations:
                    config = replace(config, allow_misaligned_symmetric_hinges=True)
                solved = _candidate(packed, config, progress, warnings)
                if config.use_partition_order and not solved.config.use_partition_order:
                    if options.get("solver.use_partition_order"):
                        raise bp.SolvingFailedError("当前结果未按指定的分区顺序求解")
                    warnings.append("按分区顺序未找到候选，已改用不分区的搜索结果。")
            except bp.SolvingFailedError as exc:
                reason = str(exc)
                if reason.startswith("No flat-foldable crease pattern found"):
                    reason = "未找到通过上游平折检查的折痕图"
                warnings.append(f"{title}的{'骨架引导' if guided else '自由搜索'}候选未通过（{reason}）")
                continue
            state = {"version": 1, "request": strategy, "strategy": method, "guided": guided}
            if asymmetric:
                state["asymmetric"] = True
            progress("mesh", "构建立体基形和原纸对应关系")
            notices = []
            base = _fold(solved, packed, notices)
            if not notices:
                return chosen(solved, state, base, notices)
            # Layout regions are determined by the packing. Try the other
            # layout in auto mode before offering a partial material map.
            used = set(base["faces_bp:region"])
            coverage = sum(len(r["sticks"]) for i, r in enumerate(base["file_bp:regions"]) if i in used)
            if partial is None or coverage > partial[0]:
                partial = coverage, solved, state, base, notices
            if (method, asymmetric, start, extra) != methods[-1]:
                progress("mesh", f"{title}的面区对应不全，尝试另一种布局")
            # When replaying unguided results the same initial layouts
            # must be tried in the same order before the accepted one.
            if not asymmetric:
                break
    if partial is not None:
        return chosen(*partial[1:])
    errors = [message for _, _, _, group in history for message in group]
    raise ValueError("；".join(errors) + "。当前候选未找到基形，可换布局或调整骨枝后重试。")


def _paper_coordinates(mesh):
    xy = [[0.5 - float(x), 0.5 - float(y)] for x, y in mesh.vertices_2d]
    outside = {(i, axis) for i, p in enumerate(xy) for axis, v in enumerate(p) if not 0 <= v <= 1}
    if not outside:
        return xy
    # The upstream split/intersection arithmetic may put a vertex one ULP
    # beyond the unit square. Only an actual B segment with a matching
    # constant coordinate can establish which boundary the point belongs to.
    eps = 4 * math.ulp(1.0)
    for (a, b), kind in zip(mesh.edges, mesh.edges_assignment, strict=True):
        if kind != "B":
            continue
        for axis in (0, 1):
            if abs(xy[a][1 - axis] - xy[b][1 - axis]) <= eps:
                continue
            for side in (0.0, 1.0):
                if all(abs(xy[i][axis] - side) <= eps for i in (a, b)):
                    for i in (a, b):
                        if (i, axis) in outside:
                            xy[i][axis] = side
                            outside.remove((i, axis))
    if outside:
        raise ValueError(f"原纸顶点 {min(outside)[0]} 超出单位方纸，无法确认纸边。")
    if len(set(map(tuple, xy))) != len(xy):
        raise ValueError("确认纸边会合并原纸顶点，无法保留全部折线。")
    return xy


def _fold(target, packed, warnings, *, shaped=False):
    mesh = bp.build_folded_mesh_3d(target, packed=packed)
    if not mesh.faces or not mesh.edges or not mesh.regions or len(mesh.faces) != len(mesh.faces_region):
        raise ValueError("上游没有返回完整的基形网格和面区。")
    if not shaped and not any(mesh.edges_fold_angle):
        raise ValueError("上游网格没有有效的山谷折角，无法生成基形。")
    title = "整形" if shaped else "基形"
    fold = bp.mesh_to_fold_dict(mesh, title)
    # Keep the official frame orientation and the original doubles. The
    # showcase writer rounds coordinates to 6 decimals and angles to 4.
    fold["file_title"] = title
    fold["vertices_coords"] = [list(map(float, p)) for p in mesh.vertices_3d]
    fold["file_frames"][0]["vertices_coords"] = _paper_coordinates(mesh)
    fold["edges_foldAngle"] = list(map(float, mesh.edges_fold_angle))
    if shaped and (len(mesh.edges_base_fold_angle) != len(mesh.edges) or len(mesh.edges_shaping) != len(mesh.edges)):
        raise ValueError("整形网格缺失基形角或整形标记。")
    fold["edges_bp:baseFoldAngle"] = list(map(float, mesh.edges_base_fold_angle if shaped else mesh.edges_fold_angle))
    fold["edges_bp:shaping"] = list(mesh.edges_shaping) if shaped else [False] * len(mesh.edges)
    missing = sum(i is None for i in mesh.faces_region)
    if missing:
        warnings.append(f"{title}有 {missing} 个面没有对应的纸瓣或河道。")
    expected = {s.name for s in packed.design.source.children}
    regions = {stick for region in mesh.regions for stick in region.sticks}
    if not regions <= expected:
        raise ValueError(f"{title}引用了骨架中不存在的枝 " + "、".join(sorted(regions - expected)))
    used = set(mesh.faces_region)
    mapped = {stick for i, region in enumerate(mesh.regions) if i in used for stick in region.sticks}
    if expected - mapped:
        warnings.append(f"{title}缺少对应面区的骨枝 " + "、".join(sorted(expected - mapped)))
    return fold


def _contours(solved, base):
    """Map every marked axial crease to one real base edge, or publish none."""
    if solved.central_crease_removed or not _id(solved.scale_factor) or not solved.scale_factor:
        return None
    grid = base["file_bp:gridSize"]
    xy = base["file_frames"][0]["vertices_coords"]
    xyz = base["vertices_coords"]
    if (not _id(grid) or grid == 0 or len(xy) != len(xyz)
            or len(base["edges_vertices"]) != len(base["edges_assignment"])
            or any(len(p) != 3 or not all(map(math.isfinite, p)) for p in xyz)):
        return None
    # FOLD's flat frame is a half-turn from the solver's sheet. Allow only
    # arithmetic roundoff in this conversion. One vertex per bucket bounds
    # each lookup to nine candidates even on densely subdivided sheets.
    eps = 8 * math.ulp(1.0)
    bins = {}
    for i, (x, y) in enumerate(xy):
        if not (0 <= x <= 1 and 0 <= y <= 1):
            return None
        key = int(x / eps), int(y / eps)
        if key in bins:
            return None
        bins[key] = i

    def vertex(point):
        x, y = 1 - point.x, 1 - point.y
        if not (math.isfinite(x) and math.isfinite(y)):
            return None
        u, v = int(x / eps), int(y / eps)
        match = None
        for k in (u - 1, u, u + 1):
            for j in (v - 1, v, v + 1):
                i = bins.get((k, j))
                if i is not None and max(abs(xy[i][0] - x), abs(xy[i][1] - y)) <= eps:
                    if match is not None:
                        return None
                    match = i
        return match

    edges = {}
    for (a, b), kind in zip(base["edges_vertices"], base["edges_assignment"], strict=True):
        key = (a, b) if a < b else (b, a)
        if key in edges:
            return None
        edges[key] = kind
    lines = []
    axis = level = None
    longest = 0
    tol = 1e-8  # grid units, used only to validate this optional overlay
    for c in solved.creases.creases:
        if c.elevation is None:
            continue
        if not _finite(c.elevation) or not c.mountain_or_valley():
            return None
        h = c.elevation / solved.scale_factor
        a, b = vertex(c.p1), vertex(c.p2)
        if a is None or b is None or a == b:
            return None
        key = (a, b) if a < b else (b, a)
        if edges.pop(key, None) != c.fold.name[0]:
            return None
        length = math.dist(xyz[a], xyz[b]) * grid
        if length <= tol or not math.isclose(length, math.dist(xy[a], xy[b]) * grid,
                                              rel_tol=0, abs_tol=tol):
            return None
        lines.append([a, b, h])
        if h == 0 and length > longest:
            axis, longest = (a, b), length
        elif h != 0 and (level is None or abs(h) > abs(level[1])):
            level = a, h
    if axis is None or level is None:
        return None

    # In a flat uniaxial base all marked points, once stripped of their
    # longitudinal component, must land on the same signed transverse axis.
    origin = xyz[axis[0]]
    direction = [(q - p) * grid / longest for p, q in zip(origin, xyz[axis[1]])]

    def transverse(i):
        delta = [(q - p) * grid for p, q in zip(origin, xyz[i])]
        along = math.sumprod(delta, direction)
        return [v - along * d for v, d in zip(delta, direction)]

    ref = transverse(level[0])
    magnitude = math.hypot(*ref)
    if not math.isfinite(magnitude) or magnitude <= tol:
        return None
    normal = [x / math.copysign(magnitude, level[1]) for x in ref]
    for a, b, h in lines:
        expected = [h * n for n in normal]
        if not all(math.dist(transverse(i), expected) <= tol for i in (a, b)):
            return None
    return lines


def _compute_base(tree, figure, strategy, recipe, moves, options, progress):
    design = bp.prepare(figure)
    solved, state, base, warnings, replay_warnings = _solve(design, strategy, recipe, options, progress)
    if moves:
        # Replay the original search first so that a different traversal
        # cannot be substituted when the requested modification fails.
        progress("pack", "检查纸瓣接缝和河道")
        packed = layout.apply_moves(solved.packed, moves)
        progress("solve", "按调整后的布局重新求解")
        try:
            solved = _candidate(packed, _config(state["guided"], options), progress, warnings)
        except bp.SolvingFailedError as exc:
            raise ValueError(f"调整后的布局未求得通过平折检查的基形（{exc}）。") from exc
        progress("mesh", "重新检查调整后的面区")
        notices = []
        base = _fold(solved, packed, notices)
        if notices:
            raise ValueError("调整后纸面对应不完整。" + "；".join(notices))
        replay_warnings = warnings  # Moves already require a fixed recipe.
    # Add diagnostics only after choosing the final layout. A warning during
    # _fold would incorrectly trigger the incomplete-region retry path.
    if any(edge["width"] > 1 for edge in tree["edges"]) and not solved.applied_level_shifts:
        message = "骨架中有宽度大于 1 的骨枝，本次基形未产生层移。请核对折后实际宽度。"
        warnings = [*warnings, message]
        replay_warnings = [*replay_warnings, message]
    result = {
        "base": base,
        "seams": layout.seams(solved.packed),
        "global": bool(solved.is_globally_flat_foldable),
        "strategy": state["strategy"],
        "state": json.dumps(state, separators=(",", ":")),
        "warnings": replay_warnings,
    }
    contours = _contours(solved, base)
    if contours:
        result["contours"] = contours
    snapshot = json.dumps(result, allow_nan=False, separators=(",", ":"))
    entry = _SessionBase(_cache_key(tree, strategy, state, moves, options), design, solved, snapshot)
    result["warnings"] = warnings
    return entry, result


def run(payload: dict, progress) -> dict:
    global _last_base
    if not isinstance(payload, dict) or not isinstance(payload.get("operations"), list):
        raise ValueError("缺少有效的骨架或整形操作列表。")
    moves = payload.get("moves", [])
    if not isinstance(moves, list):
        raise ValueError("布局调整须为列表。")
    if moves and not payload.get("resume"):
        raise ValueError("调整接缝需要原始布局的恢复参数。")
    progress("prepare", "检查骨架并合并连续骨枝")
    tree, strategy = payload.get("tree"), payload.get("strategy")
    figure = _figure(tree)
    recipe = _recipe(strategy, payload.get("resume"))
    options = tuning.parse_options(payload.get("options", {}))
    if recipe:
        if (strategy == "auto" and recipe["strategy"] == "stack" and _packing_options(options)):
            raise ValueError("原布局为条带堆叠，请先按紧凑布局参数重新生成基形。")
        if options.get("solver.hinges_from_stick_figure", recipe["guided"]) != recipe["guided"]:
            raise ValueError("骨架引导设置与恢复参数不一致，请重新生成基形。")
    if (recipe and _last_base is not None
            and _cache_key(tree, strategy, recipe, moves, options) == _last_base.key):
        progress("reuse", "复用当前骨架已求得的基形")
        entry = _last_base
        result = json.loads(entry.snapshot)
    else:
        entry, result = _compute_base(tree, figure, strategy, recipe, moves, options, progress)
    if payload["operations"]:
        from shaping import replay_operations
        progress("shape", "按顺序回放整形操作")
        # Preserve internal shared references between the tree and the
        # solver while isolating all mutations (including failed edits).
        solved, design = deepcopy((entry.solved, entry.design))
        shaped, notices = replay_operations(
            solved, payload["operations"], design, options, base_key=entry.token,
        )
        result["warnings"].extend(notices)
        if shaped is not None:
            result["shaped"] = _fold(shaped, solved.packed, result["warnings"], shaped=True)
            if entry is not _last_base:
                json.dumps(result["shaped"], allow_nan=False)
    # Commit only after solving, mesh validation and every edit succeeded.
    _last_base = entry
    return result
