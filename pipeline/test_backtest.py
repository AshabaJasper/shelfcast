import unittest
from unittest import mock

import backtest as replay
from backtest import EVAL_START, WARMUP, backtest, forecast, load, radius


class ForecastTests(unittest.TestCase):
    def test_future_perturbation(self):
        data = {"A": list(range(32)), "B": list(range(32, 64))}
        expected = forecast(data, 20)
        data["A"][20:] = [99999] * 12
        self.assertEqual(forecast(data, 20), expected)

    def test_training_rows_stop_before_the_forecast_week(self):
        """Compare what reaches fit: a leak there may not move the forecast."""
        fitted = []

        class Spy(replay.GradientBoostingRegressor):
            def fit(self, x, y, *args, **kwargs):
                fitted.append(([list(row) for row in x], list(y)))
                return super().fit(x, y, *args, **kwargs)

        data = {"A": list(range(32)), "B": list(range(32, 64))}
        with mock.patch.object(replay, "GradientBoostingRegressor", Spy):
            forecast(data, 20)
            data["A"][20:] = [99999] * 12
            forecast(data, 20)
        self.assertEqual(fitted[0], fitted[1])
        self.assertEqual(len(fitted[0][1]), 2 * (20 - replay.FIRST_TARGET))

    def test_interval_order_statistic(self):
        self.assertEqual(radius(list(range(1, 13))), 11)

    def test_no_method_sees_the_week_it_forecasts(self):
        """Change the last week: every earlier row and every forecast must hold."""
        weeks = [str(i) for i in range(EVAL_START + 2)]
        data = {"A": [50 + (7 * i) % 23 for i in range(len(weeks))]}
        before = backtest(weeks, data)["A"]
        data["A"][-1] = 99999
        after = backtest(weeks, data)["A"]
        self.assertEqual(before["alpha"], after["alpha"])
        self.assertEqual(before["calibration"], after["calibration"])
        self.assertEqual(before["evaluation"][0], after["evaluation"][0])
        for field in ("pred", "naive", "average", "smooth", "low", "high"):
            self.assertEqual(
                before["evaluation"][1][field], after["evaluation"][1][field]
            )

    def test_practice_smoothing_is_tuned_on_earlier_weeks_only(self):
        weeks = [str(i) for i in range(EVAL_START + 1)]
        data = {"A": [50 + (7 * i) % 23 for i in range(len(weeks))]}
        before = backtest(weeks, data)["A"]["calibration"]
        data["A"][20:] = [99999 * (i % 2) for i in range(len(weeks) - 20)]
        after = backtest(weeks, data)["A"]["calibration"]
        for t in range(WARMUP, 21):
            self.assertEqual(
                before[t - WARMUP]["smooth"], after[t - WARMUP]["smooth"]
            )

    def test_phantom_jar_order_is_gone_from_the_committed_totals(self):
        for name in ("weekly.csv", "weekly_same_week.csv"):
            weeks, series = load(name)
            self.assertEqual(len(weeks), 52)
            self.assertEqual(series["JAR"][weeks.index("2011-01-17")], 520)

    def test_calibration_and_scored_weeks_do_not_overlap(self):
        self.assertEqual((WARMUP, EVAL_START), (16, 28))


if __name__ == "__main__":
    unittest.main()
