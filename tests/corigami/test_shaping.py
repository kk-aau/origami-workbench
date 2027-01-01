"""Integration tests for the pinned bp_pipeline and the JSON worker entry point."""

import json
import unittest

import numpy as np
from bp_pipeline.stick_figures.examples.example_trees import HORNED_OWL

import engine
import shaping


def _star():
    points = [(100, 100), (100, 10), (10, 180), (190, 180)]
    return {
        "nodes": [dict(id=i, name=str(i), x=x, y=y, z=0)
                  for i, (x, y) in enumerate(points, 1)],
        "edges": [dict(n1=1, n2=i, length=3, width=1) for i in (2, 3, 4)],
        "root": 1, "nextId": 5,
    }


def _op(kind, at, angle, target="s1_3"):
    return dict(id=kind, kind=kind, target=target, at=at, angle=angle, enabled=True)


POSE = _op("pose", 0, 0, "")
BEND = _op("bend", 0.25, 45)
CRIMP = _op("crimp", 0.3, 35)
CURVE = _op("curve", 1 / 3, 75, "s1_4")


def _run(*operations, tree=None, strategy="stack", **params):
    payload = dict(tree=tree or _star(), strategy=strategy, operations=list(operations), **params)
    return engine.run(payload, lambda *_: None)


def _positions(fold):
    xy = fold["file_frames"][0]["vertices_coords"]
    return {tuple(p): q for p, q in zip(xy, fold["vertices_coords"], strict=True)}


def _distance_change(base, shaped):
    # Compare actual FOLD output, independently of the replay's motion check.
    a, b = _positions(base), _positions(shaped)
    common = a.keys() & b.keys()

    def distances(points):
        xyz = np.asarray([points[p] for p in common])
        return np.linalg.norm(xyz[:, None, :] - xyz[None, :, :], axis=-1)

    return np.max(np.abs(distances(a) - distances(b)))


