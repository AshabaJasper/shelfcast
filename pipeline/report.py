"""Score the replay, then write the web app's JSON, the figures and the README tables."""

import re
from math import floor
from statistics import mean

from backtest import EVAL_START, ROOT, SETTINGS, WARMUP, backtest, load, write_json
from evaluate import coverage_limits, diebold_mariano, holm, judge_range

NAMES = {
    "BAG": "Bags",
    "MUG": "Mugs",
    "CLOCK": "Clocks",
    "CANDLE": "Candles",
    "BOX": "Boxes",
    "HEART": "Hearts",
    "JAR": "Jars",
    "LIGHT": "Lights",
}
RULES = {
    "naive": "Same as last week",
    "average": "4-week average",
    "smooth": "Smoothed average",
}
METHODS = {**RULES, "pred": "Model"}
SIGNIFICANCE = 0.05
GRID = [
    {"n_estimators": trees, "max_depth": depth}
    for trees in (24, 48, 96)
    for depth in (1, 2, 3)
]


def misses(rows, method):
    return [abs(r[method] - r["actual"]) for r in rows]


def average_miss(rows, method):
    return mean(misses(rows, method))


def summarise(results):
    """Turn backtest rows into one scored entry per product group."""
    groups = {}
    for key, result in results.items():
        rows, early = result["evaluation"], result["calibration"]
        miss = {m: average_miss(rows, m) for m in METHODS}
        early_miss = {m: average_miss(early, m) for m in METHODS}
        # Best rule in hindsight: the hardest rival, so the bar is not lowered.
        best = min(RULES, key=miss.get)
        # Picked from weeks 16-27 only: nothing from the scored weeks is used.
        pick = min(METHODS, key=early_miss.get)
        inside = sum(r["low"] <= r["actual"] <= r["high"] for r in rows)
        groups[key] = {
            "miss": miss,
            "earlyMiss": early_miss,
            "alpha": result["alpha"],
            "bestRule": best,
            "tests": {
                name: compare(rows, rule)
                for name, rule in (("naive", "naive"), ("best", best))
            },
            "range": {
                "inside": inside,
                "weeks": len(rows),
                "relativeWidth": mean(r["high"] - r["low"] for r in rows)
                / mean(r["pred"] for r in rows),
                "verdict": judge_range(inside, len(rows)),
            },
            "pick": {"method": pick, "wasBest": pick == min(METHODS, key=miss.get)},
        }
    for name in ("naive", "best"):
        adjusted = holm([g["tests"][name]["p"] for g in groups.values()])
        for group, p in zip(groups.values(), adjusted, strict=True):
            test = group["tests"][name]
            test["adjustedP"] = p
            test["beyondChance"] = p < SIGNIFICANCE
    return groups


def compare(rows, rule):
    statistic, p = diebold_mariano(misses(rows, rule), misses(rows, "pred"))
    model, simple = average_miss(rows, "pred"), average_miss(rows, rule)
    return {
        "rule": rule,
        "change": model / simple - 1,
        "modelWins": model < simple,
        "statistic": statistic,
        "p": p,
    }


def count(groups):
    def total(test, field):
        return sum(g["tests"][test][field] for g in groups.values())

    def solid(test, model_wins):
        return [
            k
            for k, g in groups.items()
            if g["tests"][test]["beyondChance"]
            and g["tests"][test]["modelWins"] == model_wins
        ]

    return {
        "winsVsLastWeek": total("naive", "modelWins"),
        "winsVsBestRule": total("best", "modelWins"),
        "solidWinsVsLastWeek": solid("naive", True),
        "solidLossesVsLastWeek": solid("naive", False),
        "solidWinsVsBestRule": solid("best", True),
        "solidLossesVsBestRule": solid("best", False),
        "picksThatWereBest": sum(g["pick"]["wasBest"] for g in groups.values()),
    }


def sensitivity(weeks, series):
    """Repeat the replay with other model settings. Nothing is selected here."""
    out = []
    for settings in GRID:
        results = backtest(weeks, series, settings)
        groups = summarise(results)
        counts = count(groups)
        out.append(
            {
                **settings,
                "used": settings == SETTINGS,
                "winsVsLastWeek": counts["winsVsLastWeek"],
                "winsVsBestRule": counts["winsVsBestRule"],
                "earlyRelativeMiss": mean(
                    g["earlyMiss"]["pred"] / g["earlyMiss"]["naive"]
                    for g in groups.values()
                ),
            }
        )
    return out


def tidy(value):
    """Round floats so the committed JSON is the same on every machine."""
    if isinstance(value, dict):
        return {k: tidy(v) for k, v in value.items()}
    if isinstance(value, list):
        return [tidy(v) for v in value]
    return round(value, 6) if isinstance(value, float) else value


def build():
    weeks, series = load()
    results = backtest(weeks, series)
    groups = summarise(results)
    low, high = coverage_limits(len(weeks) - EVAL_START)
    same_week = summarise(backtest(*load("weekly_same_week.csv")))
    return tidy(
        {
            "calibrationWeeks": EVAL_START - WARMUP,
            "scoredWeeks": len(weeks) - EVAL_START,
            "firstWeek": weeks[EVAL_START],
            "lastWeek": weeks[-1],
            "significance": SIGNIFICANCE,
            "plausibleHits": [low, high],
            "counts": count(groups),
            "groups": groups,
            "sameWeekCancellations": {
                "counts": count(same_week),
                "vsLastWeek": {k: g["tests"]["naive"] for k, g in same_week.items()},
            },
            "settings": sensitivity(weeks, series),
        }
    ), results


