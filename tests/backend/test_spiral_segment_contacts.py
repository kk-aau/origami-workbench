"""Regression for short nonincident CP edges on a larger sheet."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from tessellate import check_geometry, generate
from test_pattern_spiral_source import spiral


def check(points, scale=1., edges=((0, 1), (2, 3))):
    # A remote boundary edge fixes the global span at two units.
    coords = [*points, (-1., -1.), (1., -1.)]
    return check_geometry(dict(vertices_coords=[[scale*x, scale*y] for x,y in coords],
                               edges_vertices=[*edges, (4, 5)]))


class SegmentContactTests(unittest.TestCase):
    def test_short_edges_clear_at_multiple_scales(self):
        # CP edges 466 and 493, 8 arms, 13 layers. Their boxes overlap,
        # but both endpoints of AB lie strictly on the same side of CD.
        a, b, c, d = [(-.0116902191248, -.0038172429701),
                      (-.0081842123245, .0000482152086),
                      (-.0092443850053, .0019505026223),
                      (-.0081695722065, .000042970891)]
        for point in (a, b):
            cross = (d[0]-c[0])*(point[1]-c[1]) - (d[1]-c[1])*(point[0]-c[0])
            self.assertLess(cross/math.dist(c,d), -1e-5)
        for scale in (1e-5, 1., 1e5):
            for points in ((a,b,c,d), (c,d,a,b)):
                with self.subTest(scale=scale, first=points[0]):
                    result = check(points,scale)
                    self.assertEqual(result['status'], 'passed')
                    self.assertEqual(result['crossingCount'], 0)

    def test_real_contacts(self):
        for name, c, d in (
                ('cross', (.001,-.001), (.001,.001)),
                ('overlap', (.001,0.), (.003,0.)),
                ('coincident', (.002,0.), (0.,0.)),
                ('endpoint', (.002,0.), (.003,.001)),
                ('tee', (.001,0.), (.001,.001)),
                ('within linear tolerance', (.001,1e-8), (.001,.001))):
            for scale in (1e-5, 1., 1e5):
                with self.subTest(name=name, scale=scale):
                    result = check([(0.,0.), (.002,0.), c, d], scale)
                    self.assertEqual(result['status'], 'failed')
                    self.assertEqual(result['crossingPairs'], [[0,1]])

    def test_duplicate_and_zero_length(self):
        result = check([(0.,0.), (.002,0.), (.003,0.), (.003,0.)],
                       edges=((0,1), (1,0), (2,3)))
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(result['duplicateEdges'], [1])
        self.assertEqual(result['zeroLengthEdges'], [2])

    def test_inscribed_octagon_from_217_faces(self):
        mother = spiral(8, 13, 16.32494993689524)
        self.assertEqual(len(mother['faces']), 217)
        result = generate(dict(family='primal-dual', tiling='square', rings=1,
                               angle=36, scale=.3, motherParams=mother,
                               paper=dict(shape='regular',margin=.1,fit='inscribed',sides=8)))
        self.assertEqual(result['stats']['kind'], 'inscribed-tessellation-paper')
        self.assertEqual(len(result['mother']['faces_vertices']), 217)
        self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')
        self.assertEqual(check_geometry(result['fold'])['status'], 'passed')


if __name__ == '__main__':
    unittest.main()
