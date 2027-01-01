"""Replay workbench shaping steps against the immutable solved base."""

import copy
from dataclasses import dataclass, replace
import logging
import math
import re
import time

import numpy as np

import bp_pipeline as bp
from bp_pipeline import pipeline
from bp_pipeline.shaping import geometric_fold_3d_heuristics as geometric
from bp_pipeline.shaping import state as shaping_state
from bp_pipeline.shaping import toolbox

import tuning


_LABELS = {
    "pose": "自动姿态",
    "bend": "弯折",
    "narrow": "收窄",
    "crimp": "压褶",
    "reverse": "反折",
    "pleat": "内褶",
    "curve": "弧弯",
}


def _validate(op, targets):
    kind = op.get("kind")
    if not isinstance(kind, str) or kind not in _LABELS:
        raise ValueError("不支持的整形操作")
    if type(op.get("enabled")) is not bool:
        raise ValueError("启用状态无效")
    target, at, angle = op.get("target"), op.get("at"), op.get("angle")
    if not all(type(x) in (int, float) and math.isfinite(x) for x in (at, angle)):
        raise ValueError("位置和角度必须为有限数值")
    if not 0 <= at <= 1 or not -180 <= angle <= 180:
        raise ValueError("位置须在 0 到 1 之间，角度须在 −180° 到 180° 之间")
    if kind == "pose":
        if target != "":
            raise ValueError("自动姿态作用于整副骨架，不能指定单枝")
        return
    if not isinstance(target, str):
        raise ValueError("整形目标须为骨枝编号")
    # A disabled step can outlive a branch split. Keep its place in the
    # history, but never resolve its old target to a neighbouring stick.
    if not op["enabled"]:
        return
    if target not in targets:
        raise ValueError(f"骨架中不存在目标枝 {target}")
    if angle == 0:
        raise ValueError("请设置非零角度")
    if kind not in ("curve", "pleat"):
        if abs(angle) == 180:
            raise ValueError("折向角的绝对值须小于 180°")
        if at == 1 or (kind == "crimp" and at == 0):
            raise ValueError("该位置在折叠范围之外，请将折点移到枝内")


def _tool(state, op):
    kind, target = op["kind"], op["target"]
    at, angle = op["at"], op["angle"]
    # ShapingState resolves the original, unmerged sticks. A merged flap or
    # symmetry partner is not a substitute for a missing material region.
    if target not in state.element_names():
        raise ValueError(f"当前基形没有可独立定位的纸瓣或河道 {target}")
    args = dict(element_name=target, verify_fold=True)
    if kind == "pleat":
        elem = state.element(target)
        span = (int(elem.grid_unit_radius) if hasattr(elem, "grid_unit_radius")
                else round(elem.width))
        if span < 2:
            raise ValueError("内褶需要纸瓣半径或河道宽度至少为 2 格")
        depth = 1 + math.floor((span - 2) * at + 0.5)
        return "inscribed_flap", dict(
            args, depths=depth, fold_order="MV" if angle > 0 else "VM",
            fold_percent=abs(angle) / 180,
        )
    if kind == "curve":
        # The upstream tool distributes bends along the chain. Its control
        # is a count, encoded as the normalized 2..5 segment slider.
        return "curve_flap", dict(
            args, n_segments=2 + math.floor(3 * at + 0.5),
            direction="positive" if angle > 0 else "negative",
            total_bend_deg=abs(angle),
        )
    args.update(depth=at, angle=angle)
    if kind == "bend":
        # Same partial fold as the upstream editor. "angle" specifies the
        # zigzag turn, while fold_percent controls the out-of-plane opening.
        return "simple_fold", dict(args, fold_percent=0.75)
    if kind == "narrow":
        return "simple_fold", dict(args, narrow=True)
    return {"crimp": "crimp_fold", "reverse": "reverse_fold"}[kind], args


