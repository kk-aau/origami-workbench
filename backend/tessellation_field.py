"""Typed, indexed design rules on a single already-expanded mother mesh.

Only the editor owns author IDs. This endpoint checks geometry and indices a
second time before running a construction. Output indices remain attached to
the original input order, independent of the drawing order used for folding.
"""
from collections import defaultdict

from tessellation_advanced import number, validate_advanced
from tessellation_patterns import make_fold


def _index(value, limit, label):
    if type(value) is not int or not 0 <= value < limit:
        raise ValueError(f'{label}已失效，请重新选取或清除对应规则。')
    return value


def _edge_owners(faces):
    owners = defaultdict(list)
    for fi, face in enumerate(faces):
        for a, b in zip(face, face[1:] + face[:1]):
            owners[min(a, b), max(a, b)].append((fi, a, b))
    return owners


def _mother(vertices, faces):
    from tessellate import check_geometry
    owners = _edge_owners(faces)
    neighbors = [set() for _ in faces]
    rim = defaultdict(int)
    for f, ring in enumerate(faces):
        points = [vertices[i] for i in ring]
        xy = points[0]
        twice = sum((u[0]-xy[0])*(v[1]-xy[1])-(v[0]-xy[0])*(u[1]-xy[1])
                    for u, v in zip(points[1:], points[2:]))
        if twice <= 0:
            raise ValueError(f'母面 {f+1} 的方向错误或面积退化，请重新识别面。')
    for (a, b), pair in owners.items():
        if len(pair) == 1:
            rim[a] += 1
            rim[b] += 1
        elif len(pair) == 2 and pair[0][1] == pair[1][2]:
            u, v = pair[0][0], pair[1][0]
            neighbors[u].add(v)
            neighbors[v].add(u)
        else:
            raise ValueError(f'母边 {a+1}–{b+1} 出现重叠或多面重复，请检查相邻面。')
    if not rim or any(v != 2 for v in rim.values()) or len(vertices)-len(owners)+len(faces) != 1:
        raise ValueError('母网边界不完整。请补齐孔洞或拆分仅在角点接触的面。')
    seen, queue = {0}, [0]
    while queue:
        for v in neighbors[queue.pop()] - seen:
            seen.add(v)
            queue.append(v)
    if len(seen) != len(faces):
        raise ValueError('母面应通过整条共边连通，请检查分离的拼块。')
    # A seam must be a single segment in the same topology on both sides.
    graph = make_fold(vertices, [list(pair) for pair in owners],
                      ['B' if len(fs) == 1 else 'F' for fs in owners.values()], faces)
    check = check_geometry(graph)
    if check['status'] != 'passed':
        raise ValueError('母网含自交、重叠或退化边，请修复草图后重新识别面。')
    return graph, owners, rim


