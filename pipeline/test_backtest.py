import unittest
from datetime import datetime
from backtest import forecast, radius
from extract import aggregate


class ForecastTests(unittest.TestCase):
    def test_future_perturbation(self):
        data = {"A": list(range(32)), "B": list(range(32, 64))}
        expected = forecast(data, 20)
        data["A"][20:] = [99999] * 12
        self.assertEqual(forecast(data, 20), expected)

    def test_interval_order_statistic(self):
        self.assertEqual(radius(list(range(1, 13))), 11)

    def test_partial_week_and_returns_excluded(self):
        def invoice(day, qty, ref="I1"):
            return ref, "123", "RED HEART BAG", qty, datetime(2010, 12, day), 1

        self.assertEqual(
            aggregate(
                [invoice(5, 1), invoice(6, 5), invoice(7, -2), invoice(7, 3, "C2")]
            ),
            {(0, "BAG"): 5},
        )
