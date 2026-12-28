"""Regression checks for the mother-grid plain weave construction."""

from collections import Counter
import json
import math
from pathlib import Path
import random
import unittest

from tessellate import check_geometry, check_local_conditions
from tessellation_field_grid import construct
from tessellation_lff import analyze_lff_graph


def grid(xs=range(5), ys=range(5), **rules):
    n = len(xs)
    return {
        'vertices': [[x, y] for y in ys for x in xs],
        'faces': [[i+n*j+k for k in (0, 1, n+1, n)]
                  for j in range(len(ys)-1) for i in range(n-1)],
        'design': {'kind': 'grid', 'width': .4, 'edges': [], 'over': 'vertical', **rules},
    }


def segments(fold):
    """Normalize using one uniform scale, keeping directions and aspect ratio."""
    points = fold['vertices_coords']
    x0, y0 = map(min, zip(*points))
    scale = max(p[0] for p in points) - x0
    keys = [(round((x-x0)/scale, 9), round((y-y0)/scale, 9)) for x, y in points]
    return Counter((*sorted([keys[a], keys[b]]), role)
                   for (a, b), role in zip(fold['edges_vertices'], fold['edges_assignment']))


class GridWeaveTest(unittest.TestCase):
    def checked(self, params):
        fold, info = construct(params)
        self.assertEqual(check_geometry(fold)['status'], 'passed')
        self.assertEqual(check_local_conditions(fold)['status'], 'passed')
        self.assertEqual(analyze_lff_graph(fold)['status'], 'passed')
        origins = info['origins']
        self.assertEqual(len(origins), len(fold['faces_vertices']))
        edges = {tuple(sorted((a, b))) for face in params['faces']
                 for a, b in zip(face, face[1:] + face[:1])}
        self.assertCountEqual([(e['a'], e['b']) for e in info['actualEdges']], edges)
        self.assertCountEqual(origins,
                              [['face', i] for i in range(len(params['faces']))] +
                              [['edge', a, b] for a, b in edges] +
                              [['vertex', i] for i in range(len(params['vertices']))])
        self.assertEqual(origins[info['root']][0], 'vertex')
        # Every crease has two adjacent faces except for the paper perimeter.
        uses = Counter(tuple(sorted((a, b))) for face in fold['faces_vertices']
                       for a, b in zip(face, face[1:] + face[:1]))
        self.assertEqual(uses, {tuple(sorted(edge)): 1 if role == 'B' else 2
                                for edge, role in zip(fold['edges_vertices'], fold['edges_assignment'])})
        return fold, info

    def test_reference_assignments_and_geometry(self):
        directory = Path(__file__).resolve().parents[1] / 'docs/镶嵌练习/自己设计CP'
        for n, group in [(2, 'A'), (4, 'B')]:
            for case in range(1, 5):
                with self.subTest(group=group, case=case):
                    params = grid(range(n+1), range(n+1),
                                  width=.4 if case <= 2 else .2,
                                  over='vertical' if case % 2 else 'horizontal')
                    fold, info = self.checked(params)
                    reference = next(directory.glob(f'{group}{case}-*.fold'))
                    self.assertEqual(segments(fold), segments(json.loads(reference.read_text('utf-8-sig'))))
                    self.assertEqual(info['grid'], {'rows': n, 'columns': n})
                    self.assertEqual(info['origins'][info['root']], ['vertex', 0])
                    self.assertEqual(len(fold['vertices_coords']), (2*n+2)**2)
                    self.assertEqual(len(fold['faces_vertices']), (2*n+1)**2)
                    self.assertEqual(len(fold['edges_vertices']), 2*(2*n+2)*(2*n+1))

    def test_anchor_changes_geometry_and_propagates(self):
        fold, info = self.checked(grid(anchor=7))
        self.assertEqual(segments(fold), segments(construct(grid(over='horizontal'))[0]))
        self.assertNotEqual(segments(fold), segments(construct(grid())[0]))
        self.assertEqual({c['vertex']: c['over'] for c in info['crossings']},
                         {i+5*j: 'vertical' if (i+j) % 2 else 'horizontal'
                          for i in range(1, 4) for j in range(1, 4)})

    def test_distinct_bands_on_nonuniform_grid(self):
        params = grid([0, 2, 6, 9], [0, 3, 6, 11, 14],
                      edges=[dict(a=5, b=1, width=.19), dict(a=8, b=9, width=.73),
                             dict(a=3, b=7, width=.51)])
        fold, info = self.checked(params)
        self.assertEqual(info['grid'], {'rows': 4, 'columns': 3})
        for e in info['actualEdges']:
            a, b = e['a'], e['b']
            w = {1: .19, 3: .51}.get(a % 4, .4) if b-a == 4 else (.73 if a//4 == 2 else .4)
            self.assertEqual(e['width'], w)
        for c in info['crossings']:
            v = c['vertex']
            idx = info['origins'].index(['vertex', v])
            points = [fold['vertices_coords'][i] for i in fold['faces_vertices'][idx]]
            x, y = [max(vals) - min(vals) for vals in zip(*points)]
            if c['over'] == 'vertical':
                self.assertAlmostEqual(x, 2*(.19 if v % 4 == 1 else .4))
                self.assertLess(x, y)
            else:
                self.assertAlmostEqual(y, 2*(.73 if v//4 == 2 else .4))
                self.assertLess(y, x)

    def test_rotation_scale_translation_and_reindexing(self):
        params = grid([1, 2, 4, 8], [0, 1, 2])
        baseline, before = self.checked(params)
        rng = random.Random(47)
        order = list(range(len(params['vertices'])))
        rng.shuffle(order)
        remap = {v: i for i, v in enumerate(order)}
        offset = 31-2j
        factor = complex(math.cos(.61), math.sin(.61)) * 7.3
        points = [offset + factor*complex(*params['vertices'][v]) for v in order]
        params['vertices'] = [[p.real, p.imag] for p in points]
        params['faces'] = [[remap[i] for i in face[2:]+face[:2]] for face in reversed(params['faces'])]
        fold, after = self.checked(params)
        for key in ('edges_vertices', 'edges_assignment', 'faces_vertices'):
            self.assertEqual(fold[key], baseline[key])
        for p, q in zip(fold['vertices_coords'], baseline['vertices_coords']):
            self.assertLess(abs(complex(*p)-offset-factor*complex(*q)), 1e-10)
        for old, new in zip(before['origins'], after['origins']):
            if old[0] == 'face':
                self.assertEqual(new, ['face', len(params['faces'])-1-old[1]])
            else:
                self.assertEqual(new, [old[0], *sorted(remap[v] for v in old[1:])])

    def test_invalid_geometry_and_conflicting_constraints(self):
        for key, mutate in [
            ('对齐', lambda p: p['vertices'][6].__setitem__(1, 1.01)),
            ('四个', lambda p: p['faces'][0].pop()),
            ('重复', lambda p: p['faces'].append(p['faces'][1])),
            ('缺格', lambda p: p['faces'].pop(6)),
            ('重合', lambda p: p['vertices'].append([0, 0])),
            ('顺次', lambda p: p['faces'][2].reverse()),
        ]:
            params = grid()
            mutate(params)
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key):
                construct(params)
        for params, key in [
            (grid(range(2)), '两行两列'),
            (grid(anchor=0), '母点 1'),
            (grid(edges=[dict(a=1, b=3, width=.4)]), '母边 2–4'),
            (grid(edges=[dict(a=1, b=6, width=.2), dict(a=11, b=6, width=.6)]), '宽度冲突'),
            (grid(width=.05), '带宽'),
        ]:
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key):
                construct(params)