def validate_field(data):
    fields = {'family', 'customOutput', 'repeatX', 'repeatY', 'vertices', 'faces', 'angle', 'scale', 'design'}
    if (set(data) - {'spiralSource'} != fields or data['family'] != 'custom' or data['customOutput'] != 'field'
            or any(type(data[key]) is not int or data[key] != 1 for key in ('repeatX','repeatY'))):
        raise ValueError('局部折法只使用已展开的一份母网和原纸边，请检查参数。')
    rule = data['design']
    required = {'kind', 'width', 'faces', 'edges', 'over', 'handed'}
    if not isinstance(rule,dict) or set(rule)-{'anchor'} != required:
        raise ValueError('局部折法的规则不完整或包含额外字段。')
    kind = rule['kind']
    if kind not in ('local', 'grid', 'radial'):
        raise ValueError('未知的局部折法。')
    if kind == 'radial' and 'spiralSource' not in data:
        raise ValueError('风筝编织需要递推母网。请选择螺旋，关闭三角细分，使用半臂步进角。')
    if kind == 'grid' and 'spiralSource' in data:
        raise ValueError('方格编织需要正交母网。螺旋请使用风筝编织。')
    if (type(rule['handed']) is not int or rule['handed'] not in (-1,1)
            or rule['over'] not in ('vertical','horizontal')):
        raise ValueError('穿压方向或旋向无效。')
    if not isinstance(rule['faces'],list) or not isinstance(rule['edges'],list):
        raise ValueError('局部面与边的设置应为列表。')
    if ((kind != 'local' and rule['faces']) or (kind == 'radial' and rule['edges'])
            or (kind != 'grid' and 'anchor' in rule)):
        raise ValueError('存在不适用于当前折法的局部设置。')
    # Reuse the checked custom-mesh contract, including its independent
    # recurrence, edit-list and size checks. The editor supplied its own
    # rotation; do not send it through the old tiling's legacy angle bounds.
    base = {k:v for k,v in data.items() if k != 'design'}
    base.update(customOutput='tiling', angle=36, scale=.3)
    checked = validate_advanced(base)
    if kind == 'radial' and checked['spiralSource'].get('editedVertices'):
        raise ValueError('递推母网已经编辑。请恢复规则风筝网或改用局部扭转。')
    vertices, faces = checked['vertices'], checked['faces']
    if len(rule['faces']) > len(faces) or len(rule['edges']) > sum(map(len,faces)):
        raise ValueError('局部规则数量超过实际面或边的数量。')
    _, owners, rim = _mother(vertices, faces)
    if kind == 'local':
        angle = number(data, 'angle', None, -80, 80)
        scale = number(data, 'scale', None, .1, .85)
    else:
        angle = number(data, 'angle', None, 60, 78)
        scale = number(data, 'scale', None, .4, .65)
    def width(item):
        result = number(item, 'width', None, 0, .9)
        if result <= .05:
            raise ValueError('编织带宽须大于 0.05。')
        return result
    spec = dict(kind=kind, width=width(rule), over=rule['over'], handed=rule['handed'], faces=[], edges=[])
    if 'anchor' in rule:
        p = _index(rule['anchor'], len(vertices), '穿压点')
        if p in rim or sum(p in edge for edge in owners) != 4:
            raise ValueError(f'母点 {p+1} 不是四面共用的内部交点。')
        spec['anchor'] = p
    used = set()
    for item in rule['faces']:
        if (not isinstance(item,dict) or 'face' not in item or len(item) < 2
                or set(item) - {'face','angle','scale'}):
            raise ValueError('局部面设置需指定角度或缩放。')
        f = _index(item['face'],len(faces),'母面')
        if f in used:
            raise ValueError(f'母面 {f+1} 存在重复的局部设置。')
        used.add(f)
        entry = {'face': f}
        if 'angle' in item:
            entry['angle'] = number(item,'angle',None,-80,80)
        if 'scale' in item:
            entry['scale'] = number(item,'scale',None,.1,.85)
        spec['faces'].append(entry)
    used.clear()
    for item in rule['edges']:
        if not isinstance(item,dict) or set(item) != {'a','b','width'}:
            raise ValueError('局部宽度需要一条有效的母边。')
        a,b = (_index(item[key], len(vertices), '母边端点') for key in ('a','b'))
        e = (min(a,b), max(a,b))
        if e in used or e not in owners or (kind == 'local' and len(owners[e]) != 2):
            raise ValueError(f'母边 {a+1}–{b+1} 重复、不存在或无法设置共边宽度。')
        used.add(e)
        w = width(item) if kind == 'grid' else number(item,'width',None,0,10)
        if w <= 0:
            raise ValueError('共边的褶宽比必须为正。')
        spec['edges'].append(dict(a=a,b=b,width=w))
    return dict(checked, customOutput='field', angle=angle, scale=scale, design=spec)


def construct_field(params):
    kind = params['design']['kind']
    if kind == 'grid':
        from tessellation_field_grid import construct
    elif kind == 'radial':
        from tessellation_field_radial import construct
    elif kind == 'local':
        from tessellation_field_local import construct
    else:
        raise ValueError('未知折法，无法生成。')
    fold, info = construct(params)
    if (info.get('kind') != kind or type(info.get('root')) is not int or
            not 0 <= info['root'] < len(fold['faces_vertices']) or
            len(info.get('origins',[])) != len(fold['faces_vertices'])):
        raise ValueError('构造的来源标识与生成面不一致，停止采用。')
    mother, _, _ = _mother(params['vertices'], params['faces'])
    source = dict(name='折纸工坊', license='GPL-3.0-only', algorithm='mother-mesh/'+kind,
                  version=1, output='field', design=info)
    return fold, mother, None, len(params['faces']), source
