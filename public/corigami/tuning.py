"""Validated JSON overrides for the offline COrigami constructors."""

import itertools
import math
import re
import sys
from collections import Counter
from contextlib import contextmanager

import bp_pipeline as bp
from bp_pipeline import pipeline, timeout
from bp_pipeline.packing import types as packing_types
from bp_pipeline.packing import utils_packing_flaps
from bp_pipeline.solving import solvability


# Keep this list explicit. Upstream dataclasses also accept callbacks, opaque
# plugin options, instance state and arbitrary sweep dictionaries.
_FLAGS = {
    "task.allow_paired_axis_placement",
    "task.use_sweep",
    "packing.enforce_proximity_constraints",
    "packing.local_tiling_config.disable_wide_central_flaps",
    "packing.local_tiling_config.use_river_tiling",
    "packing.start_with_hugging_river",
    "packing.use_level_shifter",
    "packing.use_l_shaped_level_shifter",
    "packing.exhaust_solutions",
    "packing.easy_mode",
    "packing.remove_central_crease",
    "packing.include_straight_rivers",
    "packing.include_lshape_rivers",
    "packing.y_ridge_at_border",
    "packing.river_backtracking",
    "packing.legacy_iteration_order",
    "packing.reject_degenerate_hugging_rivers",
    "packing.star_hub_rivers",
    "packing.symmetry_line_obstacles",
    "packing.prune_partial_border_overhang",
    "packing.stretch_intermediate_pocket_flaps",
    "packing.memoize_pocket_tiling",
    "packing.reject_provably_unsolvable_packings",
    "packing.recovery",
    "solver.check_local_flat_foldability",
    "solver.check_global_flat_foldability",
    "solver.use_python_flat_folder",
    "solver.tie_break_by_hinge_symmetry",
    "solver.remove_central_crease",
    "solver.use_partition_order",
    "solver.disallow_trapping_edge_flaps",
    "solver.hinges_from_stick_figure",
    "solver.sort_solutions",
    "solver.allow_misaligned_symmetric_hinges",
    "solver.allow_constraint_relaxation",
    "solver.recovery",
    "solver.log_progress",
    "shaping.apply_simple_fold_shaping",
    "shaping.shape_with_unmerged_tree",
    "shaping.filter_by_local_flat_foldability",
    "shaping.enable_strategy_fallback",
}
_INTEGERS = {
    "task.extra_grid_size",
    "packing.max_delta_combinations",
    "solver.max_steps",
    "solver.max_number_of_cps",
    "solver.max_attempts_per_cp",
    "solver.max_branching_factor",
    "solver.num_workers",
    "shaping.max_number_of_cps",
}
_POSITIVE = {
    "task.timeout_seconds",
    "solver.max_time_limit",
    "shaping.timeout_seconds",
    "shaping.clip_slope_thresh",
    "shaping.max_slope_thresh",
    "shaping.cp_tolerance",
}
_CHOICES = {
    "task.grid_mode": ("v1", "v0_include_width", "v2", "v4"),
    "task.packer": ("default", "builtin"),
    "packing.traversal_mode": ("proximity", "river_priority", "size"),
    "packing.local_tiling_config.search_type": ("skip", "brute_force", "backtrack"),
    "solver.solver": ("default", "builtin"),
    "solver.up_down_method": ("azimuth", "flaps_down"),
    "shaping.fold_strategy_3d": ("DEFAULT", "ROTATE_BEND", "SHALLOW_FOLDS"),
}
_MAX_ID = 2**53 - 1
_STICK = re.compile(r"s(0|[1-9][0-9]{0,15})_(0|[1-9][0-9]{0,15})")


