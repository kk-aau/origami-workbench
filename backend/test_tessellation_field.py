"""Whole-request regression tests for indexed designs on custom mother meshes."""
from collections import Counter, defaultdict
from copy import deepcopy
import json
import math
import unittest

from tessellate import check_geometry, check_local_conditions, generate
from tessellation_lff import analyze_lff_graph


def request(kind='local', size=2):
    stride = size + 1
    vertices = [[x, y] for y in range(stride) for x in range(stride)]
    faces = [[i, i+1, i+stride+1, i+stride] for i in range(size*stride) if i % stride < size]
    return dict(family='custom', customOutput='field', repeatX=1, repeatY=1,
                vertices=vertices, faces=faces, angle=36 if kind == 'local' else 69.95,
                scale=.3 if kind == 'local' else .5421316843774445,
                design=dict(kind=kind, width=.4, faces=[], edges=[], over='vertical', handed=1))


def spiral():
    # Half-arm turns give a closed form for the radius ratio, independent
    # of the numerical recurrence used to validate the editor's request.
    m, layers = 12, 7
    step = math.pi / m
    ratio = math.cos(step) / (1 + math.sin(step))
    vertices = [[ratio**j * f((j-2*i)*step) for f in (math.cos, math.sin)]
                for j in range(layers+2) for i in range(m)]
    faces = []
    for j in range(layers+1):
        for i in range(m):
            a, b = j*m + i, (j+1)*m + (i+1) % m
            faces.append([a, a+m, b+m, b] if j < layers else [b, a, a+m])
    faces.append([(layers+1)*m + (-i) % m for i in range(m)])
    source = dict(arms=m, layers=layers, shift=0, turn=15, subdivide=False)
    return dict(request('radial'), vertices=vertices, faces=faces, spiralSource=source)


def incidence(faces):
    owners = defaultdict(list)
    for i, face in enumerate(faces):
        for a, b in zip(face, face[1:] + face[:1]):
            owners[tuple(sorted((a, b)))].append(i)
    return owners