def _adjustment(tool, args, result):
    # In the pinned toolbox, the number of successful stations and the
    # selected mountain/valley order are only available in ToolResult.message.
    if tool == "curve_flap":
        progress = re.search(r"curved (\d+)/(\d+) station", result.message)
        if progress and progress[1] != progress[2]:
            return f"弧弯仅完成 {progress[1]}/{progress[2]} 个折点"
    elif tool == "inscribed_flap":
        order = re.search(r"order=(MV|VM)", result.message)
        if order and order[1] != args["fold_order"]:
            return f"内褶采用了可折的反向次序 {order[1]}"
    elif tool in ("crimp_fold", "reverse_fold"):
        cut = re.search(r"\(3d\) at ([\d.]+)/", result.message)
        if cut and not math.isclose(float(cut[1]), args["depth"]):
            return f"上游将折点调整到可行位置 {float(cut[1]):.1%}"
    elif tool == "simple_fold" and args.get("narrow"):
        if "clip_pattern_fold" in result.message:
            return "收窄使用上游折线模板，角度由模板确定"
        angle = re.search(r"narrowed simple_fold\(angle=(-?[\d.]+)", result.message)
        if angle and float(angle[1]) * args["angle"] < 0:
            return "收窄采用了可折的反方向"
    return None


def _unfiltered_pose(solved, source, config):
    # bp.shape hardcodes check_ff_violations=True before applying the final
    # filter. Use its pinned upstream primitive to defer per-branch filtering.
    # _choose_pose independently checks the whole result before acceptance.
    _, (instance,) = pipeline._prepare_shaping_instances(solved, stick_figure_input=source)
    solution = instance.solving
    base = copy.copy(solution.crease_pattern)
    base.tolerance = config.cp_tolerance
    pattern = geometric.shape_cp_with_3d_geometric_folding_heuristics_pipeline_wrapper(
        base_cp=base, stick_figure=instance.tree, packing_output=instance.packing,
        solving_output=solution, solving_grid_size=base.grid_size,
        central_crease_removed=solution.final_state.solver_config.remove_central_crease,
        shape_with_unmerged_tree=config.shape_with_unmerged_tree,
        hparams=geometric.GeometricFolding3DHParams(
            strategy=config.fold_strategy_3d, check_ff_violations=False,
            default_inscribe_hparams=geometric.InscribeHParams(
                avoid_hinges=True, clip_slope_thresh=config.clip_slope_thresh,
                max_slope_thresh=config.max_slope_thresh,
            ),
        ),
    )
    return bp.ShapedCreasePattern.from_crease_pattern(
        pattern, solved=solved, strategy=config.fold_strategy_3d.name.lower(),
    )


def _pose_candidate(solved, design, config):
    # bp.shape keeps the surviving CP but drops per-element skip reasons.
    # The pinned geometric shaper logs final rollbacks (including mirrored
    # partners) via the root logger. Scope collection to this one worker call.
    adjusted, omitted = {}, {}

    def capture(record):
        if (record.module != "geometric_fold_3d_heuristics"
                or record.levelno != logging.WARNING or not record.args):
            return True
        message = record.getMessage()
        name = record.args[0]
        if message.startswith("Flat foldability violation detected"):
            if "symmetric partner" in message:
                reason = f"因对称枝 {record.args[1]} 未通过检查，一并舍弃整形折痕"
            else:
                reason = "未通过局部平折检查，已舍弃整形折痕"
        elif message.endswith("Clipping."):
            adjusted[name] = f"折线斜率 {record.args[1]:.4g} 过大，已截断"
            return True
        elif "Skipping." in message:
            if message.startswith("Slope of"):
                reason = "折线斜率超限"
            elif message.startswith("Cut line"):
                reason = "折线两端过近"
            elif message.startswith("Rotation angle"):
                reason = "转角接近零"
            elif message.startswith("Simple fold direction"):
                reason = "折线方向垂直"
            elif message.startswith("No simple fold info"):
                reason = "缺少折叠参数"
            else:
                reason = "未能构造指定折线"
            reason += "，已跳过该折叠"
        else:
            return True
        omitted[name] = reason
        return True

    # In merged mode both the fold directions and the element lookup must
    # use chain names. The solved base itself keeps its original tree.
    source = design if config.shape_with_unmerged_tree else design.merged
    logger = logging.getLogger()
    logger.addFilter(capture)
    try:
        if config.filter_by_local_flat_foldability:
            shaped = bp.shape(solved, config=config, design=source)
        else:
            shaped = _unfiltered_pose(solved, source, config)
    finally:
        logger.removeFilter(capture)
    # A clipped trial can later be rejected. Keep both facts and report
    # each branch once even if upstream retried the same direction.
    details = []
    for name in adjusted | omitted:
        reasons = [group[name] for group in (adjusted, omitted) if name in group]
        details.append(name + " " + "，".join(reasons))
    return shaped, "；".join(details), (len(omitted), len(adjusted))


