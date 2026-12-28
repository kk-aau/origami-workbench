"""Local shrink/rotate on an edge-to-edge convex complex.

Work in axes rotated by beta. For corner p of face f the paper coordinate
is X = a*p + b[f]*J*p + t[f], where J is a quarter turn. Its folded
coordinate is Y = X - 2*a*p. Thus the face is rigid, and the polygon
surrounding any one old vertex translates. On edge pq require Xg-Xf to be
normal to pq at the midpoint. It stays normal along the whole edge, so
the intervening strip undergoes one reflection. These are linear constraints
even with different b's. They prove isometry, not consistency of layer order.
"""
from collections import defaultdict
import math

import numpy as np

from tessellation_dual_faces import reciprocal_face_topology
from tessellation_patterns import fold_from_faces


def _turn(p):
    return np.array([-p[1], p[0]])


def _edge(p, q):
    return f'母边 {min(p, q)+1}–{max(p, q)+1}'


def _direction(degrees):
    radians = math.radians(degrees)
    return np.array([math.cos(radians), math.sin(radians)])


def _fit_projection(beta, fixed, rules):
    """One doubly pinned similarity leaves a free projection direction.

    For each angle pin require z_fixed dot d <= s_max * u_angle dot d.
    Dividing by cos(beta) gives one half-line in tan(beta). Scale pins
    exclude a single interval about the direction of z_fixed.
    """
    angle, scale = fixed['angle'], fixed['scale']
    target = scale*_direction(angle)
    minimum = min([scale]+[r['scale'] for r in rules.values() if 'scale' in r])
    for limit in (.85, 1-1e-6):
        lo, hi = max(-89.99, angle-89.99), min(89.99, angle+89.99)
        for rule in rules.values():
            if 'angle' not in rule or 'scale' in rule:
                continue
            x, y = target-limit*_direction(rule['angle'])
            if abs(y) < 1e-14:
                if x > 1e-14:
                    lo, hi = 1., 0.
                continue
            bound = math.degrees(math.atan(-x/y))
            if y > 0:
                hi = min(hi, bound)
            else:
                lo = max(lo, bound)
        gap = math.degrees(math.acos(minimum/scale))
        choices = [max(l, min(h, beta)) for l, h in
                   ((lo, min(hi, angle-gap)), (max(lo, angle+gap), hi)) if l <= h]
        if choices:
            return min(choices, key=lambda x: abs(x-beta))
    # The exact checks below identify which adjacent pin is incompatible.
    return beta


def _frame(params, rules):
    """Find the common real projection a of the locked complex similarities."""
    angle, scale = params['angle'], params['scale']
    count = len(params['faces'])
    angles = [rules.get(i, {}).get('angle', angle) for i in range(count)]
    scales = [rules.get(i, {}).get('scale', scale) for i in range(count)]
    if min(angles) == max(angles):
        angle = angles[0]
    if min(scales) == max(scales):
        scale = scales[0]
    if max(map(abs, angles)) < .1:
        raise ValueError('母面 1：所有扭转角都接近 0°，请将至少一个角度的绝对值调至 0.1° 以上。')
    z = scale*_direction(angle)
    # In the uniform case beta = arg(1-z) reproduces the original reciprocal.
    # At high angles the real projection can vanish or invert a strip.
    beta = math.degrees(math.atan2(-z[1], 1-z[0]))
    lo, hi = min(angles), max(angles)
    # Avoid near-parallel strips for a single large drag. Opposing locks
    # wider than 120 degrees instead share their exact angular bisector.
    half_span = max(60., (hi-lo)/2.)
    beta = max(hi-half_span, min(lo+half_span, beta))
    if lo < 0 < hi:
        # Keep opposite, equally large angle edits at equal scale. Blend
        # continuously through zero when only one handle is being dragged.
        mix = min(-lo, hi)/max(-lo, hi)
        beta = (1-mix)*beta+mix*(lo+hi)/2
    both = [(f, scales[f]*_direction(angles[f])) for f in sorted(rules)
            if 'scale' in rules[f] and 'angle' in rules[f]]
    if both:
        f, target = both[0]
        g, other = max(both, key=lambda item: np.linalg.norm(item[1]-target))
        delta = other-target
        if np.linalg.norm(delta) > 1e-11:
            normal = _turn(delta)/np.linalg.norm(delta)
            if normal@target < 0:
                normal = -normal
            beta = math.degrees(math.atan2(normal[1], normal[0]))
            if normal@target < 1e-5:
                raise ValueError(f'母面 {f+1} 与母面 {g+1} 的锁定角度和缩放会使褶带退化，请解锁其中一个缩放。')
        else:
            beta = _fit_projection(beta, rules[f], rules)
        a = float(target@_direction(beta))
    else:
        a = float(z@_direction(beta))
        if min(scales) < a:
            a = .98*min(scales)
        for rule in rules.values():
            if 'angle' in rule:
                a = min(a, .85*math.cos(math.radians(rule['angle']-beta)))

    b = np.empty(count)
    for i, (theta, ratio) in enumerate(zip(angles, scales)):
        rule = rules.get(i, {})
        phi = math.radians(theta-beta)
        if 'angle' in rule:
            if math.cos(phi) < 1e-5:
                raise ValueError(f'母面 {i+1} 的角度会翻转或压扁褶带，请减小相邻面的角度差。')
            b[i] = a*math.tan(phi)
            if 'scale' in rule and abs(math.hypot(a, b[i])-ratio) > 1e-10:
                raise ValueError(f'母面 {i+1} 的角度与缩放无法同时满足公共投影，请解锁一个参数。')
        elif 'scale' in rule:
            if ratio < a-1e-11:
                raise ValueError(f'母面 {i+1} 的缩放小于相邻面要求的投影长度，请增大缩放或解除锁定。')
            b[i] = math.copysign(math.sqrt(max(0., ratio**2-a*a)), phi)
        else:
            b[i] = ratio*math.sin(phi)
    return beta, a, b