class FieldRequestTests(unittest.TestCase):
    def check_response(self, params, counts):
        original = deepcopy(params)
        result = generate(params)
        self.assertEqual(original, params)
        json.dumps(result, allow_nan=False)
        fold, mother, stats = result['fold'], result['mother'], result['stats']
        self.assertIsNone(result['preview'])
        self.assertIsNone(result['dual'])
        self.assertTrue(result['warnings'])
        self.assertEqual(stats['parameters'], original)
        self.assertEqual(stats['tiles'], len(params['faces']))
        self.assertEqual(stats['kind'], 'custom')
        self.assertEqual(stats['foldability'], 'candidate')
        self.assertEqual(stats['checks']['layerOrder']['status'], 'not_checked')
        for key, check in [('geometry', check_geometry), ('local', check_local_conditions),
                           ('lff', analyze_lff_graph)]:
            self.assertEqual(stats['checks'][key]['status'], 'passed')
            self.assertEqual(stats['checks'][key], check(fold))
        self.assertEqual(tuple(stats[k] for k in ('vertices', 'edges', 'faces')), counts)
        self.assertEqual(tuple(len(fold[k]) for k in ('vertices_coords', 'edges_vertices', 'faces_vertices')), counts)
        for key, role in [('mountain', 'M'), ('valley', 'V'), ('boundary', 'B'), ('unassigned', 'U')]:
            self.assertEqual(stats[key+'Edges'], fold['edges_assignment'].count(role))
        self.assertEqual(mother['vertices_coords'], original['vertices'])
        self.assertEqual(mother['faces_vertices'], original['faces'])
        single = len(params['faces']) == 1
        for graph, roles in [(mother, {'B'} if single else {'F', 'B'}), (fold, {'M', 'V', 'B'})]:
            uses = incidence(graph['faces_vertices'])
            edges = [tuple(sorted(e)) for e in graph['edges_vertices']]
            self.assertCountEqual(edges, list(uses))
            self.assertEqual({i for edge in edges for i in edge}, set(range(len(graph['vertices_coords']))))
            self.assertEqual(len(graph['vertices_coords']) - len(edges) + len(graph['faces_vertices']), 1)
            self.assertEqual(len(edges), len(graph['edges_assignment']))
            self.assertEqual(set(graph['edges_assignment']), roles)
            for edge, role in zip(edges, graph['edges_assignment']):
                self.assertEqual(len(uses[edge]), 1 if role == 'B' else 2)
        self.assertEqual(fold['edges_foldAngle'], [{'M': -180, 'V': 180}.get(k) for k in fold['edges_assignment']])

        info = result['source']['design']
        self.assertEqual(result['source']['output'], 'field')
        self.assertEqual(info['kind'], params['design']['kind'])
        self.assertEqual(result['source']['algorithm'], 'mother-mesh/' + info['kind'])
        self.assertEqual(result['source']['version'], 1)
        origins = info['origins']
        self.assertEqual(len(origins), counts[2])
        self.assertIs(type(info['root']), int)
        self.assertIn(info['root'], range(len(origins)))
        self.assertEqual(origins[info['root']][0], 'face' if info['kind'] == 'local' else 'vertex')
        # Bind each CP strip to its actual neighbours. A permutation of
        # unrelated face labels can still pass all index and count checks.
        seams = incidence(params['faces'])
        for adjacent in incidence(fold['faces_vertices']).values():
            if len(adjacent) == 2:
                a, b = sorted(origins[i] for i in adjacent)
                if a[0] == 'cap':
                    self.assertEqual(a, ['cap'])
                    self.assertIn(b[0], ('cap', 'face' if single else 'edge'))
                else:
                    self.assertEqual(a[0], 'edge')
                    edge = tuple(sorted(a[1:]))
                    self.assertIn(edge, seams)
                    self.assertIn(b[0], ('face', 'vertex'))
                    self.assertEqual(len(b), 2)
                    self.assertIn(b[1], seams[edge] if b[0] == 'face' else edge)
        return info

    def test_single_freehand_triangle_has_no_fictitious_shared_edges(self):
        params = dict(request(), vertices=[[0, 0], [1.1, 0], [.15, .8]], faces=[[0, 1, 2]], angle=-42)
        info = self.check_response(params, (9, 15, 7))
        self.assertCountEqual(info['origins'], [['face', 0]] + [['cap']] * 6)
        self.assertEqual(info['actualEdges'], [])
        self.assertAlmostEqual(info['actualFaces'][0]['angle'], -42)

    def test_local_rules_survive_face_reordering_and_edge_reversal(self):
        params = request()
        params['faces'].reverse()
        params['design'].update(faces=[dict(face=0, angle=40)], edges=[dict(a=7, b=4, width=.7)])
        info = self.check_response(params, (16, 24, 9))
        self.assertEqual(len(info['actualFaces']), 4)
        self.assertAlmostEqual(info['actualFaces'][0]['angle'], 40)
        widths = {(e['a'], e['b']): e['width'] for e in info['actualEdges']}
        self.assertEqual(set(widths), {(1, 4), (3, 4), (4, 5), (4, 7)})
        self.assertAlmostEqual(widths[4, 7], .7)
        self.assertCountEqual(info['origins'], [['face', i] for i in range(4)] +
                              [['edge', *e] for e in widths] + [['vertex', 4]])

    def test_grid_anchor_and_band_propagation(self):
        params = request('grid', 4)
        params['design'].update(anchor=7, over='vertical', edges=[dict(a=7, b=2, width=.32)])
        info = self.check_response(params, (100, 180, 81))
        self.assertEqual(info['grid'], dict(rows=4, columns=4))
        self.assertCountEqual(info['crossings'], [
            dict(vertex=i, over='vertical' if i % 2 else 'horizontal')
            for i in (6, 7, 8, 11, 12, 13, 16, 17, 18)])
        edges = incidence(params['faces'])
        self.assertCountEqual(info['actualEdges'], [
            dict(a=a, b=b, width=.32 if a % 5 == b % 5 == 2 else .4) for a, b in edges])
        self.assertCountEqual(info['origins'], [['face', i] for i in range(16)] +
                              [['edge', *e] for e in edges] + [['vertex', i] for i in range(25)])

    def test_radial_preserves_full_recurrence_and_marks_closure(self):
        params = spiral()
        params['design']['handed'] = -1
        info = self.check_response(params, (312, 600, 289))
        self.assertEqual(Counter(o[0] for o in info['origins']), dict(face=60, edge=132, vertex=60, cap=37))
        self.assertCountEqual([o[1] for o in info['origins'] if o[0] == 'face'], range(12, 72))
        self.assertEqual(len(info['actualFaces']), 97)
        for i, actual in enumerate(info['actualFaces']):
            if 12 <= i < 72:
                self.assertAlmostEqual(actual['angle'], (-1)**(i//12+1)*params['angle'])
                self.assertAlmostEqual(actual['scale'], params['scale'])
            else:
                self.assertIsNone(actual)

    def reject(self, params):
        with self.assertRaisesRegex(ValueError, r'[一-鿿]'):
            generate(params)

    def test_no_nesting_wrappers_or_client_certificates(self):
        params = request()
        for family in ('flagstone', 'primal-dual'):
            with self.subTest(family=family):
                self.reject(dict(family=family, motherParams=params))
        for extra in [
            dict(motherParams=dict(family='periodic')),
            dict(paper=dict(shape='square', fit='extend', margin=.1)),
            dict(paper=dict(shape='square', fit='inscribed', margin=.1)),
            dict(pruneBoundary=[[0, 0], [2, 0], [2, 2], [0, 2]]),
            dict(postRotation='primal'), dict(parameterization='gamma-alpha', gamma=1),
            dict(lattice=[[2, 0], [0, 2]]), dict(tileTwists=[]), dict(stationaryFace=0),
            dict(dualTargets=[[0, 1], [1, 0]]), dict(checks={'geometry': {'status': 'passed'}}),
            dict(source={'design': {'root': 0}}), dict(repeatX=2), dict(repeatY=True),
            dict(repeatX=1.0), dict(repeatY='1'), dict(design=[]), dict(design=None),
        ]:
            with self.subTest(extra=extra):
                self.reject(dict(params, **extra))
        for key in params:
            with self.subTest(missing=key):
                self.reject({k: v for k, v in params.items() if k != key})

    def test_rule_schema_and_numeric_domains(self):
        params = request()
        design = params['design']
        for key in design:
            with self.subTest(missing=key):
                self.reject(dict(params, design={k: v for k, v in design.items() if k != key}))
        for extra in [
            dict(kind='woven'), dict(kind=[]), dict(handed=True), dict(handed=1.0), dict(handed=0),
            dict(over='left'), dict(over={}), dict(width='0.4'), dict(width=.05), dict(width=.91),
            dict(faces={}), dict(edges=None), dict(origins=[['face', 0]]), dict(root=0),
            dict(faces=[dict(face=0, angle=40)]*5), dict(edges=[dict(a=1, b=4, width=.7)]*17),
            dict(faces=[None]), dict(faces=[dict(face=1)]), dict(faces=[dict(face=1, angle=40, width=.5)]),
            dict(edges=[[]]), dict(edges=[dict(a=1, b=4)]), dict(edges=[dict(a=1, b=4, width=.7, locked=True)]),
        ]:
            with self.subTest(extra=extra):
                self.reject(dict(params, design=dict(design, **extra)))
        for name, bad in [('angle', (True, '36', math.nan, -81, 81, 10**400)),
                          ('scale', (False, None, math.inf, .09, .86))]:
            for value in bad:
                with self.subTest(name=name, value=value):
                    self.reject(dict(params, **{name: value}))
                    self.reject(dict(params, design=dict(design, faces=[{'face': 0, name: value}])))
        for width in (0, -1, 10.01, True, '.7', math.nan):
            with self.subTest(width=width):
                self.reject(dict(params, design=dict(design, edges=[dict(a=1, b=4, width=width)])))

    def test_stale_duplicate_and_incompatible_rules(self):
        invalid = {
            'local': [
                dict(anchor=4), dict(faces=[dict(face=0, angle=40), dict(face=0, scale=.3)]),
                *[dict(faces=[dict(face=f, scale=.3)]) for f in (-1, 4, False, 1.0, '0')],
                *[dict(edges=[dict(a=a, b=b, width=.7)])
                  for a, b in [(0, 1), (0, 4), (1, 1), (1, 9), (True, 4), (1, 4.0)]],
                dict(edges=[dict(a=1, b=4, width=.7), dict(a=4, b=1, width=.7)]),
                dict(faces=[dict(face=0, angle=36, scale=.3), dict(face=1, angle=36, scale=.4)]),
            ],
            'grid': [
                *[dict(anchor=i) for i in (0, 1, 9, 4.0, True, None)],
                dict(faces=[dict(face=1, angle=60)]), dict(edges=[dict(a=1, b=4, width=.05)]),
                dict(edges=[dict(a=1, b=4, width=.3), dict(a=4, b=1, width=.3)]),
                dict(edges=[dict(a=1, b=4, width=.3), dict(a=4, b=7, width=.4)]),
            ],
            'radial': [dict(anchor=13), dict(faces=[dict(face=12, angle=61)]),
                       dict(edges=[dict(a=12, b=24, width=.3)])],
        }
        for kind, cases in invalid.items():
            params = spiral() if kind == 'radial' else request(kind)
            for extra in cases:
                with self.subTest(kind=kind, extra=extra):
                    self.reject(dict(params, design=dict(params['design'], **extra)))

    def test_mother_must_be_one_oriented_disk(self):
        params = request()
        for ring in ([0, 3, 4, 1], [0, 1, 1, 3], [0, 1, 4, 9], [False, 1, 4, 3], [0, 4, 1, 3]):
            with self.subTest(ring=ring):
                self.reject(dict(params, faces=[ring] + params['faces'][1:]))
        self.reject(dict(params, faces=params['faces'] + [params['faces'][0]]))
        self.reject(dict(params, vertices=params['vertices'] + [[3, 3]]))
        for point in ([0, 1], [math.nan, 1], [True, 1], [1], [11, 0]):
            with self.subTest(point=point):
                self.reject(dict(params, vertices=[point] + params['vertices'][1:]))
        hole = request(size=3)
        hole['faces'].pop(4)
        self.reject(hole)
        self.reject(dict(params, vertices=[[0, 0], [1, 0], [0, 1], [2, 0], [3, 0], [2, 1]],
                         faces=[[0, 1, 2], [3, 4, 5]]))
        self.reject(dict(params, vertices=[[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]],
                         faces=[[0, 1, 2], [0, 3, 4]]))
        self.reject(request(size=9))  # 100 freehand vertices exceed the non-spiral limit.

    def test_radial_requires_matching_source_topology_and_coordinates(self):
        self.reject(request('radial'))
        params = spiral()
        source = params['spiralSource']
        self.reject(dict(params, design=request('grid')['design']))
        for extra in [dict(arms=11), dict(turn=14), dict(subdivide=0), dict(editedVertices=[0]),
                      dict(layers=True), dict(verified=True)]:
            with self.subTest(extra=extra):
                self.reject(dict(params, spiralSource=dict(source, **extra)))
        self.reject(dict(params, faces=params['faces'][::-1]))
        self.reject(dict(params, angle=59.99))
        self.reject(dict(params, scale=.651))
        self.reject(dict(params, spiralSource=dict(source, layers=10**40)))
        tiny = deepcopy(params)
        tiny['vertices'][0][0] -= 5e-10
        tiny['spiralSource']['editedVertices'] = [0]
        self.reject(tiny)
        params['vertices'][0][0] -= .001
        self.reject(params)
        # A declared edit legitimizes a hand-edited mother, but cannot turn
        # it back into the exact geometric progression needed for this weave.
        self.reject(dict(params, spiralSource=dict(source, editedVertices=[0])))

    def test_declared_edits_belong_to_local_not_radial(self):
        params = spiral()
        # A similarity preserves every kite and defeats geometry-only checks.
        # The editor explicitly records this as a hand-edited source.
        params['vertices'] = [[.95*x, .95*y] for x, y in params['vertices']]
        params['spiralSource']['editedVertices'] = list(range(len(params['vertices'])))
        local = dict(params, angle=36, scale=.3, design=request()['design'])
        result = generate(local)
        self.assertEqual(result['mother']['vertices_coords'], params['vertices'])
        self.assertEqual(result['stats']['parameters'], local)
        self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')
        self.reject(params)

    def test_legacy_modes_do_not_consume_or_emit_design_rules(self):
        params = request()
        design = params.pop('design')
        params.pop('customOutput')
        legacy = generate(params)
        self.assertEqual(legacy['fold'], generate(dict(params, customOutput='twist'))['fold'])
        for old in (params, dict(params, customOutput='tiling'),
                    dict(family='woven', rows=2, columns=2, width=.4)):
            with self.subTest(mode=old.get('customOutput', old['family'])):
                result = generate(old)
                self.assertNotIn('design', result['source'])
                self.assertNotIn('design', result['stats']['parameters'])
                self.assertNotEqual(result['source'].get('output'), 'field')
                self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')
                self.reject(dict(old, design=design))


if __name__ == '__main__':
    unittest.main()