def parse_options(raw):
    """Return a flat copy for cache keys. Only supplied values override defaults."""
    if type(raw) is not dict:
        raise ValueError("高级参数须为扁平的键值对象。")
    for key, value in raw.items():
        if key in _FLAGS:
            if type(value) is not bool:
                raise ValueError(f"高级参数 {key} 须为布尔值。")
        elif key in _INTEGERS:
            minimum = 0 if key == "task.extra_grid_size" else 1
            if type(value) is not int or not minimum <= value <= _MAX_ID:
                raise ValueError(f"高级参数 {key} 须为不小于 {minimum} 的安全整数。")
        elif key in _POSITIVE:
            if type(value) not in (int, float) or not 0 < value <= sys.float_info.max:
                raise ValueError(f"高级参数 {key} 须为有限正数。")
        elif key in _CHOICES:
            if type(value) is not str or value not in _CHOICES[key]:
                raise ValueError(f"高级参数 {key} 仅支持 " + "、".join(_CHOICES[key]) + "。")
        elif key == "packing.start_stick_name":
            match = _STICK.fullmatch(value) if type(value) is str else None
            if not match or not int(match[1]) < int(match[2]) <= _MAX_ID:
                raise ValueError("packing.start_stick_name 须为有效的骨枝编号，如 s1_2。")
        else:
            raise ValueError(f"未知的高级参数 {key}。")

    # The pinned local tiler raises NotImplementedError. The builtin solver
    # discards the Python-backend flag and only plugins consume num_workers.
    if raw.get("packing.local_tiling_config.use_river_tiling"):
        raise ValueError("上游尚未实现河道铺排，无法启用 use_river_tiling。")
    if raw.get("solver.use_python_flat_folder") is False:
        raise ValueError("离线引擎仅提供 Python 平折检查，无法关闭 use_python_flat_folder。")
    if raw.get("solver.num_workers", 1) != 1:
        raise ValueError("内置求解器仅支持 num_workers 为 1，当前未安装并行求解插件。")
    if raw.get("packing.max_delta_combinations", 1) > 1_000_000:
        raise ValueError("上游要求 packing.max_delta_combinations 不能超过 1000000。")
    hugging = raw.get("packing.start_with_hugging_river", False)
    if raw.get("packing.easy_mode") and (not hugging or raw.get("packing.traversal_mode") != "proximity"):
        raise ValueError("简易布局需要启用贴合河道起步并选择邻近遍历（proximity）。")
    if not (hugging or raw.get("packing.include_straight_rivers", True)
            or raw.get("packing.include_lshape_rivers", True)):
        raise ValueError("关闭直线与 L 形河道后，必须启用贴合河道起步。")
    return raw.copy()


def _group(options, prefix):
    return {key[len(prefix):]: value for key, value in options.items()
            if key.startswith(prefix) and "." not in key[len(prefix):]}


def packing_config(options, start, asymmetric, extra):
    """Apply validated overrides after the current plan's traversal defaults."""
    packing = dict(
        use_level_shifter=False, enforce_proximity_constraints=False,
        start_stick_name=start, legacy_iteration_order=not asymmetric,
    )
    packing.update(_group(options, "packing."))
    local = _group(options, "packing.local_tiling_config.")
    if local:
        packing["local_tiling_config"] = local
    elif "max_delta_combinations" in packing and not packing.get("easy_mode"):
        # The upstream delta search is reached only in non-local tiling.
        packing["local_tiling_config"] = None
    task = dict(
        extra_grid_size=extra, allow_paired_axis_placement=False,
        timeout_seconds=None, sweep_timeout_seconds=None,
        max_number_of_cps=1, max_cps_per_grid_size=1,
    )
    task.update(_group(options, "task."))
    # from_dict constructs both TraversalMode and LocalTilingSearchType.
    return bp.PackingTaskConfig(packing_config=bp.PackingConfig.from_dict(packing), **task)


def _partial_overhang(output):
    # Use the original placements. The public packed record clips rectangles
    # and Y-ridges may already have extended a flap touching a paper edge.
    tracker = output.tracker
    reserved = {flap.polygon_name for flap in output.sacrificial_flaps or ()}
    for name, placement in tracker.packed_polygons.items():
        if name.startswith(packing_types.AXIS_FILLER_PREFIX) or name in reserved:
            continue
        center = placement.center
        if center.is_border or not (0 < center.x < 1 and 0 < center.y < 1):
            continue
        if any(x < 0 or x + size > tracker.grid_size
               for x, size in zip(placement.offset, placement.size, strict=True)):
            return True
    return False


