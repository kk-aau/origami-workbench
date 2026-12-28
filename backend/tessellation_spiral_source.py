"""Verify the explicit custom mesh against the pattern editor's spiral recurrence."""
import math


def _ratio(phi, theta, k):
    a = math.cos((phi-(k-1)*theta)/2)
    delta = 2*math.sin(theta/2)*math.sin((phi-k*theta)/2)
    lo, hi = 0., 1.
    for _ in range(64):
        s = (lo+hi)/2
        if s == lo or s == hi:
            break
        if a*(1-s)*(1-s**k) > delta*(s+s**k):
            lo = s
        else:
            hi = s
    return (lo+hi)/2


def _faces(m, k, layers, split):
    for j in range(layers):
        for i in range(m):
            a = j*m+i
            b, d = a+m, (j+k)*m+(i+1)%m
            if split:
                yield [a,b,d]
                yield [b,d+m,d]
            else:
                yield [a,b,d+m,d]
    h = (layers+k)*m
    for i in range(m):
        yield [h+(i+1)%m] + [j*m+i for j in range(layers,layers+k+1)]
    yield [h+(-i)%m for i in range(m)]


def check_spiral_keys(data):
    if set(data) - {'family','vertices','faces','repeatX','repeatY','angle','scale',
                    'customOutput','spiralSource','paper'}:
        raise ValueError('螺旋母网含不支持的参数。')


def validate_spiral(data):
    from tessellate import MAX_VERTICES, MAX_EDGES
    check_spiral_keys(data)
    source = data['spiralSource']
    if (not isinstance(source, dict) or set(source)-{'editedVertices'} != {'arms','shift','layers','turn','subdivide'}
            or any(type(source[key]) is not int for key in ('arms','shift','layers'))
            or type(source['subdivide']) is not bool or type(source['turn']) not in (int,float)):
        raise ValueError('螺旋母网来源参数不完整或类型错误。')
    if (data.get('customOutput') not in ('twist','tiling')
            or any(type(data.get(k)) is not int or data[k]!=1 for k in ('repeatX','repeatY'))
            or any(type(data.get(k)) not in (float,int) for k in ('angle','scale'))):
        raise ValueError('螺旋母网仅支持单份无晶格的统一扭转或母网排布。')
    m, k, layers = source['arms'], source['shift']+1, source['layers']
    split, turn = source['subdivide'], source['turn']
    if not (3 <= m <= 24 and 1 <= k <= 22 and layers >= 1 and 0 < turn < 360/(m*k)):
        raise ValueError('螺旋臂数、错层、层数或步进角超出有效范围。')
    # Check the supplied arrays before iterating over any user-provided count.
    vertices, faces = data.get('vertices'), data.get('faces')
    nv = m*(layers+k+1)
    nf = m*(layers*(2 if split else 1)+1)+1
    if nv > MAX_VERTICES or nv+nf-1 > MAX_EDGES:
        raise ValueError('螺旋母网超过生成结果的顶点或边数安全限制。')
    if (not isinstance(vertices,list) or len(vertices) != nv
            or not isinstance(faces,list) or len(faces) != nf):
        raise ValueError('螺旋母网点面数量与来源参数不一致。')
    phi, theta = math.tau/m, math.radians(turn)
    ratio = _ratio(phi,theta,k)
    if not 0 < ratio < 1 or 2*ratio**(layers+k)*math.sin(phi/2) < 1e-6:
        raise ValueError('螺旋内圈顶点距离过近，请减少层数或调整步进角。')
    edited = source.get('editedVertices', [])
    if ('editedVertices' in source and
            (not isinstance(edited,list) or not 0 < len(edited) <= nv or
             any(type(i) is not int or not 0 <= i < nv for i in edited))):
        raise ValueError('螺旋编辑点列表无效。')
    moved = []
    for index, point in enumerate(vertices):
        j, i = divmod(index,m)
        r, angle = ratio**j, j*theta-i*phi
        if (not isinstance(point,list) or len(point) != 2
                or any(type(x) not in (int,float) or not -10 <= x <= 10 for x in point)):
            raise ValueError('螺旋母网顶点坐标无效。')
        if math.dist(point,(r*math.cos(angle),r*math.sin(angle))) > 1e-10:
            moved.append(index)
    if edited != moved:
        raise ValueError('螺旋母网顶点与递推结果或编辑点列表不一致。')
    if any(face != expected for face, expected in zip(faces, _faces(m,k,layers,split))):
        raise ValueError('螺旋母网面序列与递推或补心不一致。')
    return source.copy()