class ShapingTest(unittest.TestCase):
    def test_owl_pose_reports_discarded_symmetric_pair(self):
        # Keep the same child order, angles and depth as the editable owl.
        points = {HORNED_OWL[HORNED_OWL.root].start: (0, 0, 0)}
        edges = []
        for stick in HORNED_OWL.children:
            x, y, z = points[stick.start]
            dx, dy, dz = stick.get_coords(stick.start)
            points[stick.end] = (x - dx, y - dz, z + dy)
            edges.append(dict(n1=list(points).index(stick.start), n2=len(points) - 1,
                              length=stick.length, width=stick.width))
        nodes = [dict(id=i, name=name, x=x, y=y, z=z)
                 for i, (name, (x, y, z)) in enumerate(points.items())]
        tree = dict(nodes=nodes, edges=edges, root=0, nextId=len(nodes))
        result = engine.run(dict(tree=tree, strategy="auto", operations=[POSE]), lambda *_: None)
        self.assertEqual(len(result["shaped"]["faces_vertices"]), 128)
        self.assertGreater(_distance_change(result["base"], result["shaped"]), 1e-3)
        notice, = [s for s in result["warnings"] if s.startswith("部分整形")]
        self.assertRegex(notice, "s2_8.*斜率.*截断.*局部平折.*舍弃")
        self.assertRegex(notice, "s2_7.*对称枝 s2_8.*舍弃")
        self.assertFalse(any("部分整形" in s for s in _run(POSE)["warnings"]))
        # Without per-branch filtering the rejected creases reach the final
        # check. They must never be published as a valid pose.
        with self.assertRaisesRegex(ValueError, "最终折痕未通过局部平折"):
            _run(POSE, tree=tree, strategy="auto",
                 options={"shaping.filter_by_local_flat_foldability": False})

    def test_strategy_comparison_and_fallback(self):
        regular = _run(POSE)
        resume = regular["state"]
        shallow = _run(POSE, resume=resume, options={"shaping.fold_strategy_3d": "SHALLOW_FOLDS"})
        self.assertEqual(regular["base"], shallow["base"])
        self.assertGreater(_distance_change(regular["shaped"], shallow["shaped"]), 1e-3)
        clipped = {"shaping.clip_slope_thresh": 1.0}
        adjusted = _run(POSE, resume=resume, options=clipped)
        self.assertTrue(any("已截断" in w for w in adjusted["warnings"]))
        self.assertGreater(_distance_change(regular["shaped"], adjusted["shaped"]), 1e-3)
        compared = _run(POSE, resume=resume, options={**clipped, "shaping.max_number_of_cps": 3})
        self.assertTrue(any("3 个策略候选通过" in w for w in compared["warnings"]))
        self.assertEqual(compared["shaped"], shallow["shaped"])
        self.assertFalse(any("已截断" in w for w in compared["warnings"]))
        restricted = {**clipped, "shaping.max_slope_thresh": 1.5}
        with self.assertRaisesRegex(ValueError, "未生效"):
            _run(POSE, resume=resume, options=restricted)
        fallback = _run(POSE, resume=resume, options={**restricted, "shaping.enable_strategy_fallback": True})
        self.assertTrue(any("采用 SHALLOW_FOLDS" in w for w in fallback["warnings"]))
        self.assertEqual(fallback["shaped"], shallow["shaped"])

    def test_pose_cache_and_parameter_isolation(self):
        initial = _run(POSE, BEND)
        resume = initial["state"]
        cached = shaping._last_pose
        self.assertIsNotNone(cached)
        modified = dict(BEND, angle=50)
        edited = _run(POSE, modified, resume=resume)
        self.assertIs(shaping._last_pose, cached)
        self.assertNotEqual(initial["shaped"], edited["shaped"])
        self.assertEqual(_run(POSE, BEND, resume=resume)["shaped"], initial["shaped"])
        with self.assertRaisesRegex(ValueError, "时限"):
            _run(POSE, BEND, resume=resume, options={"shaping.timeout_seconds": 0.000001})
        off = {"shaping.apply_simple_fold_shaping": False}
        with self.assertRaisesRegex(ValueError, "已关闭简单折叠"):
            _run(POSE, resume=resume, options=off)
        self.assertEqual(_run(BEND, resume=resume, options=off)["base"], initial["base"])
        with self.assertRaisesRegex(ValueError, "第 2 步"):
            _run(POSE, dict(BEND, angle=0), resume=resume, options={"shaping.cp_tolerance": 1e-5})
        self.assertIs(shaping._last_pose, cached)
        _run(POSE, resume=resume, options={"shaping.cp_tolerance": 1e-5})
        self.assertEqual(shaping._last_pose.pattern.tolerance, 1e-5)
        self.assertEqual(_run(POSE, modified)["shaped"], edited["shaped"])
        self.assertIsNot(shaping._last_pose.base_key, cached.base_key)

    def test_each_tool_changes_material_and_pose(self):
        for op in (POSE, BEND, CRIMP, CURVE, _op("narrow", 0, 45),
                   _op("pleat", 0.5, 90), _op("reverse", 0.35, 60)):
            with self.subTest(kind=op["kind"]):
                result = _run(op)
                base, shaped = result["base"], result["shaped"]
                self.assertGreater(len(shaped["edges_vertices"]), len(base["edges_vertices"]))
                self.assertTrue(any(shaped["edges_bp:shaping"]))
                self.assertTrue(any(a != b for a, b in zip(
                    shaped["edges_bp:baseFoldAngle"], shaped["edges_foldAngle"], strict=True,
                )))
                self.assertGreater(_distance_change(base, shaped), 1e-3)
                if op["kind"] in ("bend", "pleat"):
                    self.assertGreater(np.ptp(np.array(shaped["vertices_coords"])[:, 2]), 0.01)
                    expected = 135 if op["kind"] == "bend" else 90
                    self.assertIn(expected, map(abs, shaped["edges_foldAngle"]))

    def test_resume_replays_edits_and_disabled_steps(self):
        first = _run(POSE, BEND)
        saved = json.loads(json.dumps([POSE, BEND]))
        resumed = _run(*saved, resume=first["state"])
        self.assertEqual(first["shaped"], resumed["shaped"])
        self.assertEqual(first["base"], resumed["base"])
        saved[1]["enabled"] = False
        self.assertEqual(_run(*saved)["shaped"], _run(POSE)["shaped"])
        saved[0]["enabled"] = False
        self.assertNotIn("shaped", _run(*saved))
        stale = dict(CRIMP, target="s2_4", enabled=False)
        self.assertEqual(_run(stale, POSE)["shaped"], _run(POSE)["shaped"])
        with self.assertRaisesRegex(ValueError, "第 2 步.*不存在目标枝"):
            _run(stale, dict(BEND, target="s2_4"))
        changed = _run(dict(BEND, angle=-45))
        self.assertGreater(_distance_change(changed["shaped"], _run(BEND)["shaped"]), 1e-3)

    def test_same_branch_reordered(self):
        first = _run(BEND, CRIMP)
        second = _run(CRIMP, BEND)
        self.assertEqual(first["base"], second["base"])
        self.assertGreater(_distance_change(first["shaped"], second["shaped"]), 1e-3)
        with self.assertRaisesRegex(ValueError, "第 2 步.*首个启用步骤"):
            _run(BEND, POSE)

    def test_repeating_root_bend_cannot_publish_unchanged_geometry(self):
        # The upstream simple_fold tool reports ok when reapplying this bend.
        root_bend = dict(BEND, target="s1_2")
        original = _run(root_bend)
        with self.assertRaisesRegex(ValueError, "第 2 步.*s1_2.*整形未生效"):
            _run(root_bend, dict(root_bend, id="repeated"))
        self.assertEqual(_run(root_bend), original)

    def test_merged_chain_uses_original_branch(self):
        tree = _star()
        tree["edges"].append(dict(n1=3, n2=5, length=2, width=1))
        tree["nodes"].append(dict(id=5, name="5", x=0, y=200, z=10))
        tree["nextId"] = 6
        root = _run(BEND, tree=tree)
        tip = _run(dict(BEND, target="s3_5"), tree=tree)
        self.assertEqual(root["base"], tip["base"])
        self.assertGreater(_distance_change(root["shaped"], tip["shaped"]), 1e-3)
        with self.assertRaisesRegex(ValueError, "不存在目标枝"):
            _run(dict(BEND, target="s1_5"), tree=tree)
        # A compact layout has a single material flap for this two-stick chain.
        separate = _run(POSE, tree=tree, strategy="pack")
        merged = _run(POSE, tree=tree, strategy="pack", resume=separate["state"],
                      options={"shaping.shape_with_unmerged_tree": False})
        self.assertEqual(separate["base"], merged["base"])
        self.assertGreater(_distance_change(separate["shaped"], merged["shaped"]), 1e-3)

    def test_inapplicable_tool_and_partial_curve(self):
        with self.assertRaisesRegex(ValueError, "第 1 步.*s1_2.*不适用"):
            _run(dict(CURVE, target="s1_2"))
        partial = _run(dict(CURVE, target="s1_3"))
        self.assertTrue(any("2/3" in text for text in partial["warnings"]))

    def test_bad_request_fails_without_contaminating_next_replay(self):
        intact = _run(BEND)
        for edit in (dict(angle=0), dict(at=1), dict(at=-1), dict(angle=float("nan")),
                     dict(angle=True), dict(kind="tree_edit"), dict(id=BEND["id"]),
                     dict(target="s1_9"), dict(enabled=1)):
            with self.subTest(edit=edit), self.assertRaisesRegex(ValueError, "第 2 步"):
                _run(BEND, dict(CRIMP, **edit))
        self.assertEqual(intact, _run(BEND))


if __name__ == "__main__":
    unittest.main()
