"""Independent geometry and coverage checks. No origami solver is required."""
from fractions import Fraction
from itertools import product
from math import atan, degrees, dist, sqrt
import unittest


class DesignExamples(unittest.TestCase):
    def test_slant_distances_and_angles(self):
        # One diagonal of the 2027 junction changes its axis-aligned span.
        self.assertEqual(dist((10, 2), (15, 7)), dist((6, 3), (13, 4)))
        angles = [degrees(atan(s)) for s in (1/3, 1/2, 2, 3)]
        self.assertEqual([round(a, 3) for a in angles], [18.435, 26.565, 63.435, 71.565])
        self.assertTrue(all(min(abs(a - b) for b in (22.5, 67.5)) > 1 for a in angles))

    def test_inner_square_bisectors(self):
        for half_width in (1 - sqrt(2)/2, sqrt(2)/2):
            a = degrees(atan(half_width / (1 - half_width)))
            self.assertAlmostEqual(min(a, 90 - a), 22.5)

    def test_corner_reflection(self):
        for u in (1, sqrt(2), 1 + sqrt(2)):
            a, b = (u, 0), (0, u * (sqrt(2) - 1))
            image = (u - u / sqrt(2), u / sqrt(2))
            for pin in (a, b):
                self.assertAlmostEqual(dist(pin, (0, 0)), dist(pin, image))
            self.assertGreater(dist((0, 0), image), 0)
            rounded = tuple(round(x) for x in image)
            self.assertNotAlmostEqual(dist(b, (0, 0)), dist(b, rounded))

    def test_grafted_area_counts_the_intersection(self):
        for n in (20, 21, 24):
            # Count the original square once, two extra sheets in each
            # direction, and the four additional copies at the crossing.
            self.assertEqual(n*n + 2*n + 2*n + 4, (n + 2)**2)
            self.assertEqual(n % 2, (n + 2) % 2)
            self.assertNotEqual((n + 1) % 2, n % 2)

    def test_peak_and_average_have_different_orderings(self):
        means = [Fraction(n*n, 15 * 5) for n in (20, 21, 22)]
        self.assertEqual([round(float(v), 2) for v in means], [5.33, 5.88, 6.45])
        self.assertLess(means[0], means[1])
        # A tiny deep region must contribute to the maximum.
        regions = [(Fraction(999, 1000), 2), (Fraction(1, 1000), 16)]
        mean = sum(area * depth for area, depth in regions)
        self.assertLess(mean, 3)
        self.assertEqual(max(d for a, d in regions if a > 0), 16)

    def test_checkerboards_cover_only_the_required_pairs(self):
        n = 16
        states = [lambda x, y: 0, lambda x, y: 1,
                  lambda x, y: (x + y) % 2, lambda x, y: (x + y + 1) % 2]
        def combinations(cells):
            return {tuple(state(*cell) for cell in cells) for state in states}

        pairs = [((x, y), (x+dx, y+dy)) for x, y in product(range(n), repeat=2)
                 for dx, dy in [(1, 0), (0, 1)] if x+dx < n and y+dy < n]
        self.assertEqual(len(pairs), 480)
        for pair in pairs:
            self.assertEqual(combinations(pair), set(product((0, 1), repeat=2)))
        self.assertEqual(len(combinations([(0, 0), (1, 1)])), 2)
        self.assertLess(len(combinations([(0, 0), (1, 0), (2, 0)])), 8)
