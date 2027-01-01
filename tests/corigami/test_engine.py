"""Run with the same pinned bp_pipeline and Python environment as worker.js."""

import copy
import json
import math
from types import SimpleNamespace
import unittest

from bp_pipeline.stick_figures.examples.example_trees import CAT_SIMPLE

import engine


def star(*lengths):
    points = [(100, 100), (100, 10), (10, 180), (190, 180), (220, 40)]
    return {
        "nodes": [dict(id=i, name=str(i), x=x, y=y, z=0)
                  for i, (x, y) in enumerate(points[:len(lengths) + 1], 1)],
        "edges": [dict(n1=1, n2=i, length=length, width=1)
                  for i, length in enumerate(lengths, 2)],
        "root": 1, "nextId": len(lengths) + 2,
    }


def cat():
    # Project the actual upstream example, including the depth of its trunk.
    points = {CAT_SIMPLE[CAT_SIMPLE.root].start: (0, 0, 0)}
    edges = []
    for stick in CAT_SIMPLE.children:
        x, y, z = points[stick.start]
        dx, dy, dz = stick.get_coords(stick.start)
        points[stick.end] = x - dx, y - dz, z + dy
        keys = list(points)
        edges.append(dict(n1=keys.index(stick.start), n2=keys.index(stick.end),
                          length=stick.length, width=stick.width))
    return dict(nodes=[dict(id=i, name=name, x=x, y=y, z=z)
                       for i, (name, (x, y, z)) in enumerate(points.items())],
                edges=edges, root=0, nextId=len(points))


def solve(tree, strategy="auto", **kwargs):
    payload = dict(tree=tree, strategy=strategy, operations=[]) | kwargs
    result = engine.run(payload, lambda *_: None)
    return json.loads(json.dumps(result, allow_nan=False))


def drawn_tree():
    # Actual canvas coordinates. All three azimuths collapse to ±90°,
    # although these three sticks form a fork rather than a single axis.
    coords = [(0, 0.28150197155070755), (-8.091471891583138, -3.4992777122641514),
              (8.669434284714034, -2.7991334159419226), (0.5779623931308963, 4.7624267578125)]
    return dict(nodes=[dict(id=i, name="", x=x, y=y, z=0) for i, (x, y) in enumerate(coords)],
                edges=[dict(n1=0, n2=i, length=3, width=1) for i in (1, 2, 3)],
                root=0, nextId=4)


POSE = dict(id="p", kind="pose", target="", at=0, angle=0, enabled=True)
BEND = dict(id="b", kind="bend", target="s0_2", at=0.25, angle=45, enabled=True)