def _single_frame(params, rules, polygon):
    """A lone cell can choose its outer normals without moving a neighbour.

    Put the narrow sector in the pleat at every vertex. A sharper corner
    consumes more of the available 90 degrees. Keep the remaining angle
    proportional to the handle angle so dragging also changes the fold.
    """
    rule = rules.get(0, {})
    angle = rule.get('angle', params['angle'])
    scale = rule.get('scale', params['scale'])
    if abs(angle) < .1:
        raise ValueError('母面 1：扭转角接近 0°，请将角度绝对值调至 0.1° 以上。')
    edges = np.roll(polygon, -1, axis=0)-polygon
    limit = max(abs(math.degrees(math.atan2(u@w, _turn(u)@w)))
                for u, w in zip(edges, np.roll(edges, -1, axis=0)))
    phi = math.copysign(limit+(90-limit)*abs(angle)/90, angle)
    if abs(phi) >= 89.999:
        raise ValueError('母面 1 的尖角使收口褶带退化，请移动尖角或减小扭转角。')
    return angle-phi, scale*math.cos(math.radians(phi)), np.array([scale*math.sin(math.radians(phi))])


def _topology(v, faces):
    owners = defaultdict(list)
    for f, face in enumerate(faces):
        for j, p in enumerate(face):
            q = face[(j+1) % len(face)]
            u, w = v[p]-v[face[j-1]], v[q]-v[p]
            if _turn(u)@w <= 1e-9*np.linalg.norm(u)*np.linalg.norm(w):
                raise ValueError(f'母面 {f+1} 在母点 {p+1} 处凹入或共线，请拆成严格凸面。')
            owners[tuple(sorted((p, q)))].append(f)
    seams, neighbors = {}, defaultdict(set)
    for pair, fs in owners.items():
        if len(fs) > 2:
            raise ValueError(f'{_edge(*pair)} 连接了三个以上的面，请检查重叠。')
        if len(fs) == 2:
            f, g = fs
            seams[pair] = (f, g)
            neighbors[f].add(g)
            neighbors[g].add(f)
    seen, queue = set(), [0]
    while queue:
        f = queue.pop()
        if f not in seen:
            seen.add(f)
            queue.extend(neighbors[f]-seen)
    if len(seen) != len(faces):
        i = min(set(range(len(faces)))-seen)
        raise ValueError(f'母面 {i+1} 未与母面 1 连通，请让相邻面共享整条边。')
    mother = dict(vertices_coords=v.tolist(), faces_vertices=faces, edges_vertices=list(owners))
    rings, points = reciprocal_face_topology(mother, list(seams.values()))
    return seams, dict(zip(points, rings))


