"""Plain weave on a complete, possibly nonuniform orthogonal mother grid."""

from __future__ import annotations

import math

from tessellation_patterns import make_fold


def _levels(values, tolerance):
    """Cluster projections within drawing precision, keeping original point IDs."""
    lines, indices = [], [0] * len(values)
    for i, value in sorted(enumerate(values), key=lambda item: item[1]):
        if not lines or value - lines[-1] > tolerance:
            lines.append(value)
        indices[i] = len(lines) - 1
    return indices, [b - a for a, b in zip(lines, lines[1:])]


def _grid(vertices, faces):
    points = [complex(x, y) for x, y in vertices]
    if not faces or not points or not all(math.isfinite(abs(z)) for z in points):
        raise ValueError('编织需要完整的正交母网，请检查母点坐标和母面。')
    axis = 0j
    for f, face in enumerate(faces):
        if (len(face) != 4 or len(set(face)) != 4 or
                any(type(i) is not int or not 0 <= i < len(points) for i in face)):
            raise ValueError(f'母面 {f + 1} 需要四个不同的有效母点，非矩形母网可使用局部扭转。')
        sides = [points[b] - points[a] for a, b in zip(face, face[1:] + face[:1])]
        for edge, following in zip(sides, sides[1:] + sides[:1]):
            turn = edge.conjugate() * following
            if turn.imag <= 0 or abs(turn.real) > 1e-8 * abs(turn):
                raise ValueError(f'母面 {f + 1} 需要顺次闭合的正交矩形，请对齐四角或使用局部扭转。')
            if abs(edge) > abs(axis):
                axis = edge

    # Choose the axis closest to the drawing horizontal, breaking a 45° tie
    # towards the bottom right. No source numbering or face start is privileged.
    axis /= abs(axis)
    delta = abs(axis.imag) - abs(axis.real)
    if delta > 1e-12 or (abs(delta) <= 1e-12 and axis.real * axis.imag < 0):
        axis *= 1j
    if axis.real < 0:
        axis = -axis
    origin = min(points, key=lambda z: (z.real, z.imag))
    projected = [(z - origin) / axis for z in points]
    tolerance = max(abs(z) for z in projected) * 1e-8
    xs, dx = _levels([z.real for z in projected], tolerance)
    ys, dy = _levels([z.imag for z in projected], tolerance)
    cols, rows = len(dx), len(dy)
    nodes, cells = {}, {}
    for v, ij in enumerate(zip(xs, ys)):
        if ij in nodes:
            raise ValueError(f'母点 {v + 1} 与母点 {nodes[ij] + 1} 重合，请先合并。')
        nodes[ij] = v
    for f, face in enumerate(faces):
        i, j = min(xs[v] for v in face), min(ys[v] for v in face)
        if {(xs[v], ys[v]) for v in face} != {(i, j), (i+1, j), (i+1, j+1), (i, j+1)}:
            raise ValueError(f'母面 {f + 1} 未沿相邻正交格线顺次闭合，请对齐行列或使用局部扭转。')
        if (i, j) in cells:
            raise ValueError(f'母面 {f + 1} 重复覆盖了同一格，请删除重复面。')
        cells[i, j] = f
    if cols < 2 or rows < 2:
        raise ValueError('编织至少需要两行两列和一个四价内交点，请扩展母网。')
    if len(cells) != cols * rows:
        raise ValueError('母网有缺格或未连接的母点，请补齐所有行列或使用局部扭转。')
    return points[nodes[0, 0]], axis, nodes, cells, dx, dy


def _bands(design, nodes, cols, rows):
    # The first family runs vertically at fixed i. The second runs horizontally.
    bands = {}
    for (i, j), v in nodes.items():
        if j < rows:
            bands[tuple(sorted((v, nodes[i, j+1])))] = (0, i)
        if i < cols:
            bands[tuple(sorted((v, nodes[i+1, j])))] = (1, j)
    overrides = {}
    for rule in design['edges']:
        a, b, w = rule['a'], rule['b'], rule['width']
        band = bands.get(tuple(sorted((a, b))))
        if band is None:
            raise ValueError(f'母边 {a+1}–{b+1} 不存在，请选择相邻母点之间的边。')
        if band in overrides and w != overrides[band]:
            raise ValueError(f'母边 {a+1}–{b+1} 与同一条带的宽度冲突，请统一整条带的设置。')
        overrides[band] = w
    widths = [[overrides.get((k, i), design['width']) for i in range(n+1)]
              for k, n in enumerate((cols, rows))]
    if any(not .05 < w <= .9 for ws in widths for w in ws):
        raise ValueError('编织带宽须大于最小格距的 5% 且不超过 90%。')
    actual = [{'a': a, 'b': b, 'width': widths[k][i]} for (a, b), (k, i) in bands.items()]
    return widths, actual


