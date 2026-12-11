"""Expanding-window, pooled one-step forecasts with prequential intervals."""

import csv
import json
from pathlib import Path
from statistics import median, mean
from math import ceil
from sklearn.ensemble import GradientBoostingRegressor

ROOT = Path(__file__).resolve().parents[1]
WARMUP = 16
EVAL_START = 28


def features(history):
    scale = max(1, median(history[-6:]))
    recent = [x / scale for x in history[-4:]]
    return [
        *recent,
        mean(recent),
        max(recent) - min(recent),
        (history[-1] - history[-4]) / scale,
    ], scale


def forecast(series, origin):
    """No target or feature at or after origin enters the fit."""
    x, y = [], []
    for values in series.values():
        for t in range(6, origin):
            row, scale = features(values[:t])
            x.append(row)
            y.append(values[t] / scale)
    model = GradientBoostingRegressor(
        loss="absolute_error",
        n_estimators=48,
        learning_rate=0.05,
        max_depth=2,
        min_samples_leaf=6,
        random_state=17,
    )
    model.fit(x, y)
    out = {}
    for group, values in series.items():
        row, scale = features(values[:origin])
        out[group] = max(0, round(scale * model.predict([row])[0]))
    return out


def radius(errors, level=0.8):
    rank = min(len(errors), ceil((len(errors) + 1) * level))
    return sorted(errors)[rank - 1]


def backtest(weeks, series):
    errors = {key: [] for key in series}
    results = {key: [] for key in series}
    for i in range(WARMUP, len(weeks)):
        estimates = forecast(series, i)
        for group, pred in estimates.items():
            actual = series[group][i]
            if i >= EVAL_START:
                r = radius(errors[group])
                results[group].append(
                    dict(
                        week=weeks[i],
                        actual=actual,
                        pred=pred,
                        naive=series[group][i - 1],
                        low=max(0, pred - r),
                        high=pred + r,
                    )
                )
            errors[group].append(abs(actual - pred))
    return results


def run():
    with (ROOT / "weekly.csv").open(encoding="utf8") as f:
        rows = list(csv.DictReader(f))
    weeks = [r["week"] for r in rows]
    series = {key: [int(r[key]) for r in rows] for key in rows[0] if key != "week"}
    results = backtest(weeks, series)
    for group, records in results.items():
        print(
            group,
            *[
                round(mean(abs(r[k] - r["actual"]) for r in records), 1)
                for k in ["pred", "naive"]
            ],
            sum(r["low"] <= r["actual"] <= r["high"] for r in records),
        )
    (ROOT / "src" / "forecast.json").write_text(
        json.dumps(results, indent=2) + "\n", encoding="utf8"
    )


if __name__ == "__main__":
    run()
