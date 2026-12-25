import unittest

from report import count, fill_readme, summarise, tidy, units


def rows(n, model_miss, rule_miss):
    return [
        dict(
            week=str(i),
            actual=100,
            pred=100 + model_miss + i % 2,
            naive=100 + rule_miss - i % 3,
            average=100 + rule_miss + 5,
            smooth=100 + rule_miss + 9,
            low=0,
            high=200,
        )
        for i in range(n)
    ]


class ReportTests(unittest.TestCase):
    def test_clear_win_and_clear_loss(self):
        groups = summarise(
            {
                "A": {
                    "alpha": 0.5,
                    "calibration": rows(12, 50, 5),
                    "evaluation": rows(24, 5, 50),
                },
                "B": {
                    "alpha": 0.5,
                    "calibration": rows(12, 5, 50),
                    "evaluation": rows(24, 50, 5),
                },
            }
        )
        counts = count(groups)
        self.assertEqual(counts["solidWinsVsLastWeek"], ["A"])
        self.assertEqual(counts["solidLossesVsLastWeek"], ["B"])
        # The pick follows the early weeks, even when they mislead.
        self.assertEqual(groups["A"]["pick"], {"method": "naive", "wasBest": False})
        self.assertEqual(groups["B"]["pick"], {"method": "pred", "wasBest": False})
        self.assertEqual(groups["A"]["range"]["verdict"], "too wide")

    def test_readme_sections_are_replaced_once(self):
        text = "a\n<!-- x:start -->\nold\n<!-- x:end -->\nb\n"
        self.assertEqual(
            fill_readme(text, {"x": ["new"]}),
            "a\n<!-- x:start -->\nnew\n<!-- x:end -->\nb\n",
        )
        with self.assertRaises(ValueError):
            fill_readme("no markers", {"x": ["new"]})

    def test_units_round_half_up_like_the_web_page(self):
        self.assertEqual((units(2760.5), units(2760.4)), ("2,761", "2,760"))

    def test_floats_are_rounded_everywhere(self):
        self.assertEqual(tidy({"a": [0.12345678, 2, True]}), {"a": [0.123457, 2, True]})

    def test_rounding_twice_does_not_change_a_printed_p_value(self):
        self.assertEqual(f"{tidy(0.0034875):.3f}", "0.003")


if __name__ == "__main__":
    unittest.main()