def _deltas(area, sides, count, limit, seen, *, max_combinations):
    """Suggest even extensions of exactly count squares for the upstream tiler.

    A strip can contribute its full, half or quarter area at interior, edge
    and corner placements. Work in quarter cells. Only the upstream occupancy
    and placement solver can accept an actual tiling.
    """
    if len(seen) >= max_combinations or count > area:
        return
    # generate_delta_combinations sorts sides largest first. Every selected
    # square must grow by at least two cells and contributes a multiple of
    # twice the common side divisor to the quarter-cell total.
    if 4 * area < 2 * sum(sides[-count:]) or (4 * area) % (2 * math.gcd(*sides)):
        return
    values = [0] * len(sides)

    def search(start, remaining, areas):
        timeout.maybe_timeout_cooperatively()
        minimum = 2 * sum(sides[-(remaining - 1):]) if remaining > 1 else 0
        available = max(areas) - minimum
        for index in range(start, len(sides) - remaining + 1):
            side = sides[index]
            for delta in range(2, min(limit, available // side) + 1, 2):
                values[index] = delta
                # Group equivalent placements so a vector is visited once
                # even when many different border choices cover the same area.
                left = {cells - side * delta * scale
                        for cells in areas for scale in (1, 2, 4)
                        if cells - side * delta * scale >= minimum}
                if remaining == 1 and 0 in left:
                    vector = tuple(values)
                    if vector not in seen:
                        seen.add(vector)
                        yield vector
                elif remaining > 1 and left:
                    yield from search(index + 1, remaining - 1, left)
                if len(seen) >= max_combinations:
                    return
            values[index] = 0

    yield from search(0, count, {4 * area})


def _single_deltas(area, sides, limit, seen, *, max_combinations):
    return _deltas(area, sides, 1, limit, seen, max_combinations=max_combinations)


def _rectangles(sides, deltas, *, max_combinations):
    choices = [((s + d, s), (s, s + d)) if d else ((s, s),)
               for s, d in zip(sides, deltas, strict=True)]
    return itertools.islice(itertools.product(*choices), max_combinations)


@contextmanager
def _delta_helpers():
    # The pinned non-local tiler calls these three missing utility functions.
    # Only this single-job worker uses the module. Restore it even on timeout.
    missing = {name: function for name, function in (
        ("find_single_delta_combinations", _single_deltas),
        ("find_delta_combinations", _deltas),
        ("generate_rectangle_configurations", _rectangles),
    ) if not hasattr(utils_packing_flaps, name)}
    try:
        for name, function in missing.items():
            setattr(utils_packing_flaps, name, function)
        yield
    finally:
        for name in missing:
            delattr(utils_packing_flaps, name)


def pack(design, config, options, warnings):
    """Run the requested tiling mode without altering the default packer."""
    packing = config.packing_config
    if "packing.max_delta_combinations" in options:
        if packing.easy_mode or packing.local_tiling_config is not None:
            warnings.append("简易布局或显式局部铺排优先，本次不使用非局部铺排组合上限。")
        else:
            warnings.append("非局部铺排使用工坊枚举尺寸增量，由上游引擎检查实际覆盖和约束。")
            with _delta_helpers():
                return _pack_candidates(design, config, warnings)
    return _pack_candidates(design, config, warnings)


def _pack_candidates(design, config, warnings):
    """Use the builtin packer's pre-clipping callback for optional filters."""
    packing = config.packing_config
    if not (packing.prune_partial_border_overhang or packing.reject_provably_unsolvable_packings):
        return bp.pack(design, config=config)

    rejected = Counter()

    def accept(output):
        if packing.prune_partial_border_overhang and _partial_overhang(output):
            rejected["纸瓣中心在纸内且部分越界"] += 1
            return None
        if (packing.reject_provably_unsolvable_packings
                and solvability.is_provably_unsolvable(output.packing_cp)):
            rejected["上游判定布局无解"] += 1
            return None
        return output

    try:
        result = pipeline.pack_crease_pattern(design, config=config, solution_callback=accept)
    except ValueError as exc:
        raise bp.PackingFailedError(str(exc), errors=(str(exc),)) from exc
    finally:
        for reason, count in rejected.items():
            warnings.append(f"紧凑布局排除 {count} 个候选（{reason}）。")
    return bp.PackedCreasePattern.from_packing_output(result.packing_outputs[0], design=design)


def solver_config(options, guided):
    config = dict(
        max_steps=None, max_time_limit=math.inf, max_number_of_cps=1,
        check_local_flat_foldability=True, check_global_flat_foldability=True,
        hinges_from_stick_figure=guided, disallow_trapping_edge_flaps=guided,
    )
    config.update(_group(options, "solver."))
    return bp.SolverConfig(**config)


def shaping_config(options):
    config = dict(timeout_seconds=None, max_number_of_cps=1)
    config.update(_group(options, "shaping."))
    if "fold_strategy_3d" in config:
        config["fold_strategy_3d"] = bp.FoldStrategy3D[config["fold_strategy_3d"]]
    return bp.ShapingTaskConfig(**config)