class EngineTest(unittest.TestCase):
    def check_base(self, tree, result):
        self.assertIs(result["global"], True)
        self.assertNotIn("shaped", result)
        fold = result["base"]
        frame, = fold["file_frames"]
        self.assertEqual(frame["frame_parent"], 0)
        self.assertTrue(frame["frame_inherit"])
        xy, xyz = frame["vertices_coords"], fold["vertices_coords"]
        self.assertEqual(len(xy), len(xyz))
        for a, b in fold["edges_vertices"]:
            self.assertAlmostEqual(math.dist(xy[a], xy[b]), math.dist(xyz[a], xyz[b]), places=10)
        self.assertTrue(any(fold["edges_foldAngle"]))
        self.assertEqual(fold["edges_bp:baseFoldAngle"], fold["edges_foldAngle"])
        self.assertFalse(any(fold["edges_bp:shaping"]))
        self.assertEqual(len(fold["faces_vertices"]), len(fold["faces_bp:region"]))
        regions = fold["file_bp:regions"]
        actual = {s for i in fold["faces_bp:region"] for s in regions[i]["sticks"]}
        expected = {f"s{min(e['n1'], e['n2'])}_{max(e['n1'], e['n2'])}" for e in tree["edges"]}
        self.assertEqual(actual, expected)
        return fold

    def test_different_skeletons_and_unrounded_mesh(self):
        t1, t2 = star(3, 3, 3), star(2, 3, 4)
        stages = []
        result = engine.run(dict(tree=t1, strategy="auto", operations=[]),
                            lambda stage, detail: stages.append(stage))
        self.assertEqual(stages, ["prepare", "pack", "solve", "mesh"])
        first = self.check_base(t1, result)
        self.assertEqual(first["file_bp:gridSize"], 6)
        self.assertTrue(any(abs(x - 1 / 6) < 1e-14 for p in first["file_frames"][0]["vertices_coords"] for x in p))
        second = self.check_base(t2, solve(t2))
        self.assertEqual(second["file_bp:gridSize"], 7)
        self.assertNotEqual(first["file_bp:regions"], second["file_bp:regions"])
        self.assertNotEqual(first["edges_vertices"], second["edges_vertices"])
        self.assertNotEqual(first["faces_vertices"], second["faces_vertices"])

    def test_cat_with_river_and_both_layouts(self):
        tree = cat()
        for strategy, grid in (("pack", 12), ("stack", 20)):
            with self.subTest(strategy=strategy):
                result = solve(tree, strategy)
                self.assertEqual(result["strategy"], strategy)
                fold = self.check_base(tree, result)
                self.assertEqual(fold["file_bp:gridSize"], grid)
                river, = (r for r in fold["file_bp:regions"] if r["kind"] == "river")
                self.assertEqual(river["sticks"], ["s0_1"])
                self.assertEqual(fold, solve(tree, strategy, resume=result["state"])["base"])

    def test_unit_four_way_requires_real_creases(self):
        tree = star(1, 1, 1, 1)
        result = solve(tree)
        self.assertTrue(any("半格" in warning for warning in result["warnings"]))
        fold = self.check_base(tree, result)
        self.assertEqual(len(fold["faces_vertices"]), 12)
        self.assertEqual(len(fold["edges_vertices"]), 26)

    def test_auto_prefers_complete_mapping_for_planar_double_branch(self):
        points = [(0, 0), (2, 0), (-1, -1), (-1, 1), (3, -1), (3, 1)]
        tree = dict(nodes=[dict(id=i, name=str(i), x=x, y=y, z=0)
                           for i, (x, y) in enumerate(points)],
                    edges=[dict(n1=a, n2=b, length=2, width=1)
                           for a, b in [(0, 1), (0, 2), (0, 3), (1, 4), (1, 5)]],
                    root=0, nextId=6)
        old = dict(version=1, request="pack", strategy="pack", guided=True)
        compact = solve(tree, "pack", resume=json.dumps(old))
        self.assertEqual(compact["strategy"], "pack")
        self.assertTrue(any("s0_3" in w and "s1_4" in w for w in compact["warnings"]))
        self.assertTrue(any("s0_3" in w for w in solve(tree, "pack")["warnings"]))
        chosen = solve(tree)
        self.assertEqual(chosen["strategy"], "stack")
        fold = self.check_base(tree, chosen)
        warm = solve(tree, resume=chosen["state"])
        self.assertEqual(fold, warm["base"])
        # The replay is pinned to the accepted plan, so the original
        # failures of alternative layout methods are not its diagnostics.
        self.assertNotEqual(chosen["warnings"], warm["warnings"])
        solve(star(3, 3, 3))
        self.assertEqual(warm, solve(tree, resume=chosen["state"]))

    def test_mouse_drawn_hub_and_replay_after_shaping(self):
        tree = drawn_tree()
        original = copy.deepcopy(tree)
        result = solve(tree)
        fold = self.check_base(tree, result)
        self.assertEqual(fold["file_bp:gridSize"], 6)
        self.assertTrue(json.loads(result["state"])["asymmetric"])
        self.assertEqual(sorted(fold["faces_bp:region"].count(i) for i in range(3)), [3, 3, 6])
        options = dict(operations=[POSE, BEND], resume=result["state"])
        shaped = solve(tree, **options)
        self.assertEqual(shaped["base"], fold)
        self.assertEqual(len(shaped["shaped"]["faces_vertices"]), 36)
        disabled = solve(tree, resume=result["state"], operations=[dict(op, enabled=False) for op in (POSE, BEND)])
        self.assertNotIn("shaped", disabled)
        self.assertEqual(disabled["base"], fold)
        self.assertEqual(shaped, solve(tree, **options))
        self.assertEqual(tree, original)
        tree["nodes"].append(dict(id=4, name="", x=4, y=3, z=0))
        tree["edges"].append(dict(n1=0, n2=4, length=3, width=1))
        tree["nextId"] = 5
        four = self.check_base(tree, solve(tree))
        self.assertEqual(four["file_bp:gridSize"], 6)

    def test_original_recipe_and_boundary_intersection(self):
        old = dict(version=1, request="auto", strategy="pack", guided=True)
        result = solve(drawn_tree(), resume=json.dumps(old), operations=[POSE, dict(BEND, target="s0_3")])
        self.assertEqual(json.loads(result["state"]), old)
        self.assertEqual(result["base"]["file_bp:gridSize"], 12)
        shaped = result["shaped"]
        self.assertEqual(shaped["file_frames"][0]["vertices_coords"][84], [0.0, 0.75])
        adjacent = [e for e, kind in zip(shaped["edges_vertices"], shaped["edges_assignment"])
                    if kind == "B" and 84 in e]
        self.assertEqual(adjacent, [[1, 84], [84, 91]])

    def test_boundary_roundoff_cannot_hide_real_overshoot_or_remove_short_edges(self):
        eps = math.ulp(1.0)
        mesh = SimpleNamespace(edges=[(0, 1)], edges_assignment=["B"])
        mesh.vertices_2d = [(0.5 + eps, 0.25), (0.5, -0.25)]
        self.assertEqual(engine._paper_coordinates(mesh)[0], [0.0, 0.25])
        mesh.edges_assignment = ["V"]
        with self.assertRaises(ValueError):
            engine._paper_coordinates(mesh)
        mesh.edges_assignment = ["B"]
        mesh.vertices_2d[0] = (0.5 + 5*eps, 0.25)
        with self.assertRaises(ValueError):
            engine._paper_coordinates(mesh)
        mesh.vertices_2d[0] = (0.5 - eps, 0.25)
        self.assertEqual(engine._paper_coordinates(mesh)[0][0], eps)
        mesh.vertices_2d[0] = (0.5 + eps, 0.25)
        mesh.vertices_2d.append((0.5, 0.25))
        with self.assertRaises(ValueError):
            engine._paper_coordinates(mesh)

    def test_seam_move_requires_recipe_and_replays_against_original_layout(self):
        tree = drawn_tree()
        for node, (x, y, z) in zip(tree["nodes"], [(7, 3, 2), (8, 9, 4), (-2, 7, -1), (-3, -9, 0)]):
            node.update(x=x, y=y, z=z)
        tree["edges"][-1]["length"] = 6
        move = dict(first="s0_2", second="s0_1", axis="x", position=6, delta=-1)
        with self.assertRaisesRegex(ValueError, "恢复参数"):
            solve(tree, moves=[move])
        result = solve(tree)
        moved = solve(tree, resume=result["state"], moves=[move])
        self.assertEqual(moved["state"], result["state"])
        self.assertNotEqual(moved["base"]["edges_vertices"], result["base"]["edges_vertices"])
        self.assertEqual(moved["seams"][0]["position"], 5)
        self.assertEqual(moved, solve(tree, resume=moved["state"], moves=[move]))
        # Python equality alone conflates -1 and -1.0. The latter is not an
        # integer layout move and must never qualify for a cached answer.
        with self.assertRaisesRegex(ValueError, "整数位移"):
            solve(tree, resume=result["state"], moves=[dict(move, delta=-1.0)])
        with self.assertRaisesRegex(ValueError, "s0_2"):
            solve(tree, resume=result["state"], moves=[dict(move, delta=-2)])
        self.assertEqual(result, solve(tree, resume=result["state"]))
        self.assertEqual(moved, solve(tree, resume=moved["state"], moves=[move]))

    def test_session_reuses_only_the_last_validated_base(self):
        tree = drawn_tree()

        def run(hit, **overrides):
            phases = []
            payload = dict(tree=tree, strategy="auto", operations=[]) | overrides
            output = engine.run(payload, lambda stage, detail: phases.append(stage))
            self.assertEqual("reuse" in phases, hit)
            self.assertEqual("solve" in phases, not hit)
            self.assertEqual("shape" in phases, bool(payload["operations"]))
            return output

        first = run(False)
        self.assertEqual(first, run(False))  # explicit generation always solves
        resume = first["state"]
        expected = copy.deepcopy(first)
        first["base"]["vertices_coords"][0][0] = 42
        first["warnings"].append("外来信息")
        cached = run(True, resume=resume)
        self.assertEqual(cached, expected)
        cached["base"]["edges_assignment"].clear()
        self.assertEqual(run(True, resume=resume), expected)
        tree["nodes"][1]["name"] = "same object, different tree"
        run(False, resume=resume)
        tree["nodes"][1]["name"] = ""
        self.assertEqual(run(False, resume=resume), expected)
        other_recipe = json.dumps(dict(json.loads(resume), guided=False))
        run(False, resume=other_recipe)
        self.assertEqual(run(False, resume=resume), expected)
        with self.assertRaisesRegex(ValueError, "恢复参数"):
            solve(tree, resume=json.dumps(dict(json.loads(resume), guided=1)))
        self.assertEqual(run(True, resume=resume), expected)
        other = run(False, strategy="stack")
        self.assertEqual(other["strategy"], "stack")
        self.assertEqual(run(False, resume=resume), expected)

    def test_session_replays_edits_and_never_publishes_failed_mutations(self):
        tree = star(3, 3, 3)
        initial = solve(tree, "stack")
        resume = initial["state"]
        bend = dict(BEND, target="s1_3")
        partial = dict(bend, kind="curve", at=1/3, angle=75)
        operations = [POSE, bend]
        warm = solve(tree, "stack", resume=resume, operations=operations)
        changed = solve(tree, "stack", resume=resume, operations=[partial])
        self.assertTrue(any("2/3" in w for w in changed["warnings"]))
        self.assertNotEqual(changed["shaped"], warm["shaped"])
        with self.assertRaisesRegex(ValueError, "第 2 步"):
            solve(tree, "stack", resume=resume, operations=[POSE, dict(partial, target="s1_2")])
        self.assertEqual(warm, solve(tree, "stack", resume=resume, operations=operations))
        self.assertEqual(initial, solve(tree, "stack", resume=resume, operations=[dict(bend, enabled=False)]))
        solve(drawn_tree())
        # Even if the fresh solve succeeded, failed shaping must not publish
        # the candidate to the one-entry session cache.
        with self.assertRaisesRegex(ValueError, "第 2 步"):
            solve(tree, "stack", resume=resume, operations=[POSE, dict(partial, target="s1_2")])
        phases = []
        cold = engine.run(dict(tree=tree, strategy="stack", resume=resume, operations=operations),
                          lambda stage, detail: phases.append(stage))
        self.assertIn("solve", phases)
        self.assertEqual(cold, warm)

    def test_merged_chain_keeps_both_keys_when_renamed_or_reversed(self):
        tree = star(2, 3, 3)
        tree["nodes"].append(dict(id=5, name="转点", x=100, y=40, z=0))
        tree["edges"][0]["n2"] = 5
        tree["edges"].append(dict(n1=2, n2=5, length=1, width=1))
        tree["nextId"] = 6
        result = solve(tree)
        fold = self.check_base(tree, result)
        self.assertIn({"s1_5", "s2_5"}, [set(r["sticks"]) for r in fold["file_bp:regions"]])
        tree["nodes"][1]["name"] = "改名不改变材料"
        tree["edges"][-1].update(n1=5, n2=2)
        self.assertEqual(fold, solve(tree, resume=result["state"])["base"])

    def test_invalid_data_and_untrusted_resume(self):
        tree = star(3, 3, 3)
        for update in (dict(width=0), dict(width=1.5), dict(length=0), dict(length=1.5),
                       dict(n1=2), dict(n2=8), dict(n2=3), dict(n1=False)):
            t = copy.deepcopy(tree)
            t["edges"][0].update(update)
            with self.subTest(update=update), self.assertRaises(ValueError):
                solve(t)
        tree["edges"].append(dict(n1=2, n2=3, length=1, width=1))
        with self.assertRaisesRegex(ValueError, "回路"):
            solve(tree)
        with self.assertRaisesRegex(ValueError, "三个末端"):
            solve(star(2, 2))
        recipe = dict(version=1, strategy="stack", request="auto", guided=True)
        for extra in (dict(version=True), dict(request="pack"), dict(guided=1),
                      dict(asymmetric=True), dict(strategy="pack", asymmetric=False),
                      dict(strategy="unknown"), dict(base={}, passed=True)):
            with self.subTest(extra=extra), self.assertRaisesRegex(ValueError, "恢复参数"):
                solve(star(3, 3, 3), resume=json.dumps(recipe | extra))


if __name__ == "__main__":
    unittest.main()