def _intervals(pitches, widths, product):
    # Each gap g in the folded sheet is opened by two reflections a
    # distance r apart. On the CP this leaves g+2r between narrow bands.
    # The wide rectangles reach g+r past each end of their narrow band.
    narrow, wide = [], []
    start, left = 0.0, 0.0
    for i, width in enumerate(widths):
        end = start + width
        narrow.append((start, end))
        if i < len(pitches):
            g = pitches[i] - (width + widths[i+1]) / 2
            reach = (g + math.sqrt(g*g + 4*product)) / 2
            r = product / reach
            wide.append((left, end + reach))
            start, left = end + reach + r, end + r
        else:
            wide.append((left, end))
    return narrow, wide


def construct(params):
    design = params['design']
    start, axis, nodes, cells, dx, dy = _grid(params['vertices'], params['faces'])
    rows, cols = len(dy), len(dx)
    internal = {nodes[i, j]: (i, j) for j in range(1, rows) for i in range(1, cols)}
    anchor = design.get('anchor', nodes[1, 1])
    if anchor not in internal:
        raise ValueError(f'母点 {anchor+1} 不是四价内交点，请选择母网内部的交点。')
    phase = (sum(internal[anchor]) + (design['over'] == 'horizontal')) % 2

    def vertical(i, j):
        return (i+j+phase) % 2 == 0

    ratios, actual = _bands(design, nodes, cols, rows)
    unit = min(dx + dy)
    widths = [[w * unit for w in ws] for ws in ratios]
    # In each mother cell the rotated rectangle has side vectors
    # (rx, ±reach_y), (∓reach_x, ry). A shared r*reach makes them
    # perpendicular. Bound r by half either neighboring band width so
    # the two folded ends cannot overlap through a crossing.
    product = min(min(a, b)/2 * (p - max(a, b)/2)
                  for steps, ws in zip((dx, dy), widths)
                  for p, a, b in zip(steps, ws, ws[1:]))
    narrow_x, wide_x = _intervals(dx, widths[0], product)
    narrow_y, wide_y = _intervals(dy, widths[1], product)

    # Split each mother point into four corners. The intervening odd
    # columns/rows form the seams, and odd/odd positions the turned cells.
    coords, edges, roles, faces, origins = [], [], [], [], []
    stride = 2 * (cols + 1)
    for v in range(2 * (rows + 1)):
        j, bottom = divmod(v, 2)
        for u in range(stride):
            i, right = divmod(u, 2)
            over = vertical(i, j)
            x = (narrow_x if over else wide_x)[i][right]
            y = (wide_y if over else narrow_y)[j][bottom]
            pt = start + axis * complex(x, y)
            a = len(coords)
            coords.append([pt.real, pt.imag])
            if u < stride-1:
                edges.append([a, a+1])
                roles.append('B' if v in (0, 2*rows+1) else 'V' if right or over else 'M')
            if v < 2*rows+1:
                edges.append([a, a+stride])
                roles.append('B' if u in (0, stride-1) else 'V' if bottom or not over else 'M')
            if u == stride-1 or v == 2*rows+1:
                continue
            faces.append([a, a+1, a+stride+1, a+stride])
            if right and bottom:
                origins.append(['face', cells[i, j]])
            elif right or bottom:
                origins.append(['edge', *sorted((nodes[i, j], nodes[i+right, j+bottom]))])
            else:
                origins.append(['vertex', nodes[i, j]])
    crossings = [{'vertex': v, 'over': 'vertical' if vertical(i, j) else 'horizontal'}
                 for v, (i, j) in internal.items()]
    return make_fold(coords, edges, roles, faces), {
        'kind': 'grid', 'origins': origins, 'root': 0, 'actualEdges': actual,
        'crossings': crossings, 'grid': {'rows': rows, 'columns': cols},
    }
