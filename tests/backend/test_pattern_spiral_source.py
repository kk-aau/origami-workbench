"""Spiral source verification at the real custom mesh boundary."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
from tessellate import generate, validate_request
from tessellation_advanced import build_mother
from tessellation_flat_embedding import flat_face_embedding


def spiral(m=8, layers=6, turn=20, split=True):
    # Closed-form root for zero shift, independent of the production bisection.
    phi, theta = math.tau / m, math.radians(turn)
    a = math.cos(phi / 2 - theta) / math.cos(phi / 2)
    s = 1 / (a + math.sqrt(a*a - 1))
    vertices = [[s**j * f(theta*j - phi*i) for f in (math.cos, math.sin)]
                for j in range(layers+2) for i in range(m)]
    faces = []
    for j in range(layers):
        for i in range(m):
            a = j*m+i
            b, d = a+m, (j+1)*m+(i+1)%m
            faces.extend([[a,b,d],[b,d+m,d]] if split else [[a,b,d+m,d]])
    h = (layers+1)*m
    faces.extend([[h+(i+1)%m,h-m+i,h+i] for i in range(m)])
    faces.append([h+(-i)%m for i in range(m)])
    return dict(family='custom', customOutput='tiling', vertices=vertices, faces=faces,
                repeatX=1, repeatY=1, angle=36, scale=.3,
                spiralSource=dict(arms=m, shift=0, layers=layers, turn=turn, subdivide=split))


class SpiralSourceTests(unittest.TestCase):
    def test_generate(self):
        for p, n in ((spiral(),105), (spiral(12,11,13),277), (spiral(12,9,13,False),121)):
            with self.subTest(n=n):
                self.assertEqual(len(generate(p)['fold']['faces_vertices']), n)

    def test_twist_closure(self):
        for p in (spiral(), spiral(12,11,13)):
            result = generate(dict(p, customOutput='twist', angle=36, scale=.3))
            self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')
            self.assertLess(flat_face_embedding(result['fold'])[1], 1e-7)

    def test_resource_preflight(self):
        for layers, split in ((374,False), (250,True)):
            p = spiral()
            p['spiralSource'].update(layers=layers, subdivide=split)
            with self.assertRaisesRegex(ValueError,'安全限制'):
                validate_request(p)

    def test_nested(self):
        for family in ('flagstone','primal-dual'):
            p = validate_request(dict(family=family,tiling='square',motherParams=spiral(12,11,13)))
            self.assertEqual(len(build_mother(p)[0]['faces_vertices']),277)

    def test_free_vertices_require_a_complete_edit_list_and_preserve_topology(self):
        p = spiral()
        p['vertices'][0][0] -= .002
        p['vertices'][2][1] += .001
        for indices in ([],[0],[0,0,2],[2,0],[0,1,2],[-1,0,2],[0,2,64],[False,2]):
            with self.subTest(indices=indices), self.assertRaises(ValueError):
                validate_request({**p,'spiralSource':dict(p['spiralSource'],editedVertices=indices)})
        p['spiralSource']['editedVertices']=[0,2]
        result=generate(p)
        self.assertEqual(len(result['fold']['faces_vertices']),105)
        self.assertNotIn('verifiedRotationOrder',result['source'])
        with self.assertRaises(ValueError):
            validate_request(dict(p,faces=p['faces'][::-1]))

    def test_invalid(self):
        for change in (dict(arms=True),dict(layers=10**30),dict(shift=1),dict(turn=21),
                       dict(turn=float('nan')),dict(subdivide=1),dict(extra=True)):
            p = spiral()
            p['spiralSource'].update(change)
            with self.assertRaises(ValueError):
                validate_request(p)
        p = spiral()
        for missing in ('repeatX','repeatY','customOutput','angle','scale'):
            with self.assertRaises(ValueError):
                validate_request({k:v for k,v in p.items() if k!=missing})
        for change in (dict(repeatX=2),dict(repeatY=True),dict(lattice=[[1,0],[0,1]]),dict(customOutput='tile-twists'),
                       dict(pruneBoundary=[[0,0],[1,0],[1,1],[0,1]]),
                       dict(dualTargets=[[0,0],[1,1]]),
                       dict(faces=p['faces'][::-1]),dict(vertices=[[.99,0]]+p['vertices'][1:])):
            with self.assertRaises(ValueError):
                validate_request({**p, **change})
        del p['spiralSource']
        with self.assertRaisesRegex(ValueError,'96'):
            validate_request(p)


if __name__ == '__main__':
    unittest.main()
