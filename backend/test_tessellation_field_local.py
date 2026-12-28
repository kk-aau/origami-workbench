"""Independent face/strip measurements and reflection checks for local twist."""
import json
import math
import unittest

import numpy as np
from tessellate import check_geometry, check_local_conditions
from tessellation_lff import analyze_lff_graph
from tessellation_flat_embedding import flat_face_embedding
from tessellation_patterns import regular_patch
from tessellation_field_local import construct


def request(kind='square', rows=3, columns=3, jitter=False):
    mesh = regular_patch(kind, rows, columns)
    v = np.asarray(mesh['vertices_coords'], dtype=float)
    if jitter:
        v += np.random.default_rng(1987).normal(0, .035, v.shape)
    return dict(family='custom', customOutput='field', repeatX=1, repeatY=1,
                vertices=v.tolist(), faces=[f[::-1] for f in mesh['faces_vertices']],
                angle=36., scale=.3, design=dict(kind='local', width=.4, faces=[],
                                               edges=[], handed=1, over='vertical'))


class LocalFieldTests(unittest.TestCase):
    def verify(self, params):
        fold, info = construct(params)
        json.dumps([fold, info], allow_nan=False)
        self.assertEqual(check_geometry(fold)['status'], 'passed')
        self.assertIn(check_local_conditions(fold)['status'], ('passed', 'not_applicable'))
        self.assertIn(analyze_lff_graph(fold)['status'], ('passed', 'not_applicable'))
        self.assertEqual(info['kind'], 'local')
        self.assertEqual(info['origins'][info['root']][0], 'face')
        cp = np.asarray(fold['vertices_coords'])
        self.assertLess(flat_face_embedding(fold, info['root'])[1], 1e-8*np.ptp(cp, axis=0).max())
        self.assertEqual(len(fold['faces_vertices']), len(info['origins']))
        source = np.asarray(params['vertices'])
        # Verify similarity from *all* original corners, independent of the
        # gauge and of the explicit folded-form equations in the generator.
        corners = {}
        for poly, origin in zip(fold['faces_vertices'], info['origins']):
            ring = cp[poly]-cp[poly].mean(axis=0)
            self.assertGreater(sum(x*t-y*s for (x, y), (s, t) in zip(ring, np.roll(ring, -1, axis=0))), 0)
            if origin[0] != 'face':
                continue
            f = origin[1]
            actual = info['actualFaces'][f]
            coords = source[params['faces'][f]]
            t = math.radians(actual['angle'])
            r = np.array([[math.cos(t), math.sin(t)], [-math.sin(t), math.cos(t)]])
            expected = (coords-coords.mean(axis=0))@r*actual['scale']
            # A FOLD ring may start at any corner and use either orientation.
            options = [np.roll(ids, k) for ids in (poly, poly[::-1]) for k in range(len(poly))]
            ids = min(options, key=lambda x: np.linalg.norm(cp[x]-cp[x].mean(axis=0)-expected))
            np.testing.assert_allclose(cp[ids]-cp[ids].mean(axis=0), expected, atol=1e-9)
            for p, vertex in zip(params['faces'][f], ids):
                corners[f, p] = cp[vertex]
        self.assertEqual(len(corners), sum(map(len, params['faces'])))
        for rule in params['design']['faces']:
            for key in ('angle', 'scale'):
                if key in rule:
                    self.assertAlmostEqual(info['actualFaces'][rule['face']][key], rule[key], places=8)
        widths = {}
        for edge in info['actualEdges']:
            p, q = edge['a'], edge['b']
            f, g = [i for i, face in enumerate(params['faces']) if p in face and q in face]
            gap = sum(corners[f, v]-corners[g, v] for v in (p, q)) / 2
            ratio = np.linalg.norm(gap)/np.linalg.norm(source[p]-source[q])
            self.assertAlmostEqual(ratio, edge['width'], places=9)
            widths[tuple(sorted((p, q)))] = ratio
        for edge in params['design']['edges']:
            self.assertAlmostEqual(widths[tuple(sorted((edge['a'], edge['b'])))], edge['width'], places=8)
        return info

    def test_global_and_single_face(self):
        for n in (1, 2, 3):
            for angle in (-36, .1, 36, 80):
                p = request(rows=n, columns=n)
                p.update(angle=angle, scale=.34)
                info = self.verify(p)
                for face in info['actualFaces']:
                    self.assertAlmostEqual(face['angle'], angle)
                    self.assertAlmostEqual(face['scale'], .34)
                self.assertEqual(len(info['actualEdges']), 2*n*(n-1))

    def test_single_sketch_and_one_seam(self):
        p = request(rows=1, columns=1)
        p.update(vertices=[[0, 0], [1, 0], [1.6, 1.3]], faces=[[0, 1, 2]])
        p['design']['faces'] = [dict(face=0, angle=-10, scale=.6)]
        info = self.verify(p)
        self.assertEqual(info['origins'].count(['cap']), 6)
        p = request(rows=1, columns=2)
        for width in (.01, .4, 1.2, 10.):
            p['design']['edges'] = [dict(a=2, b=1, width=width)]
            info = self.verify(p)
            self.assertCountEqual(info['origins'], [['face', 0], ['face', 1], ['edge', 1, 2]])

    def test_pinned_handle_range(self):
        p = request()
        for angle in (-80, -36, 0, 36, 70, 80):
            p['design']['faces'] = [dict(face=4, angle=angle)]
            self.verify(p)
        for scale in (.1, .3, .85):
            p['design']['faces'] = [dict(face=4, scale=scale)]
            self.verify(p)

    def test_origin_and_mountain_valley_independent_of_face_order(self):
        p = request()
        def signature():
            fold, info = construct(p)
            xy = [tuple(np.round(v, 9)) for v in fold['vertices_coords']]
            return {tuple(sorted((xy[i], xy[j]))): k
                    for (i, j), k in zip(fold['edges_vertices'], fold['edges_assignment'])}
        reference = signature()
        p['faces'] = [face[1:]+face[:1] for face in p['faces'][::-1]]
        self.assertEqual(signature(), reference)

    def test_local_and_shared_width(self):
        for kind in ('square', 'triangle', 'hexagon'):
            for jitter in (True, False):
                with self.subTest(kind=kind, jitter=jitter):
                    p = request(kind, jitter=jitter)
                    p['design']['faces'] = [dict(face=0, angle=40)]
                    a, b = sorted(set(p['faces'][0]) & set(p['faces'][1]))
                    p['design']['edges'] = [dict(a=b, b=a, width=.7)]
                    self.verify(p)

    def test_angle_scale_and_alternating(self):
        for rules in ([dict(face=1, angle=41, scale=.42)],
                      [dict(face=0, angle=20), dict(face=1, scale=.2)],
                      [dict(face=0, angle=30, scale=.4), dict(face=1, scale=.2)],
                      [dict(face=0, angle=30, scale=.6), dict(face=1, angle=75)],
                      [dict(face=f, angle=(-1)**f*36, scale=.3) for f in range(9)],
                      [dict(face=f, angle=42) for f in range(9)]):
            p = request()
            p['design']['faces'] = rules
            self.verify(p)
        p['design']['faces'] = [dict(face=f, angle=(-1)**f*36) for f in range(9)]
        for face in self.verify(p)['actualFaces']:
            self.assertAlmostEqual(face['scale'], p['scale'])

    def test_conflicts_are_not_silently_dropped(self):
        p = request()
        p['design']['edges'] = [dict(a=0, b=1, width=.4)]
        with self.assertRaisesRegex(ValueError, '母边'):
            construct(p)
        p['design'].update(edges=[], faces=[dict(face=0, angle=36, scale=.3),
                                            dict(face=1, angle=36, scale=.4)])
        with self.assertRaisesRegex(ValueError, '母面'):
            construct(p)
        p = request(rows=2, columns=2)
        p['design'].update(edges=[dict(a=1, b=2, width=.1), dict(a=2, b=6, width=.8)],
                           faces=[dict(face=f, angle=36) for f in range(4)])
        with self.assertRaisesRegex(ValueError, '母边 2–3.*母边 3–7'):
            construct(p)
        p = request()
        p['design']['edges'] = [dict(a=1, b=2, width=1e-13)]
        with self.assertRaisesRegex(ValueError, '母边 2–3'):
            construct(p)
        p = request()
        p['angle'] = 0.
        with self.assertRaisesRegex(ValueError, '接近 0°'):
            construct(p)
        p = request(rows=1, columns=1)
        p['vertices'][2] = [.25, .25]
        with self.assertRaisesRegex(ValueError, '母面 1.*凸面'):
            construct(p)


if __name__ == '__main__':
    unittest.main()