def _geometry(pattern):
    ok, reason, model = toolbox.verify_3d_fold(pattern)
    if not ok or model is None:
        raise ValueError(f"三维构造未通过上游应变检查（{reason}）")
    if not (math.isfinite(model.vertex_error)
            and np.isfinite(model.vertices_3d).all()
            and np.isfinite(model.fold_angles).all()):
        raise ValueError("三维顶点或折角存在无效数值")
    return model


def _moved(before, after):
    # A new crease can renumber the whole mesh and change the stationary face.
    # Compare the same material vertices after removing the best rigid motion.
    old = {tuple(p): q for p, q in zip(before.vertices_2d, before.vertices_3d, strict=True)}
    pairs = [(old[tuple(p)], q) for p, q in zip(after.vertices_2d, after.vertices_3d, strict=True)
             if tuple(p) in old]
    if len(pairs) < 3:
        raise ValueError("整形前后缺少可对照的原纸顶点")
    a, b = np.asarray(pairs).transpose(1, 0, 2)
    a = a - a.mean(axis=0)
    b = b - b.mean(axis=0)
    u, _, vt = np.linalg.svd(a.T @ b)
    if np.linalg.det(u @ vt) < 0:
        u[:, -1] *= -1
    return np.max(np.abs(a @ u @ vt - b)) > 1e-8


def _changed(previous, model, shaped):
    if shaping_state.crease_multiset(previous) == shaping_state.crease_multiset(shaped.creases):
        raise ValueError("整形未生效，没有生成新的折线或折角，请更换目标或参数")
    current = _geometry(shaped.creases)
    if not _moved(model, current):
        raise ValueError("整形未生效，原纸顶点的相对位置没有改变，请更换目标或参数")
    return current


def _check_time(start, config):
    # The upstream pipeline checks its budget once per solved base. A single
    # base may require several strategies followed by a manual edit stack.
    seconds = config.timeout_seconds
    if seconds is not None and time.perf_counter() - start >= seconds:
        raise TimeoutError(f"整形已达到指定的 {seconds:g} 秒时限，未提交本次结果")


def _choose_pose(solved, design, step, config, start):
    if not config.apply_simple_fold_shaping:
        raise ValueError("已关闭简单折叠整形，请启用该参数或停用自动姿态步骤")
    # bp.shape exposes only its first candidate. Run distinct strategies
    # separately so warnings and geometry belong to the selected candidate.
    strategies = dict.fromkeys((config.fold_strategy_3d, bp.FoldStrategy3D.DEFAULT,
                                bp.FoldStrategy3D.ROTATE_BEND, bp.FoldStrategy3D.SHALLOW_FOLDS))
    base = _geometry(solved.creases)
    candidates, errors = [], []
    for index, strategy in enumerate(strategies):
        if len(candidates) >= config.max_number_of_cps:
            break
        if index >= config.max_number_of_cps and not config.enable_strategy_fallback:
            break
        _check_time(start, config)
        cfg = replace(config, fold_strategy_3d=strategy, enable_strategy_fallback=False)
        details = ""
        try:
            shaped, details, score = _pose_candidate(solved, design, cfg)
            if not shaped.is_locally_flat_foldable:
                raise ValueError("自动姿态的最终折痕未通过局部平折检查")
            model = _changed(solved.creases, base, shaped)
            candidates.append((score, shaped, model, details))
        except (bp.ShapingFailedError, ValueError, AssertionError, KeyError, IndexError) as exc:
            if isinstance(exc, bp.ShapingFailedError):
                reason = "未找到通过局部平折检查的姿态"
                if any("not found" in error for error in exc.errors):
                    reason = "自动姿态找不到匹配的合并纸瓣，请尝试紧凑布局或手动整形"
            else:
                reason = str(exc) or "上游无法构造姿态"
            if details:
                reason += "，" + details
            errors.append(f"{strategy.name}（{reason}）")
        _check_time(start, config)
    if not candidates:
        raise ValueError("、".join(errors))
    # Prefer keeping more branches, then fewer slope adjustments. Stable
    # order breaks ties in favour of the requested strategy.
    (omitted, _), shaped, model, details = min(candidates, key=lambda item: item[0])
    notices = []
    if details:
        status = "部分整形" if omitted else "整形参数调整"
        notices.append(f"{status}（第 {step} 步自动姿态）{details}。")
    if errors or config.max_number_of_cps > 1:
        label = f"自动姿态有 {len(candidates)} 个策略候选通过，采用 {shaped.strategy.name}"
        if errors:
            label += "，未采用 " + "、".join(errors)
        notices.append(label + "。")
    return shaped, model, notices


