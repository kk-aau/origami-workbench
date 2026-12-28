"""Alternating kite weave, with a cut outer row and a separately closed hub."""
import cmath
import math

from tessellation_patterns import make_fold, planar_faces


def _rot(angle):
    return cmath.rect(1., angle)


def _cycle(face):
    i = face.index(min(face))
    return tuple(face[i:] + face[:i])


def _recover(params):
    """Reconstruct the ring and kite incidences independently of storage order."""
    faces = params['faces']
    points = [complex(x, y) for x, y in params['vertices']]
    source = params.get('spiralSource')
    m = sum(len(f) == 3 for f in faces)
    if source and (source['shift'] != 0 or source['subdivide'] or
                   abs(source['turn'] - 180 / source['arms']) > 1e-9):
        raise ValueError('风筝编织需错层 0、步进角 180° ÷ 臂数，请关闭三点共线和三角细分。')
    if not 5 <= m <= 24 or len(points) % m:
        raise ValueError('请使用每臂有一个补心三角的规则风筝母网，关闭细分。')
    layers = len(points) // m - 2
    if source and (m != source['arms'] or layers != source['layers']):
        raise ValueError('臂数、层数与实际风筝母网不符，请检查补心。')
    if layers < 3 or len(faces) != m * (layers + 1) + 1:
        raise ValueError('风筝编织至少需要 3 层，含外纸边、编织层和收口层。')
    from tessellate import MAX_EDGES, MAX_VERTICES
    if (4 * layers - 2) * m > MAX_VERTICES or (8 * layers - 6) * m > MAX_EDGES:
        raise ValueError('编织展开超过计算引擎容量，请减少层数或臂数。')
    t = math.pi / m
    ratio = math.tan((math.pi / 2 - t) / 2)
    center = complex(math.fsum(v.real for v in points), math.fsum(v.imag for v in points)) / len(points)
    # Choose any outer ray. The motif is invariant under a full arm step.
    axis = max((z - center for z in points), key=abs)
    if abs(axis) < 1e-10:
        raise ValueError('母网半径过小，请放大风筝母网。')
    xy = [(z - center) / axis for z in points]
    rings = {}
    for i, z in enumerate(xy):
        j = round(math.log(abs(z)) / math.log(ratio)) if z else -1
        a = round((cmath.phase(z) / t - j) / 2) % m
        if (not 0 <= j <= layers + 1 or (j, a) in rings or
                abs(z - ratio**j * _rot((j + 2 * a) * t)) > 1e-9 * abs(z)):
            if source and source.get('editedVertices'):
                i = source['editedVertices'][0]
            raise ValueError(f'母点 {i + 1} 所在的螺旋已偏离等比风筝圈，请还原母网或改用局部扭转。')
        rings[j, a] = i

    def p(j, a):
        return rings[j, a % m]

    expected = {}
    for j in range(layers):
        for a in range(m):
            kite = [p(j, a), p(j + 1, a), p(j + 2, a - 1), p(j + 1, a - 1)]
            expected[_cycle(kite)] = (j, kite)
    for a in range(m):
        cap = [p(layers, a), p(layers + 1, a), p(layers + 1, a - 1)]
        expected[_cycle(cap)] = None
    expected[_cycle([p(layers + 1, a) for a in range(m)])] = None
    rows = [[] for _ in range(layers)]
    for i, face in enumerate(faces):
        key = _cycle(face)
        if key not in expected:
            raise ValueError(f'母面 {i + 1} 与规则风筝或补心接缝不符，请还原母网。')
        cell = expected.pop(key)
        if cell:
            j, kite = cell
            rows[j].append((i, kite))
    # Align the first full row with the principal rays of the CP.
    return [(z - center) / abs(axis) * _rot(t) for z in points], rows, t, ratio