def percent(x):
    return f"{x * 100:+.1f}%"


def units(x):
    """Round half up, as the web page does, so both show the same figure."""
    return f"{floor(x + 0.5):,}"


def listed(keys):
    return ", ".join(NAMES[k].lower() for k in keys) or "none"


def markdown(report):
    """The answer paragraph and tables that sit between markers in README.md."""
    c, n = report["counts"], len(report["groups"])
    verdict = {True: "beyond chance", False: "could be chance"}
    answer = [
        f"Against \"same as last week\", the model had the smaller average miss in "
        f"**{c['winsVsLastWeek']} of {n}** product groups. Against the best of three "
        f"simple rules it won **{c['winsVsBestRule']} of {n}**.",
        "",
        f"Most gaps are small enough to be luck over {report['scoredWeeks']} weeks. "
        "Gaps that a chance test supports, after allowing for eight tests at once:",
        "",
        f"- Model better than last week: {listed(c['solidWinsVsLastWeek'])}.",
        f"- Last week better than the model: {listed(c['solidLossesVsLastWeek'])}.",
        f"- Model better than the best simple rule: {listed(c['solidWinsVsBestRule'])}.",
        f"- Best simple rule better than the model: {listed(c['solidLossesVsBestRule'])}.",
        "",
        "Average miss in units per week. Lower is better. Bold marks the lowest.",
        "",
        "| Group | Model | Last week | 4-week average | Smoothed average "
        "| Model vs last week | Model vs best rule |",
        "| --- | ---: | ---: | ---: | ---: | --- | --- |",
    ]
    for key, g in report["groups"].items():
        lowest = min(g["miss"], key=g["miss"].get)
        cells = [
            f"**{units(g['miss'][m])}**" if m == lowest else units(g["miss"][m])
            for m in ("pred", "naive", "average", "smooth")
        ]
        tests = [
            f"{percent(t['change'])}, {verdict[t['beyondChance']]} "
            f"(p {t['p']:.3f}, adjusted {t['adjustedP']:.3f})"
            for t in (g["tests"]["naive"], g["tests"]["best"])
        ]
        answer.append(f"| {NAMES[key]} | {' | '.join([*cells, *tests])} |")

    low, high = report["plausibleHits"]
    ranges = [
        f"The likely range aims to hold the real figure in 80% of weeks. Over "
        f"{report['scoredWeeks']} weeks, {low} to {high} hits fit that aim. "
        "Width is the average range divided by the average forecast.",
        "",
        "| Group | Weeks inside | Width | Verdict | Method the earlier weeks pick | Was it best later? |",
        "| --- | ---: | ---: | --- | --- | --- |",
    ]
    for key, g in report["groups"].items():
        r = g["range"]
        ranges.append(
            f"| {NAMES[key]} | {r['inside']} of {r['weeks']} "
            f"| {r['relativeWidth'] * 100:.0f}% | {r['verdict']} "
            f"| {METHODS[g['pick']['method']]} | {'yes' if g['pick']['wasBest'] else 'no'} |"
        )

    ranges += [
        "",
        f"The last two columns ask which method you would have picked from the "
        f"{report['calibrationWeeks']} practice weeks alone. That pick turned out best "
        f"in {report['counts']['picksThatWereBest']} of {len(report['groups'])} groups.",
    ]

    last = [s["winsVsLastWeek"] for s in report["settings"]]
    best = [s["winsVsBestRule"] for s in report["settings"]]
    same = report["sameWeekCancellations"]["counts"]
    bags = report["sameWeekCancellations"]["vsLastWeek"]["BAG"]
    checks = [
        f"- **Other model settings.** Across {len(last)} settings the model beats last "
        f"week in {min(last)} to {max(last)} groups and the best simple rule in "
        f"{min(best)} to {max(best)}.",
        f"- **Stricter cancellation rule.** Using only cancellations made in the same "
        f"week as the sale, the model beats last week in {same['winsVsLastWeek']} groups "
        f"and the best simple rule in {same['winsVsBestRule']}. Gaps with last week "
        f"beyond chance: {listed(same['solidWinsVsLastWeek'])}. For bags the gap is "
        f"{percent(bags['change'])} with an adjusted p of {bags['adjustedP']:.3f}, "
        f"against {report['groups']['BAG']['tests']['naive']['adjustedP']:.3f} above.",
    ]
    return {"answer": answer, "ranges": ranges, "checks": checks}


def fill_readme(text, sections):
    for name, lines in sections.items():
        pattern = rf"(<!-- {name}:start -->\n).*?(<!-- {name}:end -->)"
        body = "\n".join(lines) + "\n"
        text, found = re.subn(
            pattern, lambda m: m[1] + body + m[2], text, flags=re.DOTALL
        )
        if found != 1:
            raise ValueError(f"README needs one {name} marker pair, found {found}")
    return text


def main():
    report, results = build()
    write_json(ROOT / "src" / "report.json", report)
    readme = ROOT / "README.md"
    readme.write_text(
        fill_readme(readme.read_text(encoding="utf8"), markdown(report)),
        encoding="utf8",
        newline="\n",
    )
    from figures import draw  # matplotlib is only needed from here on

    draw(report, results, NAMES, ROOT / "docs" / "figures")
    print(*markdown(report)["answer"], *markdown(report)["ranges"], sep="\n")
    print(*markdown(report)["checks"], sep="\n")


if __name__ == "__main__":
    main()