@dataclass(frozen=True)
class _PoseCache:
    """One verified pose prefix, tied to the engine's in-memory base token."""

    base_key: object
    config: bp.ShapingTaskConfig
    step: int
    pattern: bp.CreasePattern
    strategy: bp.ShapingStrategy
    model: bp.FoldedModel
    notices: tuple[str, ...]


_last_pose = None


def replay_operations(solved, operations, design, options=None, *, base_key=None):
    """Return a ShapedCreasePattern and warnings. Never publish partial edits."""
    global _last_pose
    start = time.perf_counter()
    if not isinstance(operations, list):
        raise ValueError("整形步骤须为列表")
    config = tuning.shaping_config(options or {})
    cacheable = base_key is not None and config.timeout_seconds is None
    pending = None
    targets = {s.name for s in design.source.children}
    seen = set()
    state = model = shaped = None
    warnings = []
    for i, op in enumerate(operations, 1):
        if not isinstance(op, dict):
            raise ValueError(f"整形第 {i} 步格式错误")
        try:
            key = op.get("id")
            if not isinstance(key, str) or not key.strip() or key in seen:
                raise ValueError("步骤编号为空或重复")
            seen.add(key)
            _validate(op, targets)
            if not op["enabled"]:
                continue
            _check_time(start, config)
            if op["kind"] == "pose":
                if shaped is not None:
                    raise ValueError("自动姿态须是首个启用步骤，请移到手动整形之前")
                cached = _last_pose
                if (cacheable and cached is not None and cached.base_key is base_key
                        and cached.config == config and cached.step == i):
                    shaped = bp.ShapedCreasePattern.from_crease_pattern(
                        copy.deepcopy(cached.pattern), solved=solved, strategy=cached.strategy,
                    )
                    current, notices = cached.model, cached.notices
                else:
                    shaped, current, notices = _choose_pose(solved, design, i, config, start)
                    if cacheable:
                        pending = _PoseCache(base_key, config, i, copy.deepcopy(shaped.creases),
                                             shaped.strategy, current, tuple(notices))
                warnings.extend(notices)
            else:
                if model is None:
                    model = _geometry(solved.creases)
                previous = solved.creases if shaped is None else shaped.creases
                if state is None:
                    state = bp.ShapingState.from_solved(
                        solved, pattern=shaped.creases if shaped is not None else None,
                        config=toolbox.ToolConfig(cp_tolerance=config.cp_tolerance),
                    )
                tool, args = _tool(state, op)
                state, result = bp.apply_shaping_tool(state, tool, args)
                if not result.ok:
                    raise ValueError(f"当前目标或参数不适用（{result.message}）")
                notice = _adjustment(tool, args, result)
                if notice:
                    warnings.append(f"整形第 {i} 步（{op['target']}）{notice}。")
                shaped = state.to_shaped(solved)
                current = _changed(previous, model, shaped)
            _check_time(start, config)
            if current.vertex_error > 1e-6:
                warnings.append(
                    f"整形第 {i} 步为近似姿态，顶点平均应变 {current.vertex_error:.4g}%。"
                )
            model = current
        except Exception as exc:
            label = _LABELS.get(str(op.get("kind")), "未知操作")
            target = f" {op['target']}" if op.get("target") else ""
            raise ValueError(f"整形第 {i} 步（{label}{target}）失败，{exc}") from exc
    if pending is not None:
        _last_pose = pending
    return shaped, warnings