def _offset(t, ratio, angle, scale):
    """The seam between two adjacent twists must follow the kite bisector.

    Its signed distance to this direction is A cos(d) + B sin(d), since
    successive rows rotate by opposite offsets. Solve the near-zero branch.
    """
    mid = (1 + ratio**2) / 2
    normal = _rot((math.pi / 2 - t) / 2)

    def residual(d):
        inner = mid * _rot(-d) + scale * (ratio**2 - mid) * _rot(-angle - d)
        next_mid = ratio * mid * _rot(t)
        wing = next_mid * _rot(d) + scale * (ratio**2 - next_mid) * _rot(angle + d)
        return ((wing - inner) * normal).imag

    turn = math.atan2(-residual(0), residual(math.pi / 2))
    return (turn + math.pi / 2) % math.pi - math.pi / 2


def _intersection(p, r, q, s):
    det = (r / s).imag
    if abs(det) < 1e-10:
        raise ValueError('中心收口射线平行，请调整扭转角或缩放。')
    return p + r * ((q - p) / s).imag / det


def _hub(p, u, t, scale):
    """Close one sector between the last inner tip p and next outer tip u.

    At p and u the two unknown rays differ by the kite angles, from
    Kawasaki. The other two rays to the central polygon must be parallel
    in adjacent sectors. Their common direction follows from the triangle.
    This leaves a choice of entrance angle and central polygon radius.
    """
    step = _rot(2 * t)
    alpha = math.pi / 2 - t
    # Open the triangle as the kites grow. Set the central radius relative
    # to half the chord between adjacent u's, never in drawing units.
    # At u the consecutive sectors are pi-alpha, entrance-(pi-3alpha/2),
    # alpha, ... . Keep the second sector below alpha, so that the two
    # mountains never flank a unique smallest sector.
    entrance = min(5 * t / 3 + math.pi * scale, math.pi - alpha / 2 - t / 16)
    radius = abs(u) * math.sin(t) * (7 / 8 + scale / 4)

    def close(d):
        a = _intersection(u, _rot(entrance), p * step, _rot(d + math.pi - alpha))
        b = _intersection(u, _rot(entrance + alpha), p, _rot(d))
        direction = _rot(cmath.phase(a - b) + d - entrance - alpha)
        z = _intersection(b, direction, a / step, direction / step) / step
        return a, b, z

    # The symmetric triangle lies on the bisector. Continue only on its
    # nearby branch, before the central polygon folds through the origin.
    mid = math.pi - alpha / 2
    lo, hi = mid - t / 10, mid + t / 10
    if not abs(close(lo)[2]) <= radius <= abs(close(hi)[2]):
        raise ValueError('当前角度和缩放无法闭合中心，请调整缩放或臂数。')
    for _ in range(54):
        d = (lo + hi) / 2
        if abs(close(d)[2]) < radius:
            lo = d
        else:
            hi = d
    a, b, z = close((lo + hi) / 2)
    if abs(abs(z) - radius) > 1e-9 * radius:
        raise ValueError('收口半径未收敛，请调整缩放或臂数。')
    return a, b, z


