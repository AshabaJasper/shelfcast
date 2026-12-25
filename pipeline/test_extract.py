import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

import extract
from extract import aggregate, cancelled_sales


def row(invoice, qty, day=18, hour=10, stock=23166, customer=12346, month=1, price=1.04):
    stamp = datetime(2011, month, day, hour)
    return invoice, stock, "MEDIUM CERAMIC TOP STORAGE JAR", qty, stamp, price, customer


class CancellationTests(unittest.TestCase):
    def test_the_74215_jar_order_disappears(self):
        records = [row(541431, 74215), row("C541433", -74215), row(541500, 520)]
        removed = cancelled_sales(records)
        self.assertEqual(removed, {0})
        self.assertEqual(sum(aggregate(records, removed).values()), 520)

    def test_stock_customer_and_quantity_must_all_match(self):
        cancel = row("C2", -10)
        for sale in (row(1, 10, stock=1), row(1, 10, customer=1), row(1, 11)):
            self.assertEqual(cancelled_sales([sale, cancel]), set())

    def test_one_cancellation_removes_only_the_latest_earlier_sale(self):
        records = [
            row(1, 10, day=10),
            row(2, 10, day=12),
            row("C3", -10, day=14),
            row(4, 10, day=16),
        ]
        self.assertEqual(cancelled_sales(records), {1})

    def test_two_cancellations_remove_two_sales(self):
        records = [row(1, 10, 10), row(2, 10, 12), row("C3", -10, 14), row("C4", -10, 15)]
        self.assertEqual(cancelled_sales(records), {0, 1})

    def test_rows_without_a_customer_are_never_matched(self):
        records = [row(1, 10, customer=None), row("C2", -10, customer=None)]
        self.assertEqual(cancelled_sales(records), set())

    def test_same_week_rule_ignores_later_cancellations(self):
        # 18 January 2011 is a Tuesday; 24 January starts the next week.
        same = [row(1, 10, day=18), row("C2", -10, day=23)]
        later = [row(1, 10, day=18), row("C2", -10, day=24)]
        self.assertEqual(cancelled_sales(same, same_week_only=True), {0})
        self.assertEqual(cancelled_sales(later, same_week_only=True), set())
        self.assertEqual(cancelled_sales(later), {0})


class AggregateTests(unittest.TestCase):
    def test_partial_week_and_returns_excluded(self):
        def invoice(day, qty, ref="I1"):
            return ref, "123", "RED HEART BAG", qty, datetime(2010, 12, day), 1

        self.assertEqual(
            aggregate(
                [invoice(5, 1), invoice(6, 5), invoice(7, -2), invoice(7, 3, "C2")]
            ),
            {(0, "BAG"): 5},
        )


class DownloadTests(unittest.TestCase):
    def test_a_bad_archive_is_removed_so_the_next_run_can_download(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder) / "retail.zip"
            archive.write_bytes(b"half a download")
            with (
                mock.patch.object(extract, "HERE", Path(folder)),
                mock.patch.object(extract.urllib.request, "urlretrieve") as download,
                self.assertRaisesRegex(ValueError, "run this again"),
            ):
                extract.main()
            download.assert_not_called()
            self.assertFalse(archive.exists())

    def test_a_fresh_download_that_fails_the_check_points_at_the_fingerprint(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder) / "retail.zip"

            def wrong_file(url, target):
                Path(target).write_bytes(b"not the pinned file")

            with (
                mock.patch.object(extract, "HERE", Path(folder)),
                mock.patch.object(
                    extract.urllib.request, "urlretrieve", side_effect=wrong_file
                ) as download,
                self.assertRaisesRegex(ValueError, "DIGEST") as failure,
            ):
                extract.main()
            download.assert_called_once()
            self.assertFalse(archive.exists())
            # Telling the reader to run it again would loop if the UCI file has changed.
            self.assertNotIn("run this again", str(failure.exception))


if __name__ == "__main__":
    unittest.main()
