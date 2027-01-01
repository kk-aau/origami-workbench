"""Exercise editable seams with the same bp_pipeline as the offline worker."""

import unittest

import bp_pipeline as bp
from bp_pipeline import export

import engine
import layout


def tree():
    points = [(7, 3, 2), (8, 9, 4), (-2, 7, -1), (-3, -9, 0)]
    return dict(nodes=[dict(id=i, name=str(i), x=x, y=y, z=z)
                       for i, (x, y, z) in enumerate(points)],
                edges=[dict(n1=0, n2=i, length=n, width=1)
                       for i, n in enumerate((3, 3, 6), 1)],
                root=0, nextId=4)


MOVE = dict(first="s0_2", second="s0_1", axis="x", position=6, delta=-1)


def screen_rects(fold):
    # Same transformation as readMesh.
    grid = fold["file_bp:gridSize"]
    return {stick: [x, grid-y-h, w, h]
            for i in set(fold["faces_bp:region"])
            for region in [fold["file_bp:regions"][i]]
            for stick in region["sticks"]
            for x, y, w, h in region["rects"]}


class LayoutTest(unittest.TestCase):
    def test_drag_changes_cp_and_replays_shaping_on_the_same_material(self):
        request = dict(tree=tree(), strategy="pack", operations=[])
        before = engine.run(request, lambda *_: None)
        seam = dict(first="s0_2", second="s0_1", axis="x", position=6,
                    start=6, end=9, min=3, max=6)
        self.assertEqual(before["seams"], [seam])
        self.assertEqual(screen_rects(before["base"])["s0_1"], [6, 6, 3, 3])
        op = dict(id="b", kind="bend", target="s0_1", at=.25, angle=45, enabled=True)
        after = engine.run(dict(request, moves=[MOVE], resume=before["state"], operations=[op]),
                           lambda *_: None)
        self.assertTrue(after["global"])
        self.assertEqual(after["seams"], [dict(seam, position=5)])
        expected = dict(s0_1=[5, 6, 4, 3], s0_2=[0, 6, 5, 3], s0_3=[0, 0, 9, 6])
        self.assertEqual(screen_rects(after["base"]), expected)
        self.assertEqual(screen_rects(after["shaped"]), expected)
        self.assertTrue(any(after["shaped"]["edges_bp:shaping"]))
        self.assertNotEqual(after["base"]["vertices_coords"], after["shaped"]["vertices_coords"])
        for result, count in ((before, 21), (after, 25)):
            self.assertEqual(sum(a in ("M", "V") for a in result["base"]["edges_assignment"]), count)
        # One more grid step passes geometric validation and solve_best, but
        # no face is assigned to s0_2. Never substitute an automatic layout.
        with self.assertRaisesRegex(ValueError, "s0_2"):
            engine.run(dict(request, moves=[dict(MOVE, delta=-2)], resume=before["state"]),
                       lambda *_: None)

    def test_replay_checks_placement_and_rejects_untrusted_fields(self):
        packed = engine._pack(bp.prepare(engine._figure(tree())), "pack", [])
        original = layout.seams(packed)
        self.assertIs(layout.apply_moves(packed, []), packed)
        back = layout.apply_moves(packed, [MOVE, dict(MOVE, position=5, delta=1)])
        self.assertEqual(layout.seams(back), original)
        for moves in (None, {}, [None], [MOVE, MOVE], [dict(MOVE, extra=True)],
                      [dict(MOVE, axis="y")], [dict(MOVE, first="s0_1", second="s0_2")],
                      [dict(MOVE, second="s9_13")], [dict(MOVE, position=6.0)],
                      *([dict(MOVE, delta=x)] for x in (False, True, 0, -1.0, -4, 1, "1"))):
            with self.subTest(moves=moves), self.assertRaises(ValueError):
                layout.apply_moves(packed, moves)
        self.assertEqual(layout.seams(packed), original)

    def test_y_drag_with_merged_chain_uses_original_leaf_key(self):
        t = tree()
        t["nodes"].append(dict(id=4, name="转折", x=7.5, y=6, z=3))
        t["edges"][0].update(n2=4, length=2)
        t["edges"].append(dict(n1=4, n2=1, length=1, width=1))
        t["nextId"] = 5
        packed, errors, _ = export.validate_packing(bp.prepare(engine._figure(t)), 9, [
            dict(id="n1", x=0, y=9, width=0, height=0),
            dict(id="n2", x=0, y=0, width=0, height=3),
            dict(id="n3", x=9, y=0, width=0, height=9),
        ])
        self.assertFalse(errors)
        moved = layout.apply_moves(packed, [dict(MOVE, second="s1_4", axis="y")])
        self.assertEqual(layout.seams(moved), [
            dict(first="s0_2", second="s1_4", axis="y", position=5, start=6, end=9, min=3, max=6),
        ])
        result = bp.solve_best(moved, config=engine._config(True))
        warnings = []
        rects = screen_rects(engine._fold(result, moved, warnings))
        self.assertFalse(warnings)
        self.assertEqual(rects["s0_4"], rects["s1_4"])
        self.assertEqual(rects["s1_4"], [6, 5, 3, 4])
        self.assertEqual(rects["s0_2"], [6, 0, 3, 5])

    def test_straight_river_and_opposite_bank_stay_fixed(self):
        t = tree()
        t["nodes"].extend([dict(id=4, name="4", x=3, y=-4, z=3),
                           dict(id=5, name="5", x=5, y=-6, z=0)])
        t["nextId"] = 6
        t["edges"][2]["length"] = 3
        t["edges"].extend(dict(n1=3, n2=i, length=3, width=1) for i in (4, 5))
        packed, errors, _ = export.validate_packing(bp.prepare(engine._figure(t)), 9, [
            dict(id="n1", x=0, y=9, width=0, height=0),
            dict(id="n2", x=6, y=9, width=3, height=0),
            dict(id="n4", x=0, y=0, width=0, height=0),
            dict(id="n5", x=6, y=0, width=3, height=0),
        ], [dict(id="s0_3", stick="s0_3", width=3, rects=[dict(x=0, y=3, width=9, height=3)])])
        self.assertFalse(errors)
        moved = layout.apply_moves(packed, [MOVE])
        self.assertEqual(moved.rivers, packed.rivers)
        self.assertEqual(moved.flaps["s3_4"], packed.flaps["s3_4"])
        self.assertEqual(moved.flaps["s3_5"], packed.flaps["s3_5"])
        self.assertEqual({s["first"]: s["position"] for s in layout.seams(moved)},
                         {"s0_2": 5, "s3_5": 6})


if __name__ == "__main__":
    unittest.main()
