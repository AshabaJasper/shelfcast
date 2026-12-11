"""Fetch UCI Online Retail and retain only weekly product-family totals."""

from collections import Counter
from datetime import date, timedelta
from hashlib import sha256
from pathlib import Path
import csv
import urllib.request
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


def aggregate(records):
    totals = Counter()
    for invoice, _, description, qty, stamp, price, *_ in records:
        week = (stamp.date() - FIRST).days // 7
        if (
            not 0 <= week < WEEKS
            or str(invoice).upper().startswith("C")
            or qty <= 0
            or price <= 0
        ):
            continue
        group = family(description)
        if group:
            totals[week, group] += int(qty)
    return totals


def main():
    archive = HERE / "retail.zip"
    if not archive.exists():
        urllib.request.urlretrieve(URL, archive)
    if sha256(archive.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected source digest. Check the UCI release.")
    with ZipFile(archive) as z, z.open("Online Retail.xlsx") as sheet:
        book = load_workbook(sheet, read_only=True, data_only=True)
        totals = aggregate(book.active.iter_rows(min_row=2, values_only=True))
        book.close()
    with (HERE / "weekly.csv").open("w", newline="", encoding="utf8") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["week", *FAMILIES])
        for i in range(WEEKS):
            out.writerow(
                [FIRST + timedelta(weeks=i), *[totals[i, k] for k in FAMILIES]]
            )


if __name__ == "__main__":
    main()
