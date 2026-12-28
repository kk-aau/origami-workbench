"""Verify whole rotation orbits of real spiral CPs before and after clipping."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
from tessellate import generate


def spiral_request(m, dual=False, split=True):
    phi = math.tau / m
    theta = phi - math.atan2(math.sin(phi), 2 - math.cos(phi))
    ratio = 1 / math.hypot(math.sin(phi), 2 - math.cos(phi))
    vertices = [[ratio**j * math.cos(j*theta - i*phi), ratio**j * math.sin(j*theta - i*phi)]
                for j in range(5) for i in range(m)]
    faces = []
    for j in range(3):
        for i in range(m):
            a, d = j*m + i, (j+1)*m + (i+1)%m
            if split:
                faces.extend([[a, a+m, d], [a+m, d+m, d]])
            else:
                faces.append([a, a+m, d+m, d])
    faces.extend([[4*m+(i+1)%m, 3*m+i, 4*m+i] for i in range(m)])
    faces.append([4*m+(-i)%m for i in range(m)])
    mother = dict(family='custom', vertices=vertices, faces=faces,repeatX=1,repeatY=1,angle=36,scale=.3,
                  spiralSource=dict(arms=m, shift=0, layers=3,
                                    turn=math.degrees(theta), subdivide=split))
    if dual:
        return dict(family='primal-dual', tiling='square', rings=1, angle=36, scale=.3,
                    motherParams=dict(mother, customOutput='tiling'))
    return dict(mother, customOutput='twist', angle=36, scale=.3)


class SpiralPaperSymmetryTests(unittest.TestCase):
    def assert_rotation(self, fold, order):
        points = [complex(x, y) for x, y in fold['vertices_coords']]
        center = sum(points) / len(points)
        rotation = complex(math.cos(math.tau/order), math.sin(math.tau/order))
        image = []
        for p in points:
            target = center + rotation*(p-center)
            matches = [i for i, q in enumerate(points) if abs(target-q) < 1e-7]
            self.assertEqual(len(matches), 1)
            image.append(matches[0])
        self.assertEqual(len(set(image)), len(points))
        edges = {tuple(sorted(pair)): (kind, angle) for pair, kind, angle in
                 zip(fold['edges_vertices'], fold['edges_assignment'], fold['edges_foldAngle'])}
        self.assertEqual(len(edges), len(fold['edges_vertices']))
        for (a, b), assignment in edges.items():
            self.assertEqual(edges[tuple(sorted((image[a], image[b])))], assignment)

    def test_original_and_matching_regular_paper(self):
        for m in (5, 7, 8):
            for dual in (False, True):
                with self.subTest(arms=m, dual=dual):
                    request = spiral_request(m, dual)
                    original = generate(request)['fold']
                    self.assert_rotation(original, m)
                    paper = dict(shape='regular', sides=m, margin=.1, fit='inscribed')
                    actual = generate(dict(request, paper=paper))
                    self.assertEqual(actual['source']['verifiedRotationOrder'],m)
                    clipped = actual['fold']
                    self.assertLess(len(clipped['edges_vertices']), len(original['edges_vertices']))
                    self.assert_rotation(clipped, m)

    def test_only_common_rotations_survive(self):
        for shape, order in [(dict(shape='rectangle', aspect=1.5), 2),
                             (dict(shape='square'), 4), (dict(shape='regular', sides=6), 2)]:
            with self.subTest(shape=shape):
                request = spiral_request(8)
                request['paper'] = dict(shape, margin=.1, fit='inscribed')
                result = generate(request)
                self.assertEqual(result['source']['verifiedRotationOrder'],order)
                self.assert_rotation(result['fold'], order)

    def test_odd_spiral_respects_nearer_half_extent(self):
        request = spiral_request(11, split=False)
        original = generate(request)['fold']['vertices_coords']
        request['paper'] = dict(shape='regular', sides=11, margin=.1, fit='inscribed')
        result = generate(request)
        self.assert_rotation(result['fold'], 11)
        for axis, paper in zip(zip(*original), zip(*result['source']['paperPolygon'])):
            center = math.fsum(axis)/len(axis)
            limit = .8 * min(center-min(axis), max(axis)-center)
            self.assertLessEqual(max(abs(x-center) for x in paper), limit+1e-7)

    def test_coprime_rectangle_centers_and_unmarked_custom_compatibility(self):
        # Five arms and a rectangle have no nontrivial common rotation.
        # Test their shared center directly, without demanding a half turn.
        request = spiral_request(5)
        paper = dict(shape='rectangle', aspect=1.5, margin=.1, fit='inscribed')
        for marked in (True, False):
            if not marked:
                del request['spiralSource']
            coords = generate(request)['fold']['vertices_coords']
            clipped = generate(dict(request, paper=paper))
            self.assertNotIn('verifiedRotationOrder',clipped['source'])
            target = clipped['source']['paperPolygon']
            for axis, clipped in zip(zip(*coords), zip(*target)):
                mean = math.fsum(axis)/len(axis)
                bbox = (min(axis)+max(axis))/2
                self.assertAlmostEqual(math.fsum(clipped)/len(clipped),
                                       mean if marked else bbox, delta=1e-7)

    def test_shifted_cells_solve_in_whole_rotation_orbits(self):
        # For this one-layer offset the plain BFS is rotational but violates
        # a local minimum-angle condition. Relabelling single edges can break
        # rotational equivalence even when the local test then passes.
        arms=8
        theta=math.pi/16
        s=.8190732374740057
        vertices=[[s**j * f(theta*j-math.tau*i/arms) for f in (math.cos,math.sin)]
                  for j in range(5) for i in range(arms)]
        faces=[]
        for j in range(2):
            for i in range(arms):
                a=j*arms+i
                b=a+arms
                d=(j+2)*arms+(i+1)%arms
                faces.extend([[a,b,d],[b,d+arms,d]])
        faces.extend([[32+(i+1)%8,16+i,24+i,32+i] for i in range(arms)])
        faces.append([32+(-i)%arms for i in range(arms)])
        mother=dict(family='custom',customOutput='tiling',vertices=vertices,faces=faces,
                    repeatX=1,repeatY=1,angle=36,scale=.3,
                    spiralSource=dict(arms=8,layers=2,shift=1,turn=11.25,subdivide=True))
        for request in [dict(mother,customOutput='twist'),
                        dict(family='primal-dual',motherParams=mother,tiling='square',rings=1,angle=36,scale=.3)]:
            result=generate(request)
            self.assertEqual(result['stats']['checks']['lff']['status'],'passed')
            self.assertEqual(result['source']['verifiedRotationOrder'],8)
            self.assert_rotation(result['fold'],8)

    def test_detaching_does_not_reimpose_symmetry_on_an_edited_vertex(self):
        request=spiral_request(8,dual=True)
        mother=request['motherParams']
        mother['vertices'][0][0]-=.0001
        mother['spiralSource']['editedVertices']=[0]
        result=generate(request)
        self.assertNotIn('verifiedRotationOrder',result['source'])
        self.assertEqual(result['stats']['checks']['geometry']['status'],'passed')