def _solve(v, centers, seams, widths, beta, a, b, rules):
    """Use centered unknowns Xf(cf), bf to avoid translation-dependent weights."""
    from scipy.linalg import lstsq, null_space
    from scipy.optimize import LinearConstraint, minimize

    c, s = math.cos(math.radians(beta)), math.sin(math.radians(beta))
    base = np.column_stack([centers@np.array([[c, -s], [s, c]]), b])
    equations, targets, labels, width_rows = [], [], [], []
    bounds, floors, names = [], [], []

    def gap(axis, pos, value):
        row = np.zeros_like(base)
        row[g] = [*axis, axis@_turn(pos-centers[g])]
        row[f] = [-axis[0], -axis[1], -axis@_turn(pos-centers[f])]
        return row.ravel(), value+a*(axis@(centers[g]-centers[f]))

    for pair, (f, g) in seams.items():
        p, q = pair
        delta = v[q]-v[p]
        length = np.linalg.norm(delta)
        u = delta/length
        n = _turn(u)
        if n@(centers[g]-centers[f]) < 0:
            n = -n
        mid = (v[p]+v[q])/2
        row, target = gap(u, mid, 0.)
        equations.append(row)
        targets.append(target)
        labels.append(_edge(p, q))
        if pair in widths:
            width_rows.append(len(equations))
            row, target = gap(n, mid, length*widths[pair])
            equations.append(row)
            targets.append(target)
            labels.append(_edge(p, q))
        for point in (v[p], v[q]):
            row, target = gap(n, point, min(.001, widths.get(pair, 1.)*.01)*length)
            bounds.append(row)
            floors.append(target)
            names.append(_edge(p, q))

    A, y = np.array(equations), np.asarray(targets)
    G, h = np.array(bounds), np.asarray(floors)
    x0 = base.ravel()
    # Preserve every nominal face similarity whenever translations alone
    # suffice. On a non-reciprocal mesh, release only the unpinned b's.
    columns = np.arange(len(x0))
    # A large displacement is cheaper than involuntarily reversing a twist.
    # Coordinates are in median edge lengths, so this preference is unitless.
    weights = np.where(columns % 3 == 2, .125, 1.)
    for adaptive in (False, True):
        active = columns[(columns % 3 != 2) | (adaptive & ~np.isin(columns//3, list(rules)))]
        matrix = A[:, active]*weights[active]
        dx = lstsq(matrix, y-A@x0, cond=1e-11, lapack_driver='gelsy')[0]
        x = x0.copy()
        x[active] += dx*weights[active]
        err = np.abs(A@x-y)
        if err.max() > 1e-9:
            if not adaptive:
                continue
            locked = [labels[i] for i in width_rows if err[i] > 1e-9]
            label = '、'.join(locked[:3]) if locked else labels[int(err.argmax())]
            raise ValueError(f'{label} 的接缝与锁定参数冲突，请解除附近的角度、缩放或褶宽。')
        if np.min(G@x-h) < -1e-10:
            # Impose positivity in the null space: no optimizer tolerance
            # is allowed to change a hard angle, scale or connector width.
            basis = null_space(matrix, rcond=1e-11)*weights[active, None]
            if basis.shape[1]:
                constraints = LinearConstraint(G[:, active]@basis, h-G@x, np.inf)
                solved = minimize(lambda z: z@z, np.zeros(basis.shape[1]), jac=lambda z: 2*z,
                                  method='SLSQP', constraints=constraints, options={'ftol': 1e-12})
                if solved.success:
                    x[active] += basis@solved.x
            if np.min(G@x-h) < -1e-10:
                if not adaptive:
                    continue
                label = names[int(np.argmin(G@x-h))]
                raise ValueError(f'{label} 未能得到两端均为正的褶带，请增大褶宽或减小相邻面角度差。')
        if not np.isfinite(x).all() or np.max(np.abs(A@x-y)) > 1e-9:
            raise ValueError('接缝计算精度不足，请检查极短母边并减少重叠约束。')
        return x.reshape(base.shape)


def _assign(fold, strips, b):
    """Choose the odd crease on the acute side of each twist.

    A strip is CCW starting on its first source face. Reverse either long
    edge when that face twists the other way. The transverse pair always
    has opposite signs. For acute irregular corners the smallest sector can
    be on the face itself, in which case use the existing BLB solver.
    """
    from tessellation_lff import analyze_lff_graph
    labels = {}
    for quad, f, g, up in strips:
        signs = [up == (b[f] >= 0), up, up != (b[g] >= 0), not up]
        for i, sign in enumerate(signs):
            labels[tuple(sorted((quad[i], quad[(i+1) % 4])))] = 'M' if sign else 'V'
    mv = ['B' if kind == 'B' else labels[tuple(sorted(edge))]
          for edge, kind in zip(fold['edges_vertices'], fold['edges_assignment'])]
    fold['edges_assignment'] = mv
    fold['edges_foldAngle'] = [{'M': -180, 'V': 180}.get(kind) for kind in mv]
    # Local sector constraints only decide the preference here. The shared
    # geometry and LFF checks still examine the final graph independently.
    if analyze_lff_graph(fold)['status'] == 'failed':
        from tessellation_advanced import assign_local_mv
        assign_local_mv(fold, preferred=mv.copy())


def construct(params):
    from tessellate import MAX_VERTICES, MAX_EDGES

    faces, design = params['faces'], params['design']
    vertices = np.asarray(params['vertices'], dtype=float)
    origin = vertices.mean(axis=0)
    unit = float(np.median([np.linalg.norm(vertices[p]-vertices[q])
                            for face in faces for p, q in zip(face, face[1:]+face[:1])]))
    if not math.isfinite(unit) or unit <= 0:
        raise ValueError('母边长度退化，请检查重合的母点。')
    v = (vertices-origin)/unit
    centers = np.array([v[face].mean(axis=0) for face in faces])
    seams, rings = _topology(v, faces)
    rules = {r['face']: r for r in design['faces']}
    widths = {tuple(sorted((e['a'], e['b']))): e['width'] for e in design['edges']}
    for pair in widths:
        if pair not in seams:
            raise ValueError(f'{_edge(*pair)} 不是两面的共边，请选择内部共边。')
    if seams:
        vertex_count = sum(map(len, faces))
        if vertex_count > MAX_VERTICES or vertex_count+2*len(seams) > MAX_EDGES:
            raise ValueError('局部扭转展开后超过折痕顶点或边数上限，请减少重复层或关闭细分。')
        beta, a, b = _frame(params, rules)
        solution = _solve(v, centers, seams, widths, beta, a, b, rules)
        t, b = solution[:, :2], solution[:, 2]
    else:
        beta, a, b = _single_frame(params, rules, v[faces[0]])
        t = np.zeros((1, 2))
    actual = []
    for i, value in enumerate(b):
        ratio = math.hypot(a, value)
        theta = beta+math.degrees(math.atan2(value, a))
        if abs(theta) >= 90 or not 0 < ratio < 1:
            raise ValueError(f'母面 {i+1} 的联动角度达到 90° 或缩放超出 (0, 1)，请减小角度差或解除缩放锁定。')
        actual.append(dict(angle=theta, scale=ratio))
    coords, polys, origins, strips = [], [], [], []
    corners = {}
    for f, face in enumerate(faces):
        poly = []
        for p in face:
            corners[f, p] = len(coords)
            poly.append(len(coords))
            local = v[p]-centers[f]
            coords.append(t[f]+a*local+b[f]*_turn(local))
        polys.append(poly)
        origins.append(['face', f])

    # Rank by geometry, not by the order in which faces were recognized.
    rank = [(round(y, 10), round(x, 10)) for x, y in centers]
    minimum = 1e-8*np.ptp(v, axis=0).max()
    edges = []
    for (p, q), (f, g) in seams.items():
        gap = [coords[corners[g, r]]-coords[corners[f, r]] for r in (p, q)]
        width = float(np.linalg.norm((gap[0]+gap[1])/2)/np.linalg.norm(v[q]-v[p]))
        if min(map(np.linalg.norm, gap)) <= minimum:
            raise ValueError(f'{_edge(p, q)} 的褶带端点退化，请增大褶宽或减小相邻面的角度差。')
        if (p, q) in widths and abs(width-widths[p, q]) > 1e-8:
            raise ValueError(f'{_edge(p, q)} 的褶宽精度不足，请检查极短母边。')
        edges.append(dict(a=p, b=q, width=width))
        origins.append(['edge', p, q])
        if faces[f][(faces[f].index(p)+1) % len(faces[f])] == q:
            p, q = q, p
        quad = [corners[f, p], corners[f, q], corners[g, q], corners[g, p]]
        polys.append(quad)
        strips.append((quad, f, g, rank[f] < rank[g]))
    for p, ring in rings.items():
        polys.append([corners[f, p] for f in ring])
        origins.append(['vertex', p])

    if not seams:
        # An isolated face has no neighbouring twist faces. Extend its
        # actual edge normals to a free paper boundary and close each
        # exposed vertex fan with one triangular cap.
        face = faces[0]
        start = min(range(len(face)), key=lambda j: tuple(v[face[j]][::-1]))
        for j, p in enumerate(face):
            q = face[(j+1) % len(face)]
            length = np.linalg.norm(v[q]-v[p])
            offset = _turn(v[p]-v[q])*(1-actual[0]['scale'])/(2*length)
            first, second = corners[0, p], corners[0, q]
            quad = [second, first, len(coords), len(coords)+1]
            coords.extend([coords[first]+offset, coords[second]+offset])
            strips.append((quad, 0, 0, (j-start) % len(face) < len(face)//2))
            polys.append(quad)
            origins.append(['cap'])
        for j, (quad, *_) in enumerate(strips):
            polys.append([quad[1], strips[j-1][0][3], quad[2]])
            origins.append(['cap'])

    c, s = math.cos(math.radians(beta)), math.sin(math.radians(beta))
    coords = (np.asarray(coords)@np.array([[c, s], [-s, c]]))*unit+origin
    fold = fold_from_faces(coords.tolist(), polys)
    fold['faces_vertices'] = polys
    _assign(fold, strips, b)
    root = min(range(len(faces)), key=lambda f: (round(float(centers[f]@centers[f]), 10), rank[f]))
    return fold, dict(kind='local', origins=origins, root=root, actualFaces=actual, actualEdges=edges)
