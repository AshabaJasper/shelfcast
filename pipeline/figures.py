"""Draw the README figures as SVG, in the same colours as the web page."""

from datetime import date

import matplotlib
import matplotlib.dates

matplotlib.use("Agg")
import matplotlib.pyplot as plt

PAGE, LINE, TEXT, MUTED = "#0b0d10", "#252a31", "#eceef1", "#9aa3ae"
GOOD, CAUTION, BAD = "#70e1b2", "#f5b942", "#ff7a7a"
STYLE = {
    "figure.facecolor": PAGE,
    "axes.facecolor": PAGE,
    "axes.edgecolor": LINE,
    "axes.labelcolor": MUTED,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "text.color": TEXT,
    "xtick.color": MUTED,
    "ytick.color": TEXT,
    "font.size": 11,
    "svg.hashsalt": "shelfcast",
}


def save(figure, path):
    figure.savefig(path, metadata={"Date": None}, bbox_inches="tight", pad_inches=0.3)
    plt.close(figure)
    # Matplotlib leaves trailing spaces and native line endings behind.
    lines = [line.rstrip() for line in path.read_text(encoding="utf8").splitlines()]
    path.write_text("\n".join(lines) + "\n", encoding="utf8", newline="\n")


def scoreboard(report, names, path):
    figure, panes = plt.subplots(1, 2, figsize=(12, 4.8), sharey=True, sharex=True)
    order = sorted(
        names, key=lambda k: report["groups"][k]["tests"]["naive"]["change"], reverse=True
    )
    titles = ("Against 'same as last week'", "Against the best simple rule")
    for pane, test, title in zip(panes, ("naive", "best"), titles, strict=True):
        for y, key in enumerate(order):
            result = report["groups"][key]["tests"][test]
            change = result["change"] * 100
            pane.barh(
                y,
                change,
                height=0.55,
                color=GOOD if result["modelWins"] else CAUTION,
                alpha=1 if result["beyondChance"] else 0.5,
            )
            note = f"{change:+.1f}%" + ("  beyond chance" if result["beyondChance"] else "")
            pane.annotate(
                note,
                (change, y),
                xytext=(6 if change < 0 else -6, 0),
                textcoords="offset points",
                ha="left" if change < 0 else "right",
                va="center",
                fontsize=10,
            )
        pane.axvline(0, color=MUTED, linewidth=1)
        pane.set_title(title, loc="left", fontsize=12, pad=12)
        pane.set_xlabel("Model's average miss compared with the rule, % (right: model ahead)")
        pane.set_yticks(range(len(order)), [names[k] for k in order])
        pane.tick_params(length=0)
        pane.set_xlim(45, -75)  # reversed so the model's wins point right, as on the page
    figure.tight_layout(w_pad=3)
    save(figure, path)


def ranges(report, names, path):
    colours = {"too narrow": BAD, "about right": GOOD, "too wide": CAUTION}
    low, high = report["plausibleHits"]
    figure, axis = plt.subplots(figsize=(12, 4.6))
    axis.axvspan(low, high, color="#1b2a26")
    order = sorted(names, key=lambda k: report["groups"][k]["range"]["inside"])
    for y, key in enumerate(order):
        r = report["groups"][key]["range"]
        axis.plot(r["inside"], y, "o", markersize=10, color=colours[r["verdict"]])
        axis.text(
            24.6,
            y,
            f"{r['verdict']}, width {r['relativeWidth'] * 100:.0f}% of forecast",
            va="center",
        )
    axis.set_yticks(range(len(order)), [names[k] for k in order])
    axis.set_xlim(12, 30)
    axis.set_xticks(range(12, 25, 2))
    axis.tick_params(length=0)
    axis.set_xlabel(
        f"Weeks out of {report['scoredWeeks']} with the real figure inside the range "
        f"(shaded: {low} to {high}, what a true 80% range would give)"
    )
    save(figure, path)


def forecasts(results, names, path):
    figure, panes = plt.subplots(4, 2, figsize=(12, 11), sharex=True)
    for pane, key in zip(panes.flat, names, strict=True):
        rows = results[key]["evaluation"]
        days = [date.fromisoformat(r["week"]) for r in rows]
        pane.fill_between(
            days, [r["low"] for r in rows], [r["high"] for r in rows], color="#1d3a30"
        )
        pane.plot(days, [r["actual"] for r in rows], color=TEXT, linewidth=2)
        pane.plot(days, [r["pred"] for r in rows], "--", color=GOOD, linewidth=2)
        pane.set_title(names[key], loc="left", fontsize=12)
        pane.set_ylim(0)
        pane.yaxis.set_major_formatter(lambda v, _: f"{v:,.0f}")
        pane.xaxis.set_major_formatter(matplotlib.dates.DateFormatter("%b"))
        pane.xaxis.set_major_locator(matplotlib.dates.MonthLocator())
        pane.tick_params(length=0)
    figure.legend(
        ["Likely range (80% target)", "Units sold", "Model's forecast"],
        loc="upper center",
        ncols=3,
        frameon=False,
        bbox_to_anchor=(0.5, 1.02),
    )
    figure.tight_layout()
    save(figure, path)


def draw(report, results, names, folder):
    folder.mkdir(parents=True, exist_ok=True)
    with plt.rc_context(STYLE):
        scoreboard(report, names, folder / "scoreboard.svg")
        ranges(report, names, folder / "ranges.svg")
        forecasts(results, names, folder / "forecasts.svg")
