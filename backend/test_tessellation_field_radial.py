"""Kite weave regression against the independently drawn practice FOLDs."""
import cmath
from collections import Counter
import json
import math
from pathlib import Path
import random
import unittest

from tessellate import check_geometry, check_local_conditions
from tessellation_field_radial import construct
from tessellation_lff import analyze_lff_graph


def mother(arms=12, layers=7, scale=.5421316843774445, angle=69.95, handed=1):
    step = math.pi / arms
    ratio = math.cos(step) / (1 + math.sin(step))
    points = [cmath.rect(ratio**j, step*(j - 2*a))
              for j in range(layers+2) for a in range(arms)]

    def v(j, a):
        return j * arms + a % arms

    cells = [[v(j,a), v(j+1,a), v(j+2,a+1), v(j+1,a+1)]
             for j in range(layers) for a in range(arms)]
    cells += [[v(layers+1,a+1), v(layers,a), v(layers+1,a)] for a in range(arms)]
    cells.append([v(layers+1,-a) for a in range(arms)])
    return dict(family='custom', customOutput='field', repeatX=1, repeatY=1,
                vertices=[[z.real, z.imag] for z in points], faces=cells,
                angle=angle, scale=scale,
                spiralSource=dict(arms=arms, layers=layers, shift=0,
                                  turn=180/arms, subdivide=False),
                design=dict(kind='radial', handed=handed, width=.4, edges=[], faces=[], over='vertical'))


def typed_edges(g, ids):
    return {tuple(sorted((ids[a], ids[b]))): k for (a,b), k in
            zip(g['edges_vertices'], g['edges_assignment'])}


def labeled_faces(g, info, ids):
    return {frozenset(ids[v] for v in f): origin
            for f, origin in zip(g['faces_vertices'], info['origins'])}


class RadialWeaveTests(unittest.TestCase):
    def match(self, g, expected, transform, tol):
        points = [complex(*p) for p in expected['vertices_coords']]
        perm = []
        errors = []
        for x, y in g['vertices_coords']:
            p = transform(complex(x,y))
            j = min(range(len(points)), key=lambda i: abs(points[i]-p))
            perm.append(j)
            errors.append(abs(points[j]-p))
        self.assertEqual(sorted(perm), list(range(len(points))))
        self.assertLess(max(errors), tol)
        self.assertDictEqual(typed_edges(g, perm), typed_edges(expected, range(len(points))))
        return perm, errors

    def test_practice_cp_typed_endpoints_and_cap(self):
        directory = Path(__file__).resolve().parents[1] / 'docs' / '镶嵌练习' / '自己设计CP'
        for label, scale in [('C1', .5421316843774445), ('C2', .65), ('C3', .4)]:
            with self.subTest(label=label):
                ref = json.loads(next(directory.glob(label + '-*.fold')).read_text(encoding='utf8'))
                g, info = construct(mother(scale=scale))
                self.assertEqual(tuple(len(g[key]) for key in
                                       ('vertices_coords','edges_vertices','faces_vertices')), (312, 600, 289))
                factor = 75 / max(abs(x) for p in g['vertices_coords'] for x in p)
                _, errors = self.match(g, ref, lambda z: 75+75j+factor*z, .025)
                # Only the three free closure points per arm use the new
                # independent hub rule. Every recurrent endpoint must coincide.
                self.assertGreaterEqual(sum(d < 1e-7 for d in errors), 276)
                self.assertEqual(check_geometry(g)['status'], 'passed')
                self.assertEqual(check_local_conditions(g)['status'], 'passed')
                self.assertEqual(analyze_lff_graph(g, geometry_status='passed')['status'], 'passed')
                self.assertEqual(Counter(o[0] for o in info['origins']),
                                 dict(face=60, edge=132, vertex=60, cap=37))
                first = g['faces_vertices'][info['root']]
                self.assertEqual(info['origins'][info['root']][0], 'vertex')
                self.assertEqual(g['edges_assignment'][0], 'B')
                a, b = g['edges_vertices'][0]
                self.assertEqual(first[(first.index(a) + 1) % len(first)], b)
                self.assertCountEqual([v for kind, *v in info['origins'] if kind == 'face'],
                                      [[i] for i in range(12, 72)])

    def test_reindexed_similarity_preserves_every_face_origin(self):
        data = mother(10, 6)
        original, source = construct(data)
        rng = random.Random(131)
        indices = list(range(len(data['vertices'])))
        faces = list(range(len(data['faces'])))
        rng.shuffle(indices)
        rng.shuffle(faces)
        rotation = cmath.rect(2.7, .12)
        points = [rotation * complex(*data['vertices'][i]) + 2-1j for i in indices]
        data['vertices'] = [[p.real, p.imag] for p in points]
        data['faces'] = [[indices.index(v) for v in data['faces'][i][1:] + data['faces'][i][:1]]
                         for i in faces]
        data.pop('spiralSource')
        changed, info = construct(data)
        perm, _ = self.match(changed, original, lambda z: z * abs(rotation) / rotation, 1e-10)
        before = labeled_faces(original, source, range(len(perm)))
        after = labeled_faces(changed, info, perm)
        self.assertEqual(before.keys(), after.keys())
        for f, (kind, *ids) in after.items():
            mapped = faces if kind == 'face' else indices
            self.assertEqual([kind, *sorted(mapped[i] for i in ids)], before[f])
        for j, i in enumerate(faces):
            self.assertEqual(source['actualFaces'][i], info['actualFaces'][j])

    def test_handedness_and_variable_parameters(self):
        regular, _ = construct(mother())
        inverse, _ = construct(mother(handed=-1))
        self.match(regular, inverse, lambda z: z.conjugate(), 1e-10)
        for m, n, angle in [(10, 7, 69.95), (12, 3, 66), (12, 7, 72), (14, 6, 72)]:
            with self.subTest(m=m, n=n, angle=angle):
                g, info = construct(mother(m, n, angle=angle))
                self.assertNotEqual(g['vertices_coords'], regular['vertices_coords'])
                self.assertEqual(len(g['vertices_coords']), (4*n-2)*m)
                self.assertEqual(len(g['edges_vertices']), (8*n-6)*m)
                self.assertLess(check_local_conditions(g)['maxKawasakiErrorDeg'], 1e-8)
                for i, item in enumerate(info['actualFaces']):
                    row = i // m
                    if 1 <= row <= n-2:
                        self.assertEqual(item, dict(angle=(-1)**row * angle, scale=.5421316843774445))
                    else:
                        self.assertIsNone(item)

    def test_reject_deformed_mother_wrong_seam_and_unavailable_hub(self):
        params = mother()
        params['vertices'][24][0] += .01
        params['spiralSource']['editedVertices'] = [24]
        with self.assertRaisesRegex(ValueError, '母点 25'):
            construct(params)
        params = mother()
        params['faces'][15][1] += 1
        with self.assertRaisesRegex(ValueError, '母面 16'):
            construct(params)
        for key, value in [('subdivide', True), ('shift', 1), ('turn', 14)]:
            params = mother()
            params['spiralSource'][key] = value
            with self.assertRaisesRegex(ValueError, '步进角'):
                construct(params)
        with self.assertRaisesRegex(ValueError, '至少需要'):
            construct(mother(layers=2))
        with self.assertRaisesRegex(ValueError, '闭合|收口'):
            construct(mother(arms=12, angle=60, scale=.65))


if __name__ == '__main__':
    unittest.main()

