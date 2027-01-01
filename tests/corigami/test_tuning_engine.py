"""Exercise the advanced worker protocol against the shipped offline solver."""

import json
import math
import unittest
from unittest.mock import patch

import engine
from test_engine import BEND, POSE, drawn_tree, star


def run(options, *, strategy="auto", tree=None, operations=(), resume=None):
    trace = []
    payload = dict(tree=tree or star(3, 3, 3), strategy=strategy,
                   operations=list(operations), options=options)
    if resume is not None:
        payload["resume"] = resume
    result = engine.run(payload, lambda stage, detail: trace.append((stage, detail)))
    return json.loads(json.dumps(result, allow_nan=False)), trace


class TuningEngineTest(unittest.TestCase):
    def test_grid_size_recomputes_layout_and_cannot_reuse_previous_mesh(self):
        normal, _ = run({})
        enlarged, trace = run({"task.extra_grid_size": 1}, resume=normal["state"])
        self.assertNotIn("reuse", dict(trace))
        self.assertEqual(normal["base"]["file_bp:gridSize"], 6)
        # Symmetric packing increments by two grid units.
        self.assertEqual(enlarged["base"]["file_bp:gridSize"], 8)
        self.assertEqual(len(enlarged["base"]["faces_vertices"]), 24)
        self.assertNotEqual(normal["base"]["edges_vertices"], enlarged["base"]["edges_vertices"])
        cached, trace = run({"task.extra_grid_size": 1}, resume=enlarged["state"])
        self.assertIn("reuse", dict(trace))
        self.assertEqual(cached, enlarged)
        reset, trace = run({}, resume=enlarged["state"])
        self.assertEqual(reset, normal)
        self.assertIn("solve", dict(trace))

    def test_explicit_stack_keeps_packing_overrides_dormant(self):
        plain, _ = run({}, strategy="stack")
        result, trace = run({"task.extra_grid_size": 1, "task.timeout_seconds": 0.00001},
                            strategy="stack")
        self.assertEqual(result["base"], plain["base"])
        self.assertNotIn("pack", dict(trace))
        self.assertTrue(any("未使用" in warning for warning in result["warnings"]))
        with self.assertRaisesRegex(ValueError, "条带堆叠"):
            run({"task.extra_grid_size": 1}, resume=json.dumps(
                dict(version=1, request="auto", strategy="stack", guided=True)))

    def test_requested_start_is_not_replaced_by_symmetric_half(self):
        left, _ = run({"packing.start_stick_name": "s1_2"})
        right, _ = run({"packing.start_stick_name": "s1_3"})
        self.assertNotEqual(left["base"]["file_bp:regions"], right["base"]["file_bp:regions"])
        self.assertTrue(json.loads(right["state"])["asymmetric"])
        with self.assertRaisesRegex(ValueError, "s1_8"):
            run({"packing.start_stick_name": "s1_8"})
        tree = star(2, 3, 3)
        tree["nodes"].append(dict(id=5, name="转点", x=100, y=40, z=0))
        tree["edges"][0]["n2"] = 5
        tree["edges"].append(dict(n1=2, n2=5, length=1, width=1))
        tree["nextId"] = 6
        chain, _ = run({"packing.start_stick_name": "s1_5"}, tree=tree)
        self.assertTrue(any("s1_5_s2_5" in w for w in chain["warnings"]))
        self.assertIn(["s1_5", "s2_5"], [r["sticks"] for r in chain["base"]["file_bp:regions"]])

    def test_metrics_guide_and_limit_use_actual_search(self):
        result, trace = run({"solver.log_progress": True, "solver.hinges_from_stick_figure": False})
        self.assertFalse(json.loads(result["state"])["guided"])
        self.assertTrue(any("待解顶点" in detail for _, detail in trace))
        with self.assertRaisesRegex(ValueError, "骨架引导设置"):
            run({"solver.hinges_from_stick_figure": True}, resume=result["state"])
        with self.assertRaisesRegex(ValueError, "步数上限"):
            run({"solver.max_steps": 1})
        with self.assertRaisesRegex(ValueError, "布局.*时限"):
            run({"task.timeout_seconds": 0.00001})
        with self.assertRaisesRegex(ValueError, "山谷搜索.*时限"):
            run({"solver.max_time_limit": 0.00001})
        # Failure must not leave a cooperative timeout active in the worker.
        result, _ = run({"solver.remove_central_crease": True})
        self.assertEqual(len(result["base"]["faces_vertices"]), 11)
        self.assertIsNone(engine.timeout.get_timeout())

    def test_pocket_level_shifter_reports_actual_hinges_and_rejects_conflicts(self):
        tree = star(3, 3, 3)
        tree["edges"][2]["width"] = 2
        opts = {"packing.use_level_shifter": True}
        shifted, _ = run(opts, tree=tree)
        solved = engine._last_base.solved
        self.assertEqual(len(solved.packed.level_shift_reservations), 1)
        self.assertEqual(solved.config.max_time_limit, math.inf)
        self.assertFalse(json.loads(shifted["state"])["guided"])
        self.assertTrue(any("对称铰链错位" in w for w in shifted["warnings"]))
        self.assertEqual(shifted, run(opts, tree=tree, resume=shifted["state"])[0])
        for limit in (4.5, 37.5):
            timed, _ = run(opts | {"solver.max_time_limit": limit}, tree=tree)
            self.assertEqual(engine._last_base.solved.config.max_time_limit, limit)
            self.assertEqual(timed, shifted)
        for key, value in (("solver.hinges_from_stick_figure", True),
                           ("solver.allow_misaligned_symmetric_hinges", False),
                           ("solver.remove_central_crease", True)):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "层移结构"):
                run(opts | {key: value}, tree=tree)
        nested, _ = run(opts | {"packing.use_l_shaped_level_shifter": False}, tree=tree)
        self.assertNotEqual(shifted["base"]["faces_vertices"], nested["base"]["faces_vertices"])

    def test_skipped_candidate_filters_are_enforced_before_publication(self):
        opts = {"solver.check_local_flat_foldability": False,
                "solver.check_global_flat_foldability": False}
        result, trace = run(opts)
        self.assertIs(result["global"], True)
        self.assertTrue(any("补检" in text for _, text in trace))
        self.assertTrue(any("补检通过" in w for w in result["warnings"]))
        # Simulate a failing final verification, independently of candidate
        # search. Upstream otherwise defaults its "global" flag to True.
        original = engine.hinges.valid_crease_pattern

        def reject_final(cp, grid_size, local_flat_foldability, global_flat_foldability, **kwargs):
            if local_flat_foldability and global_flat_foldability:
                return False
            return original(cp, grid_size, local_flat_foldability, global_flat_foldability, **kwargs)

        with patch.object(engine.hinges, "valid_crease_pattern", reject_final):
            with self.assertRaisesRegex(ValueError, "最终局部和全局平折检查"):
                run(opts, strategy="pack")

    def test_shaping_overrides_share_base_but_solver_overrides_do_not(self):
        tree = drawn_tree()
        first, _ = run({}, tree=tree, operations=[POSE, BEND])
        warm, trace = run({"shaping.fold_strategy_3d": "DEFAULT"}, tree=tree,
                          resume=first["state"], operations=[POSE, BEND])
        self.assertIn("reuse", dict(trace))
        self.assertIn("shape", dict(trace))
        self.assertEqual(warm["base"], first["base"])
        self.assertEqual(warm["shaped"], first["shaped"])
        rebuilt, trace = run({"solver.max_steps": 100}, tree=tree, resume=first["state"])
        self.assertIn("solve", dict(trace))
        self.assertEqual(rebuilt["base"], first["base"])
        self.assertNotIn("shaped", rebuilt)

    def test_invalid_overrides_never_bypass_validation_via_cache(self):
        base, _ = run({})
        for options in (None, [], {"task.unknown": 7}, {"solver.max_steps": True},
                        {"solver.num_workers": 8}, {"task.packer": "external"},
                        {"solver.solver": "external"}, {"solver.solution_callback": "eval"},
                        {"shaping.timeout_seconds": float("inf")}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                run(options, resume=base["state"])
        restored, trace = run({}, resume=base["state"])
        self.assertIn("reuse", dict(trace))
        self.assertEqual(restored, base)


if __name__ == "__main__":
    unittest.main()
