"""Rotation orbits of a generated spiral. The drawing itself is never snapped."""
import math


def automatic_spiral(params):
    """Only an authenticated recurrence may override directed custom input."""
    if params.get('family') not in ('custom', 'primal-dual'):
        return None
    mother = params.get('motherParams', params)
    return (mother.get('spiralSource') if mother.get('family') == 'custom'
            and not mother.get('spiralSource',{}).get('editedVertices')
            and not any(params.get(k) for k in ('dualTargets', 'dualEdgeFlips', 'pruneBoundary')) else None)


def rotation_edges(fold, order):
    """Match vertices by a bijective one-step rotation and verify edge incidence.

    Halfedges are recreated during assembly, so neither input indices nor
    edge enumeration can be used as an angular direction. Reject ambiguous
    matches instead of merging geometric vertices to make the check pass.
    """
    import numpy as np
    from scipy.spatial import cKDTree
    edges = fold['edges_vertices']
    assignments = fold['edges_assignment']
    coords = np.asarray(fold['vertices_coords'], dtype=float)
    if len(coords) < 3 or not np.isfinite(coords).all():
        raise ValueError('螺旋折痕顶点无效，无法确认旋转对称。')
    centered = coords - coords.mean(axis=0)
    angle = math.tau / order
    c, s = math.cos(angle), math.sin(angle)
    distance, candidates = cKDTree(centered).query(centered @ np.array([[c,s],[-s,c]]), k=2)
    perm = candidates[:,0]
    span = float(np.ptp(coords, axis=0).max())
    if (not span or len(set(perm)) != len(coords) or
            np.any(distance[:,0] > span * 1e-7) or np.any(distance[:,0]*2 >= distance[:,1])):
        raise ValueError('螺旋折痕旋转后顶点无法一一对应，请检查内圈间距与几何参数。')
    walked = np.arange(len(coords))
    for _ in range(order):
        walked = perm[walked]
    if not np.array_equal(walked, np.arange(len(coords))):
        raise ValueError('螺旋折痕顶点旋转一周未能闭合。')
    ids = {tuple(sorted(edge)):i for i,edge in enumerate(edges)}
    if len(ids) != len(edges):
        raise ValueError('螺旋折痕存在重复边，无法确定旋转对应关系。')
    rotated = []
    for i,(a,b) in enumerate(edges):
        j = ids.get(tuple(sorted((perm[a],perm[b]))))
        if j is None or (assignments[i]=='B') != (assignments[j]=='B'):
            raise ValueError('螺旋折痕旋转后缺少对应边或纸边不一致。')
        rotated.append(j)
    return rotated


def matches_rotation(fold, rotated):
    kinds = fold['edges_assignment']
    angles = fold.get('edges_foldAngle')
    return all(kinds[i] == kinds[j] and (angles is None or angles[i] == angles[j])
               for i,j in enumerate(rotated))
