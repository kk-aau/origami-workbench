"""Exercise the worker's JSON boundary against the actual offline classes."""

from dataclasses import asdict, replace
import json
import math
import unittest

import bp_pipeline as bp
from bp_pipeline.packing import utils_packing_flaps
from bp_pipeline.packing.config import LocalTilingSearchType
from bp_pipeline.packing.types import TraversalMode

import engine
from test_engine import cat, solve, star
import tuning


class TuningTest(unittest.TestCase):
    def test_all_fields_reach_their_upstream_constructors(self):
        # Start from the frozen upstream field lists. A new upstream field must
        # be explicitly reviewed before it can enter the worker's public API.
        task = dict(extra_grid_size=2, allow_paired_axis_placement=True,
                    grid_mode="v0_include_width", packer="builtin",
                    use_sweep=False, timeout_seconds=1.25)
        packing = asdict(bp.PackingConfig())
        local = packing.pop("local_tiling_config")
        packing.update({"local_tiling_config." + k: v for k, v in local.items()})
        solver = bp.SolverConfig().asdict()
        solver.pop("grid_size")
        shaping = asdict(bp.ShapingTaskConfig())
        for key in ("use_sweep", "sweep_hparams", "sweep_timeout_seconds"):
            shaping.pop(key)
        for group in (packing, solver, shaping):
            for key, value in group.items():
                if type(value) is bool:
                    group[key] = not value
        packing.update({
            "local_tiling_config.search_type": "brute_force",
            "local_tiling_config.use_river_tiling": False,
            "traversal_mode": "proximity", "start_stick_name": "s0_3",
            "max_delta_combinations": 17, "enforce_proximity_constraints": True,
        })
        solver.update(max_steps=1800, max_time_limit=2.5, max_number_of_cps=4,
                      max_attempts_per_cp=9, max_branching_factor=6, solver="builtin",
                      up_down_method="azimuth", use_python_flat_folder=True)
        shaping.update(clip_slope_thresh=4.5, max_slope_thresh=8.5,
                       fold_strategy_3d="SHALLOW_FOLDS", max_number_of_cps=2,
                       cp_tolerance=0.0002, timeout_seconds=0.5)
        groups = dict(task=task, packing=packing, solver=solver, shaping=shaping)
        self.assertEqual([len(group) for group in groups.values()], [6, 26, 21, 10])
        raw = {f"{group}.{key}": value for group, values in groups.items()
               for key, value in values.items()}
        options = tuning.parse_options(json.loads(json.dumps(raw, allow_nan=False)))
        config = tuning.packing_config(options, "s1_2", False, 0)
        actual = dict(task=config, packing=config.packing_config,
                      solver=tuning.solver_config(options, False),
                      shaping=tuning.shaping_config(options))
        for path, expected in raw.items():
            group, *parts = path.split(".")
            value = actual[group]
            for part in parts:
                value = getattr(value, part)
            if path == "shaping.fold_strategy_3d":
                expected = bp.FoldStrategy3D[expected]
            self.assertEqual(value, expected, path)
        self.assertIs(config.packing_config.traversal_mode, TraversalMode.PROXIMITY)
        self.assertIs(config.packing_config.local_tiling_config.search_type,
                      LocalTilingSearchType.BRUTE_FORCE)
        self.assertEqual(options, raw)

    def test_unspecified_fields_keep_the_plan_and_unlimited_search(self):
        options = tuning.parse_options({})
        for guided in (True, False):
            task = tuning.packing_config(options, "s1_2", guided, 1)
            self.assertEqual(task.extra_grid_size, 1)
            self.assertIsNone(task.timeout_seconds)
            self.assertIsNone(task.sweep_timeout_seconds)
            self.assertEqual(task.packing_config, bp.PackingConfig(
                start_stick_name="s1_2", legacy_iteration_order=not guided,
                enforce_proximity_constraints=False))
            solver = tuning.solver_config(options, guided)
            self.assertIsNone(solver.max_steps)
            self.assertEqual(solver.max_time_limit, math.inf)
            self.assertEqual(solver.max_number_of_cps, 1)
            self.assertIs(solver.hinges_from_stick_figure, guided)
            self.assertIs(solver.disallow_trapping_edge_flaps, guided)
        self.assertEqual(tuning.shaping_config(options),
                         bp.ShapingTaskConfig(timeout_seconds=None, max_number_of_cps=1))
        self.assertEqual(options, {})

    def test_no_implicit_dataclass_fields_or_coercion(self):
        for value in (None, [], False, 0, "{}", {"packing": {"easy_mode": True}},
                      {"solver.solution_callback": "print"}, {"solver.grid_size": 8},
                      {"solver.packing_information": {}}, {"solver.preassignments": []},
                      {"task.packer_config": {}}, {"task.sweep_hparams": {}},
                      {"shaping.use_sweep": True}, {"packing.local_tiling_config": {}},
                      {"solver.log_progress": 1}, {"task.use_sweep": "true"},
                      {"task.extra_grid_size": -1}, {"task.extra_grid_size": True},
                      {"solver.max_steps": 0}, {"solver.max_attempts_per_cp": 0.5},
                      {"solver.max_branching_factor": 2**53},
                      {"shaping.cp_tolerance": False}, {"shaping.timeout_seconds": 0},
                      {"task.timeout_seconds": math.inf}, {"solver.max_time_limit": math.nan},
                      {"shaping.fold_strategy_3d": 2}, {"solver.up_down_method": "unknown"},
                      {"task.grid_mode": "v3"}, {"packing.traversal_mode": "default"},
                      {"packing.local_tiling_config.search_type": "unknown"},
                      {"packing.max_delta_combinations": 1_000_001},
                      {"packing.easy_mode": True}, {"packing.include_straight_rivers": False,
                                                  "packing.include_lshape_rivers": False}):
            with self.subTest(value=value), self.assertRaises(ValueError):
                tuning.parse_options(value)
        for name in ("", "a", "s01_2", "s1_1", "s2_1", "s0_9007199254740992", "s3_5\n"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                tuning.parse_options({"packing.start_stick_name": name})

    def test_no_missing_plugins_or_unimplemented_paths(self):
        self.assertEqual(bp.list_packers(), ("default", "builtin"))
        self.assertEqual(bp.list_solvers(), ("default", "builtin"))
        for key, value in (("task.packer", "custom"), ("solver.solver", "external"),
                           ("solver.num_workers", 2), ("solver.use_python_flat_folder", False),
                           ("packing.local_tiling_config.use_river_tiling", True)):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key.split(".")[-1]):
                tuning.parse_options({key: value})

    def test_prune_uses_real_placements_and_preserves_border_centers(self):
        design = replace(bp.prepare(engine._figure(star(1, 1, 1))), is_symmetric=False)
        options = tuning.parse_options({"task.use_sweep": False,
                                        "packing.prune_partial_border_overhang": True,
                                        "packing.reject_provably_unsolvable_packings": True})
        warnings = []
        config = tuning.packing_config(options, None, True, 0)
        packed = tuning.pack(design, config, options, warnings)
        self.assertEqual(packed.grid_size, 2)
        self.assertEqual(len(packed.flaps), 3)
        self.assertEqual(warnings, [])
        bigger = replace(config, extra_grid_size=1)
        self.assertEqual(bp.pack(design, config=bigger).grid_size, 3)
        with self.assertRaises(bp.PackingFailedError):
            tuning.pack(design, bigger, options, warnings)
        self.assertTrue(any("纸瓣中心在纸内" in warning for warning in warnings))

    def test_nonlocal_limit_changes_real_search_and_restores_the_worker(self):
        names = ("find_single_delta_combinations", "find_delta_combinations",
                 "generate_rectangle_configurations")
        utilities = {name: getattr(utils_packing_flaps, name, None) for name in names}
        options = {"task.use_sweep": False, "packing.max_delta_combinations": 1}
        tree = cat()
        with self.assertRaisesRegex(ValueError, "未得到布局"):
            solve(tree, "pack", options=options)
        self.assertEqual(utilities, {name: getattr(utils_packing_flaps, name, None) for name in names})
        options["packing.max_delta_combinations"] = 20
        result = solve(tree, "pack", options=options)
        self.assertIs(result["global"], True)
        self.assertEqual(result["base"]["file_bp:gridSize"], 12)
        self.assertEqual(len(result["base"]["faces_vertices"]), 40)
        self.assertTrue(any(result["base"]["edges_foldAngle"]))
        self.assertEqual(utilities, {name: getattr(utils_packing_flaps, name, None) for name in names})
        options["packing.local_tiling_config.search_type"] = "backtrack"
        local = solve(tree, "pack", options=options)
        self.assertEqual(local["base"], solve(tree, "pack")["base"])
        self.assertTrue(any("不使用非局部" in w for w in local["warnings"]))

    def test_delta_vectors_are_distinct_and_respect_the_requested_cap(self):
        seen = set()
        with tuning._delta_helpers():
            from bp_pipeline.packing import tiling_solver
            dims = {"first": (2, 2), "second": (2, 2), "third": (2, 2)}
            vectors, flaps = tiling_solver.generate_delta_combinations(
                2, dims, 6, 6, max_delta_combinations=7)
            self.assertEqual(len(vectors), 7)
            self.assertEqual(len(set(vectors)), 7)
            self.assertTrue(any(sum(bool(d) for d in vector) > 1 for vector in vectors))
            for vector in vectors:
                self.assertNotIn(vector, seen)
                seen.add(vector)
                choices = utils_packing_flaps.generate_rectangle_configurations(
                    [f["side"] for f in flaps], vector, max_combinations=2)
                rectangles = list(choices)
                self.assertEqual(len(rectangles), 2)
                for candidate in rectangles:
                    for (width, height), extension in zip(candidate, vector, strict=True):
                        self.assertEqual(sorted((width, height)), [2, 2 + extension])
