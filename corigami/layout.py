"""Replay shared-edge drags against an actual COrigami packing."""

from dataclasses import asdict, dataclass, replace

from bp_pipeline import export
from bp_pipeline.bus import GridRect


@dataclass(frozen=True)
class _Placement:
    leaf: str
    radius: int
    centers: GridRect
    area: GridRect


def _reflect(rect, grid):
    # mesh_to_fold_dict flips both axes and readMesh flips Y back.
    return replace(rect, x=grid - rect.x - rect.width)


def _placements(packed):
    """Screen coordinates. Only offer layouts representable by validate_packing."""
    if (packed.reservations or packed.level_shift_reservations
            or any(r.kind != "straight" or r.id != r.stick or len(r.rects) != 1
                   for r in packed.rivers.values())):
        return {}
    design, grid = packed.design, packed.grid_size
    leaves = {node: joint.sticks[0] for node, joint in design.merged.joints.items()
              if joint.degree == 1}
    if len(leaves) != len(packed.flaps):
        return {}
    result = {}
    for leaf, stick in leaves.items():
        flap = packed.flaps.get(stick.name)
        if not flap or flap.stick != stick.name or not flap.circle_centers:
            return {}
        # A merged chain is identified on screen by its original terminal edge.
        key = design.source.joints[leaf].sticks[0].name
        xs = [p.x for p in flap.circle_centers]
        ys = [p.y for p in flap.circle_centers]
        c = GridRect(x=min(xs), y=min(ys), width=max(xs) - min(xs), height=max(ys) - min(ys)).clipped(grid)
        r = int(stick.length)
        area = GridRect(x=c.x - r, y=c.y - r, width=c.width + 2*r, height=c.height + 2*r).clipped(grid)
        if area != flap.rect or (c.width and c.height) or r != stick.length:
            return {}
        result[key] = _Placement(leaf, r, _reflect(c, grid), _reflect(area, grid))
    return result


def _seams(placements):
    for axis, along, across in (("x", "width", "height"), ("y", "height", "width")):
        other = "y" if axis == "x" else "x"
        starts = {}
        for key, p in placements.items():
            # Moving perpendicular to a two-centre flap would require a
            # rectangle of centres instead of a point or a straight segment.
            if not getattr(p.centers, across):
                starts[getattr(p.area, axis), getattr(p.area, other), getattr(p.area, across)] = key
        for (origin, start, span), first in starts.items():
            a = placements[first]
            pos = origin + getattr(a.area, along)
            second = starts.get((pos, start, span))
            if second is None:
                continue
            b = placements[second]
            lo = pos - getattr(a.centers, along)
            hi = pos + getattr(b.centers, along)
            if lo < hi:
                yield dict(first=first, second=second, axis=axis, position=pos,
                           start=start, end=start + span, min=lo, max=hi)


def seams(packed):
    """Geometric ranges only. Solving and face correspondence are still required."""
    return list(_seams(_placements(packed)))


def _apply(packed, move):
    if (not isinstance(move, dict) or set(move) != {"first", "second", "axis", "position", "delta"}
            or not all(isinstance(move[k], str) for k in ("first", "second"))
            or move["axis"] not in ("x", "y")
            or type(move["position"]) is not int or type(move["delta"]) is not int
            or move["delta"] == 0):
        raise ValueError("接缝参数无效，须指定相邻纸瓣、方向、原格位和非零整数位移。")
    placements = _placements(packed)
    seam = next((s for s in _seams(placements)
                 if all(s[k] == move[k] for k in ("first", "second", "axis", "position"))), None)
    if seam is None:
        raise ValueError("对应纸瓣或接缝位置已改变，请从当前布局重新调整。")
    delta, axis = move["delta"], move["axis"]
    if not seam["min"] <= move["position"] + delta <= seam["max"]:
        raise ValueError(f"接缝须位于第 {seam['min']} 至 {seam['max']} 格之间。")
    dim = "width" if axis == "x" else "height"

    def shift(rect, first):
        changes = {dim: getattr(rect, dim) + (delta if first else -delta)}
        if not first:
            changes[axis] = getattr(rect, axis) + delta
        return replace(rect, **changes)

    for side in ("first", "second"):
        key = move[side]
        p = placements[key]
        placements[key] = replace(p, centers=shift(p.centers, side == "first"),
                                  area=shift(p.area, side == "first"))
    flaps = [dict(id=p.leaf, **asdict(_reflect(p.centers, packed.grid_size)))
             for p in placements.values()]
    rivers = [dict(id=r.id, stick=r.stick, width=r.width, rects=[asdict(r.rects[0])])
              for r in packed.rivers.values()]
    updated, errors, _ = export.validate_packing(packed.design, packed.grid_size, flaps, rivers)
    if updated is None:
        raise ValueError("纸瓣调整未通过布局检查（" + "；".join(errors) + "）。")
    if _placements(updated) != placements or updated.rivers != packed.rivers:
        raise ValueError("重建后的纸瓣或河道与指定布局不符。")
    return updated


def apply_moves(packed, moves):
    """Rebuild from the immutable packing, never from caller-supplied geometry."""
    if not isinstance(moves, list):
        raise ValueError("布局调整须为列表。")
    for index, move in enumerate(moves, 1):
        try:
            packed = _apply(packed, move)
        except ValueError as exc:
            raise ValueError(f"布局调整第 {index} 步失败，{exc}") from exc
    return packed