def construct(params):
    xy, rows, t, ratio = _recover(params)
    m, layers = len(rows[0]), len(rows)
    angle, scale, handed = params['angle'], params['scale'], params['design']['handed']
    if not (60 <= angle <= 78 and .4 <= scale <= .65 and handed in (-1, 1)):
        raise ValueError('请使用 60° 至 78° 的扭转角、0.40 至 0.65 的缩放和正反旋向。')
    offset = _offset(t, ratio, math.radians(angle), scale)
    coords, sites, edges, assignments = [], [], [], []
    entrance = None
    actual = [None] * len(params['faces'])

    def point(z, site):
        sites.append(site)
        coords.append(z)
        return len(coords) - 1

    def join(a, b, kind='V'):
        edges.append([a, b])
        assignments.append(kind)

    # Each copy of a corner keeps its original mother vertex. Match the
    # seams by these indices, including the wrap between the last arm and 0.
    tips, wings = {}, {}
    for j, row in enumerate(rows):
        sign = (-1)**j * handed
        spin = _rot(sign * offset)
        twist = scale * _rot(sign * math.radians(angle))
        outer, inner, sides = {}, {}, {}
        for index, (a, b, c, d) in row:
            center = (xy[a] + xy[c]) / 2
            x, y = (b, d) if sign < 0 else (d, b)

            def corner(v):
                return point(spin * (center + twist * (xy[v] - center)), v)

            if j:
                outer[a] = corner(a)
                for side, kind in wings[a]:
                    join(side, outer[a], kind)
            if j == layers - 1:
                continue
            inner[c] = corner(c)
            short = corner(y)
            join(inner[c], short, 'V' if j else 'B')
            sides.setdefault(y, []).append((short, 'V' if j else 'B'))
            if j:
                actual[index] = {'angle': sign * angle, 'scale': scale}
                long = corner(x)
                join(outer[a], long, 'V' if j > 1 else 'B')
                join(outer[a], short)
                join(inner[c], long)
                if j == 1 and entrance is None:
                    entrance = len(edges)
                join(tips[x], long, 'V' if j > 1 else 'B')
                join(tips[y], short, 'M')
                sides.setdefault(x, []).append((long, 'M'))
        if j < layers - 1:
            tips, wings = inner, sides

    # Last transition. Canonicalize just one arm, reflecting it on even
    # depths or the opposite handedness; every sector uses its measured ray.
    orient = (-1)**(layers - 1) * handed
    ring = sorted(tips, key=lambda v: orient * cmath.phase(xy[v]))
    lead = {c: (b if orient > 0 else d) for _, (_, b, c, d) in rows[-2]}

    def reflect(z):
        return z if orient > 0 else z.conjugate()

    def axis(v):
        return xy[v] / abs(xy[v])

    first = ring[0]
    unit = axis(first)
    profile = _hub(reflect(coords[tips[first]] / unit),
                   reflect(coords[outer[lead[first]]] / unit), t, scale)
    hub = []
    for k, v in enumerate(ring):
        a, b, z = (axis(v) * reflect(q) for q in profile)
        hub.append((point(a, ring[(k + 1) % m]), point(b, v), point(z, ring[k - 1])))
    for k, v in enumerate(ring):
        a, b, z = hub[k]
        u = outer[lead[v]]
        join(tips[v], hub[k - 1][0], 'M')
        join(tips[v], b)
        join(u, a, 'M')
        join(u, b, 'M')
        join(a, b)
        join(a, hub[(k + 2) % m][2], 'M')
        join(b, hub[(k + 1) % m][2])
        join(z, hub[(k + 1) % m][2])

    # Make a free boundary edge of an outer crossing the first import edge.
    # This preserves the same front when importing CP without face metadata.
    edges.insert(0, edges.pop(entrance))
    assignments.insert(0, assignments.pop(entrance))
    vertices = [[q.real, q.imag] for q in coords]
    faces = [f[::-1] for f in planar_faces(vertices, edges)]
    if len(faces) != len(edges) - len(coords) + 1:
        raise ValueError('编织接缝反向或退化，请减小缩放或调整扭转角。')
    kites = {frozenset(params['faces'][i]): i for i, item in enumerate(actual) if item}
    cap = set(ring)
    origins = []
    for face in faces:
        nodes = frozenset(sites[i] for i in face)
        if nodes in kites:
            origins.append(['face', kites.pop(nodes)])
        elif len(nodes) == 2 and not nodes <= cap and len(face) == 4:
            origins.append(['edge', *sorted(nodes)])
        elif len(nodes) == 1 and not nodes <= cap and len(face) == 4:
            origins.append(['vertex', *nodes])
        else:
            origins.append(['cap'])
    if kites or origins.count(['cap']) != 3 * m + 1:
        raise ValueError('收口或纸边与编织区交叠，请调整扭转角或缩放。')
    a, b = edges[0]
    root = next(i for i, f in enumerate(faces) if a in f and b in f)
    if origins[root][0] != 'vertex':
        raise ValueError('外圈交点已退化，请调整扭转角或缩放。')
    face = faces[root]
    if face[(face.index(a) + 1) % len(face)] != b:
        edges[0].reverse()
    return make_fold(vertices, edges, assignments, faces), dict(
        kind='radial', origins=origins, root=root, actualFaces=actual)

