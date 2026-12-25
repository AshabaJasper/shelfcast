"""Fetch UCI Online Retail and keep only weekly unit totals per product group.

Two files are written:
  weekly.csv            every sale with a matching cancellation is removed
  weekly_same_week.csv  only cancellations made in the same week as the sale
                        are used, so no total depends on a later week
"""

import csv
import urllib.request
from collections import Counter, defaultdict
from datetime import date, timedelta
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

from openpyxl import load_workbook

HERE = Path(__file__).resolve().parents[1]
URL = "https://archive.ics.uci.edu/static/public/352/online+retail.zip"
DIGEST = "f5385cbb54bbebf7196389109c6b0621faab0c304e3702548165e71c84aede8b"
FAMILIES = ("BAG", "MUG", "CLOCK", "CANDLE", "BOX", "HEART", "JAR", "LIGHT")
FIRST = date(2010, 12, 6)
WEEKS = 52


def family(description):
    tokens = set(str(description).upper().split())
    return next((f for f in FAMILIES if f in tokens), None)


def week_of(stamp):
    return (stamp.date() - FIRST).days // 7


def is_cancellation(invoice):
    return str(invoice).upper().startswith("C")


def cancelled_sales(records, same_week_only=False):
    """Return the row positions of sales that a later cancellation undid.

    A cancellation matches a sale with the same stock code, customer and
    quantity, made at or before the cancellation. Each cancellation uses up
    one sale, the most recent. Rows without a customer cannot be matched.
    """
    sales, cancellations = defaultdict(list), []
    for i, (invoice, stock, _, qty, stamp, _, customer, *_) in enumerate(records):
        if customer is None:
            continue
        key = (str(stock).strip().upper(), customer, abs(qty))
        if is_cancellation(invoice):
            cancellations.append((stamp, key))
        elif qty > 0:
            sales[key].append((stamp, i))

    removed = set()
    for when, key in sorted(cancellations, key=lambda c: c[0]):
        earlier = [s for s in sales[key] if s[0] <= when]
        if not earlier:
            continue
        match = max(earlier)
        if same_week_only and week_of(match[0]) != week_of(when):
            continue
        sales[key].remove(match)
        removed.add(match[1])
    return removed


def aggregate(records, removed=frozenset()):
    """Sum units per (week, product group), skipping the removed rows."""
    totals = Counter()
    for i, (invoice, _, description, qty, stamp, price, *_) in enumerate(records):
        week = week_of(stamp)
        if (
            i in removed
            or not 0 <= week < WEEKS
            or is_cancellation(invoice)
            or qty <= 0
            or price <= 0
        ):
            continue
        group = family(description)
        if group:
            totals[week, group] += int(qty)
    return totals


def write_totals(path, totals):
    with path.open("w", newline="", encoding="utf8") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["week", *FAMILIES])
        for i in range(WEEKS):
            out.writerow(
                [FIRST + timedelta(weeks=i), *[totals[i, k] for k in FAMILIES]]
            )


def main():
    archive = HERE / "retail.zip"
    fresh = not archive.exists()
    if fresh:
        urllib.request.urlretrieve(URL, archive)
    if sha256(archive.read_bytes()).hexdigest() != DIGEST:
        # Left in place, a bad file would make every later run fail too.
        archive.unlink()
        if fresh:
            # Downloading again only helps if this download was cut short.
            raise ValueError(
                "The file from UCI does not match the pinned fingerprint, or the "
                "download was cut short. It has been removed. If a second run says "
                "the same, the UCI file has changed and DIGEST needs updating."
            )
        raise ValueError(
            "A leftover retail.zip was incomplete. It has been removed; run this again."
        )
    with ZipFile(archive) as z, z.open("Online Retail.xlsx") as sheet:
        book = load_workbook(sheet, read_only=True, data_only=True)
        records = list(book.active.iter_rows(min_row=2, values_only=True))
        book.close()

    cancellations = sum(is_cancellation(r[0]) for r in records)
    print(f"{len(records)} rows, {cancellations} cancellation rows")
    for name, same_week in (("weekly.csv", False), ("weekly_same_week.csv", True)):
        removed = cancelled_sales(records, same_week)
        write_totals(HERE / name, aggregate(records, removed))
        print(f"{name}: removed {len(removed)} cancelled sales")


if __name__ == "__main__":
    main()
