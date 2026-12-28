"""Check the actual custom Shrink-Rotate output before the UI flat solver."""
import math
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend'))
from tessellate import generate
from tessellation_flat_embedding import flat_face_embedding
from tessellation_patterns import canonical_fold


def split_spiral(angle=36, scale=.3):
    # Six arms, 30-degree step and three layers. Split each cell across BD.
    def point(arm, level):
        return 6 * level + arm % 6

    vertices = []
    for level in range(5):
        radius = (1 / math.sqrt(3)) ** level
        for arm in range(6):
            theta = level * math.pi / 6 - arm * math.pi / 3
            vertices.append([radius * math.cos(theta), radius * math.sin(theta)])
    faces = []
    for level in range(3):
        for arm in range(6):
            a, b = point(arm, level), point(arm, level + 1)
            c, d = point(arm + 1, level + 2), point(arm + 1, level + 1)
            faces.extend([[a, b, d], [b, c, d]])
    for arm in range(6):
        faces.append([point(arm + 1, 4), point(arm, 3), point(arm, 4)])
    faces.append([point(-arm, 4) for arm in range(6)])
    return dict(family='custom', customOutput='twist', vertices=vertices,
                faces=faces, angle=angle, scale=scale)


class PatternShortEdgeTests(unittest.TestCase):
    def test_ordinary_custom_keeps_ten_place_serialization(self):
        result = generate(dict(family='custom', vertices=[[0, 0], [1, 0], [1.25, 1], [.25, 1]],
                               faces=[[0, 1, 2, 3]], lattice=[[1, 0], [.25, 1]],
                               repeatX=2, repeatY=2, angle=36, scale=.3))
        self.assertEqual(result['fold'], canonical_fold(result['fold']))
        self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')

    def test_short_edges_close_without_reordering_or_changing_assignments(self):
        params = split_spiral()
        result = generate(params)
        fold = result['fold']
        checks = result['stats']['checks']
        for name in ('geometry', 'local', 'lff'):
            self.assertEqual(checks[name]['status'], 'passed')
        self.assertEqual(checks['layerOrder']['status'], 'not_checked')
        self.assertEqual((len(fold['vertices_coords']), len(fold['edges_vertices']),
                          len(fold['faces_vertices'])), (132, 252, 121))
        historical = canonical_fold(fold)
        for key in ('edges_vertices', 'edges_assignment', 'edges_foldAngle', 'faces_vertices'):
            self.assertEqual(fold[key], historical[key])
        with self.assertRaisesRegex(ValueError, '共享顶点闭合'):
            flat_face_embedding(historical)
        positions, residual = flat_face_embedding(fold)
        self.assertEqual(len(positions), 132)
        self.assertLess(residual, 1e-7)
        reversed_faces = [face[::-1] for face in params['faces']]
        self.assertEqual(generate(dict(params, faces=reversed_faces))['fold'], fold)

    def test_double_rounding_does_not_change_preview_keys(self):
        params = split_spiral(30, .4)
        result = generate(params)
        angle = math.radians(params['angle'])
        c, s = params['scale'] * math.cos(angle), params['scale'] * math.sin(angle)
        exact = [[cx + x*c - y*s, cy + y*c + x*s]
                 for cx, cy, x, y in result['preview']['vertices']]
        self.assertTrue(any(round(round(x, 13), 10) != round(x, 10)
                            for point in exact for x in point))
        coords = result['fold']['vertices_coords']
        self.assertEqual(len(coords), len(exact))
        for actual, expected in zip(coords, exact):
            self.assertEqual([round(v, 10) for v in actual], [round(v, 10) for v in expected])
            self.assertLess(math.dist(actual, expected), 1e-13)
        self.assertLess(flat_face_embedding(result['fold'])[1], 1e-7)

    def test_crossing_geometry_is_still_rejected(self):
        checks = generate(split_spiral(70, .8))['stats']['checks']
        self.assertEqual(checks['geometry']['status'], 'failed')
        self.assertGreater(checks['geometry']['crossingCount'], 0)


if __name__ == '__main__':
    unittest.main()
