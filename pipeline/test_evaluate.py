import unittest

from scipy.stats import ttest_rel

from evaluate import (
    choose_alpha,
    coverage_limits,
    diebold_mariano,
    holm,
    judge_range,
    moving_average,
    smooth,
)


class RuleTests(unittest.TestCase):
    def test_moving_average_uses_the_last_four_weeks(self):
        self.assertEqual(moving_average([999, 1, 2, 3, 6]), 3)

    def test_smoothing_by_hand(self):
        # Start at 10, move half-way to 20 (15), then half-way to 5 (10).
        self.assertEqual(smooth([10, 20, 5], 0.5), 10)

    def test_alpha_ignores_evaluation_weeks(self):
        values = [100 + (13 * i) % 37 for i in range(40)]
        chosen = choose_alpha(values, 16, 28)
        self.assertEqual(choose_alpha(values[:28] + [10**6] * 12, 16, 28), chosen)

    def test_alpha_is_high_for_a_trend_and_low_for_noise(self):
        self.assertEqual(choose_alpha(list(range(40)), 16, 28), 0.9)
        self.assertEqual(choose_alpha([15] + [10, 20] * 20, 16, 28), 0.1)


class SignificanceTests(unittest.TestCase):
    rule = [9, 4, 7, 12, 3, 8, 10, 6]
    model = [5, 5, 6, 7, 4, 3, 9, 6]

    def test_one_step_test_equals_a_paired_t_test(self):
        statistic, p = diebold_mariano(self.rule, self.model)
        expected = ttest_rel(self.rule, self.model)
        self.assertAlmostEqual(statistic, expected.statistic)
        self.assertAlmostEqual(p, expected.pvalue)

    def test_swapping_methods_flips_the_sign_only(self):
        a, p = diebold_mariano(self.rule, self.model)
        b, q = diebold_mariano(self.model, self.rule)
        self.assertAlmostEqual(a, -b)
        self.assertAlmostEqual(p, q)

    def test_identical_errors_give_no_evidence(self):
        self.assertEqual(diebold_mariano([1, 2, 3], [1, 2, 3]), (0.0, 1.0))

    def test_holm_by_hand(self):
        for got, want in zip(
            holm([0.01, 0.04, 0.03]), [0.03, 0.06, 0.06], strict=True
        ):
            self.assertAlmostEqual(got, want)


class RangeTests(unittest.TestCase):
    def test_limits_for_24_weeks(self):
        self.assertEqual(coverage_limits(24), (16, 22))

    def test_verdicts(self):
        self.assertEqual(judge_range(15, 24), "too narrow")
        self.assertEqual(judge_range(16, 24), "about right")
        self.assertEqual(judge_range(22, 24), "about right")
        self.assertEqual(judge_range(24, 24), "too wide")


if __name__ == "__main__":
    unittest.main()
