"""Source numbering survives face orientation changes and instance selection."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
from tessellate import generate
from tessellation_meshes import custom_mesh
from tessellation_tile_patch import construct_tile_patch


class PatternTileDiagnostics(unittest.TestCase):
    def setUp(self):
        self.vertices = [[x/2, y/2] for y in range(3) for x in range(3)]
        self.faces = [[0,1,4,3], [1,2,5,4], [3,4,7,6], [4,5,8,7]]
        self.options = [dict(width=.2, offset=0, tilt=t, centralTypes=[mv]*4)
                        for t, mv in zip((70,110,110,70), 'MVVM')]
        self.request = dict(family='custom', vertices=self.vertices, faces=self.faces,
                            repeatX=1, repeatY=1, customOutput='tile-twists',
                            tileTwists=self.options)

    def test_offset_and_restore(self):
        self.vertices[4][0] = .51
        with self.assertRaisesRegex(ValueError, '^源面 1：该多边形和褶参数不满足局部平折角度条件。$'):
            generate(self.request)
        self.vertices[4][0] = .5
        result = generate(self.request)
        self.assertEqual(result['stats']['checks']['local']['status'], 'passed')
        self.assertEqual(result['stats']['checks']['geometry']['status'], 'passed')
        self.assertEqual(set(result['fold']['zhezhi_face_tile_source']), set(range(4)))

    def test_selected_repeated_instance_is_source_three(self):
        self.vertices[4][0] = .51
        mother = custom_mesh(self.vertices, self.faces, 2, 1)
        for key in ('faces_vertices', 'zhezhi_custom_face_index'):
            mother[key] = [mother[key][6]]
        with self.assertRaisesRegex(ValueError, '^源面 3：该多边形和褶参数不满足局部平折角度条件。$'):
            construct_tile_patch(mother, self.options, self.vertices, self.faces)

    def test_mismatch_uses_input_edge_numbers(self):
        self.options[1]['width'] = .3
        for face, edge in (([1,2,5,4],4), ([1,4,5,2],1), ([5,4,1,2],2)):
            self.faces[1] = face
            with self.subTest(face=face), self.assertRaisesRegex(
                    ValueError, f'^源面 1、2（分别为第 2、{edge} 边）：逐块扭转的接缝错位或折痕相交'):
                generate(self.request)

    def test_legacy_without_source_map_preserves_message(self):
        self.vertices[4][0] = .51
        mother = custom_mesh(self.vertices, self.faces)
        del mother['zhezhi_custom_face_index']
        with self.assertRaisesRegex(ValueError, '^该多边形和褶参数不满足局部平折角度条件。$'):
            construct_tile_patch(mother, self.options, self.vertices, self.faces)

