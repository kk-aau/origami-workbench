"""Regression checks against the actual bundled COrigami worker."""

from collections import Counter
from copy import deepcopy
from dataclasses import replace
import math
from types import SimpleNamespace
import unittest

import engine
from test_engine import BEND, POSE, cat, drawn_tree, solve, star


def wide_tree():
    tree = star(3, 3, 3)
    tree["edges"][2]["width"] = 2
    return tree


class ContoursTest(unittest.TestCase):
    def check_mapping(self, result):
        base = result["base"]
        self.assertNotIn("contours", base)
        flat = base["file_frames"][0]["vertices_coords"]
        edges = {frozenset(edge): kind for edge, kind in
                 zip(base["edges_vertices"], base["edges_assignment"], strict=True)}
        solved = engine._last_base.solved
        marked = [c for c in solved.creases.creases if c.elevation is not None]
        self.assertGreater(len(marked), 0)
        for (a, b, h), c in zip(result["contours"], marked, strict=True):
            self.assertEqual(edges.pop(frozenset((a, b))), c.fold.name[0])
            self.assertEqual(h * solved.scale_factor, c.elevation)
            for i, point in [(a, c.p1), (b, c.p2)]:
                self.assertLess(math.dist(flat[i], (1 - point.x, 1 - point.y)), 2e-15)

    def test_real_world_frames_and_half_grid_without_a_zero_reference(self):
        for strategy in ("pack", "stack"):
            self.check_mapping(solve(cat(), strategy))
        result = solve(star(1, 1, 1, 1))
        self.assertNotIn("contours", result)
        self.assertTrue(any("半格" in w for w in result["warnings"]))
        self.assertNotIn("contours", solve(star(3, 3, 3), options={"solver.remove_central_crease": True}))

    def test_signed_reference_and_missing_shifts(self):
        plain = solve(star(3, 3, 3))
        self.assertEqual(Counter(h for _, _, h in plain["contours"]), {0: 4, 1: 5})
        self.assertFalse(any("未产生层移" in w for w in plain["warnings"]))
        wide = solve(wide_tree())
        self.assertEqual(wide["base"], plain["base"])
        self.assertEqual(wide["state"], plain["state"])
        self.assertEqual(wide["warnings"][:-1], plain["warnings"])
        self.assertIn("未产生层移", wide["warnings"][-1])
        self.assertEqual(wide, solve(wide_tree(), resume=wide["state"]))
        opts = {"packing.use_level_shifter": True}
        shifted = solve(wide_tree(), options=opts)
        self.check_mapping(shifted)
        self.assertEqual(Counter(h for _, _, h in shifted["contours"]), {-1: 2, 0: 13, 1: 13})
        self.assertFalse(any("未产生层移" in w for w in shifted["warnings"]))
        grid = shifted["base"]["file_bp:gridSize"]
        points = shifted["base"]["vertices_coords"]
        # This fixture folds into a plane with its main axis parallel to Y.
        x0 = next(points[a][0] for a, _, h in shifted["contours"] if h == 0)
        for a, b, h in shifted["contours"]:
            for v in (a, b):
                self.assertAlmostEqual((x0 - points[v][0]) * grid, h, places=9)
        unshifted = solve(wide_tree(), options=opts | {"packing.use_l_shaped_level_shifter": False})
        self.assertEqual(sum("未产生层移" in w for w in unshifted["warnings"]), 1)
        self.assertEqual(wide, solve(wide_tree(), resume=wide["state"]))

    def test_replay_and_shaping_keep_the_base_indices(self):
        tree = drawn_tree()
        first = solve(tree)
        expected = deepcopy(first["contours"])
        first["contours"][0][0] = -1
        opts = dict(resume=first["state"], operations=[POSE, BEND])
        warm = solve(tree, **opts)
        self.assertEqual(warm["contours"], expected)
        self.assertNotIn("contours", warm["shaped"])
        self.check_mapping(warm)
        solve(star(3, 3, 3))
        cold = solve(tree, **opts)
        self.assertEqual(cold["contours"], expected)
        self.check_mapping(cold)

    def test_layout_move_remaps_the_final_mesh(self):
        tree = drawn_tree()
        for node, coords in zip(tree["nodes"], [(7, 3, 2), (8, 9, 4), (-2, 7, -1), (-3, -9, 0)]):
            node.update(zip("xyz", coords))
        tree["edges"][-1]["length"] = 6
        move = dict(first="s0_2", second="s0_1", axis="x", position=6, delta=-1)
        first = solve(tree)
        moved = solve(tree, resume=first["state"], moves=[move])
        self.assertNotEqual(moved["contours"], first["contours"])
        self.check_mapping(moved)
        self.assertEqual(moved, solve(tree, resume=moved["state"], moves=[move]))

    def test_invalid_or_ambiguous_reference_omits_all_lines(self):
        result = solve(star(3, 3, 3))
        solved, base = engine._last_base.solved, result["base"]
        a, b, _ = result["contours"][0]
        for defect in ("duplicate", "near", "missing", "out_of_plane", "edge", "assignment"):
            with self.subTest(defect=defect):
                broken = deepcopy(base)
                xy = broken["file_frames"][0]["vertices_coords"]
                if defect in ("duplicate", "near"):
                    xy.append([xy[a][0] + (math.ulp(1.0) if defect == "near" else 0), xy[a][1]])
                    broken["vertices_coords"].append(broken["vertices_coords"][a])
                elif defect == "missing":
                    xy[a][0] += 1e-7
                elif defect == "out_of_plane":
                    # Translate all endpoints of just one level. The lengths
                    # of its marked edges still match the flat frame.
                    for v in {v for i, j, h in result["contours"] if h == 1 for v in (i, j)}:
                        broken["vertices_coords"][v][2] += 0.01
                else:
                    edge = next(i for i, e in enumerate(broken["edges_vertices"]) if set(e) == {a, b})
                    if defect == "edge":
                        broken["edges_vertices"][edge] = [a, a]
                    else:
                        broken["edges_assignment"][edge] = "B"
                self.assertIsNone(engine._contours(solved, broken))
        marked = [c for c in solved.creases.creases if c.elevation is not None]
        for bad in (math.nan, math.inf, False, 9):
            bad_lines = [*marked[:-1], replace(marked[-1], elevation=bad)]
            changed = replace(solved, creases=SimpleNamespace(creases=bad_lines))
            self.assertIsNone(engine._contours(changed, base))
        self.assertEqual(engine._contours(solved, base), result["contours"])
