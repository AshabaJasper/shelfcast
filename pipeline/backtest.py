"""Replay 2011 week by week: refit, forecast one week ahead, then look."""

import csv
import json
from math import ceil
from pathlib import Path
from statistics import mean, median

from sklearn.ensemble import GradientBoostingRegressor

from evaluate import choose_alpha, moving_average, smooth

ROOT = Path(__file__).resolve().parents[1]
FIRST_TARGET = 6  # features need six weeks of history
WARMUP = 16
EVAL_START = 28
SETTINGS = {"n_estimators": 48, "max_depth": 2}


def features(history):
    scale = max(1, median(history[-6:]))
    recent = [x / scale for x in history[-4:]]
    return [
        *recent,
        mean(recent),
        max(recent) - min(recent),
        (history[-1] - history[-4]) / scale,
    ], scale


def forecast(series, origin, settings=SETTINGS):
    """No target or feature at or after origin enters the fit."""
    x, y = [], []
    for values in series.values():
        for t in range(FIRST_TARGET, origin):
            row, scale = features(values[:t])
            x.append(row)
            y.append(values[t] / scale)
    model = GradientBoostingRegressor(
        loss="absolute_error",
        learning_rate=0.05,
        min_samples_leaf=6,
        random_state=17,
        **settings,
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


def backtest(weeks, series, settings=SETTINGS):
    """Return {group: {"alpha", "calibration", "evaluation"}}.

    Weeks 16-27 are practice: their misses set the ranges and the smoothing
    factor used in the scored weeks, 28-51. During practice the smoothing
    factor is re-chosen each week from earlier weeks, so the smoothed average
    is not judged on the same weeks that tuned it.
    """
    errors = {key: [] for key in series}
    results = {
        key: {
            "alpha": choose_alpha(values, WARMUP, EVAL_START),
            "calibration": [],
            "evaluation": [],
        }
        for key, values in series.items()
    }
    for i in range(WARMUP, len(weeks)):
        for group, pred in forecast(series, i, settings).items():
            history, actual = series[group][:i], series[group][i]
            alpha = (
                results[group]["alpha"]
                if i >= EVAL_START
                else choose_alpha(series[group], FIRST_TARGET, i)
            )
            row = dict(
                week=weeks[i],
                actual=actual,
                pred=pred,
                naive=history[-1],
                average=round(moving_average(history)),
                smooth=round(smooth(history, alpha)),
            )
            if i >= EVAL_START:
                r = radius(errors[group])
                row.update(low=max(0, pred - r), high=pred + r)
                results[group]["evaluation"].append(row)
            else:
                results[group]["calibration"].append(row)
            errors[group].append(abs(actual - pred))
    return results


def load(name="weekly.csv"):
    with (ROOT / name).open(encoding="utf8") as f:
        rows = list(csv.DictReader(f))
    weeks = [r["week"] for r in rows]
    return weeks, {k: [int(r[k]) for r in rows] for k in rows[0] if k != "week"}


def write_json(path, value):
    # newline="\n" keeps the file identical on Windows and in CI.
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf8", newline="\n")


def run():
    results = backtest(*load())
    write_json(
        ROOT / "src" / "forecast.json",
        {group: result["evaluation"] for group, result in results.items()},
    )
    for group, result in results.items():
        rows = result["evaluation"]
        misses = [
            round(mean(abs(r[k] - r["actual"]) for r in rows), 1)
            for k in ("pred", "naive", "average", "smooth")
        ]
        print(group, *misses)


if __name__ == "__main__":
    run()
