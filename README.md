# Shelfcast

**A forecasting model replayed over 24 weeks of real shop sales, and scored honestly against rules you could do on paper.**

[![Verify](https://github.com/AshabaJasper/shelfcast/actions/workflows/check.yml/badge.svg)](https://github.com/AshabaJasper/shelfcast/actions/workflows/check.yml) &nbsp; **[Open live demo](https://ashabajasper.github.io/AshabaJasper/shelfcast/)** | [Vercel](https://shelfcast-ashaba.vercel.app) | [How it works](docs/how-it-works.md) | [Design notes](docs/design.md) | [MIT licence](LICENSE)

[![The Shelfcast page: the question, the answer and which product groups each method won](docs/demo.png)](https://ashabajasper.github.io/AshabaJasper/shelfcast/)

## The question

A shop has to decide how much to stock next week. The laziest forecast is "the same as last week". Would a machine learning model have done better?

The only fair way to find out is to replay the past. For each week, the model sees earlier weeks only, commits to a forecast, and is then scored against what really sold.

## The answer

The model does not always win. That is normal: with one year of noisy weekly sales, there is little for a model to learn that a simple average does not already capture.

<!-- answer:start -->
Against "same as last week", the model had the smaller average miss in **4 of 8** product groups. Against the best of three simple rules it won **2 of 8**.

Most gaps are small enough to be luck over 24 weeks. Gaps that a chance test supports, after allowing for eight tests at once:

- Model better than last week: bags.
- Last week better than the model: none.
- Model better than the best simple rule: none.
- Best simple rule better than the model: none.

Average miss in units per week. Lower is better. Bold marks the lowest.

| Group | Model | Last week | 4-week average | Smoothed average | Model vs last week | Model vs best rule |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Bags | **2,761** | 3,793 | 2,887 | 2,779 | -27.2%, beyond chance (p 0.003, adjusted 0.028) | -0.7%, could be chance (p 0.929, adjusted 1.000) |
| Mugs | **640** | 1,034 | 804 | 912 | -38.1%, could be chance (p 0.051, adjusted 0.358) | -20.4%, could be chance (p 0.051, adjusted 0.355) |
| Clocks | 354 | 451 | 367 | **335** | -21.6%, could be chance (p 0.128, adjusted 0.771) | +5.5%, could be chance (p 0.554, adjusted 1.000) |
| Candles | 340 | 351 | 356 | **337** | -3.3%, could be chance (p 0.893, adjusted 1.000) | +0.9%, could be chance (p 0.898, adjusted 1.000) |
| Boxes | 1,059 | 982 | 944 | **938** | +7.8%, could be chance (p 0.610, adjusted 1.000) | +12.9%, could be chance (p 0.390, adjusted 1.000) |
| Hearts | 2,067 | 1,941 | **1,735** | 2,417 | +6.5%, could be chance (p 0.642, adjusted 1.000) | +19.2%, could be chance (p 0.055, adjusted 0.355) |
| Jars | 275 | 250 | 224 | **222** | +10.2%, could be chance (p 0.429, adjusted 1.000) | +23.8%, could be chance (p 0.025, adjusted 0.203) |
| Lights | 914 | 854 | **741** | 936 | +7.1%, could be chance (p 0.683, adjusted 1.000) | +23.4%, could be chance (p 0.113, adjusted 0.565) |
<!-- answer:end -->

"p" is the chance of seeing a gap this large if both methods were equally good. "Adjusted" raises it to allow for eight tests at once (the Holm method). Below 0.05 counts as beyond chance. The best rule is picked after the event, which makes it the hardest rival.

![Bar charts of the model's average miss compared with last week and with the best simple rule, for eight product groups](docs/figures/scoreboard.svg)

### Can you trust the likely range?

<!-- ranges:start -->
The likely range aims to hold the real figure in 80% of weeks. Over 24 weeks, 16 to 22 hits fit that aim. Width is the average range divided by the average forecast.

| Group | Weeks inside | Width | Verdict | Method the earlier weeks pick | Was it best later? |
| --- | ---: | ---: | --- | --- | --- |
| Bags | 19 of 24 | 75% | about right | Smoothed average | no |
| Mugs | 20 of 24 | 149% | about right | 4-week average | no |
| Clocks | 14 of 24 | 90% | too narrow | Model | no |
| Candles | 16 of 24 | 97% | about right | Model | no |
| Boxes | 19 of 24 | 73% | about right | Model | no |
| Hearts | 17 of 24 | 64% | about right | Smoothed average | no |
| Jars | 24 of 24 | 112% | too wide | Model | no |
| Lights | 15 of 24 | 111% | too narrow | Same as last week | no |

The last two columns ask which method you would have picked from the 12 practice weeks alone. That pick turned out best in 0 of 8 groups.
<!-- ranges:end -->

Jars sit inside the range every week, which is a fault and not a success: the range is too wide.

![Weeks inside the likely range for each product group, against the span a true 80% range would give](docs/figures/ranges.svg)

### Do the results hold if the choices change?

<!-- checks:start -->
- **Other model settings.** Across 9 settings the model beats last week in 3 to 4 groups and the best simple rule in 1 to 2.
- **Stricter cancellation rule.** Using only cancellations made in the same week as the sale, the model beats last week in 4 groups and the best simple rule in 1. Gaps with last week beyond chance: none. For bags the gap is -24.1% with an adjusted p of 0.102, against 0.028 above.
<!-- checks:end -->

So the bags result is the strongest one here, but it is not settled.

## How it works

```mermaid
flowchart LR
  A[UCI workbook] --> B[Remove cancelled orders]
  B --> C[52 weekly totals, 8 groups]
  C --> D[Refit model on past weeks]
  D --> E[Forecast next week and range]
  E --> F[Compare with real sales]
  F -->|next week| D
  F --> G[Score against 3 simple rules]
  G --> H[JSON, figures, this README]
  H --> I[Web page]
```

| File | Job |
| --- | --- |
| [pipeline/extract.py](pipeline/extract.py) | Download the workbook, remove cancelled sales, total units per week |
| [pipeline/backtest.py](pipeline/backtest.py) | Replay the year: features, model, likely range |
| [pipeline/evaluate.py](pipeline/evaluate.py) | Simple rules and the statistics, written by hand |
| [pipeline/report.py](pipeline/report.py) | Score everything and write the JSON and the tables above |
| [pipeline/figures.py](pipeline/figures.py) | Draw the figures |
| [src/](src) | The web page, in React with hand-drawn SVG |

The model is gradient boosting: many small decision trees, each correcting the ones before. It is trained on all eight groups together. The full walkthrough is in [docs/how-it-works.md](docs/how-it-works.md).

![Units sold, forecast and likely range for each product group](docs/figures/forecasts.svg)

## Run it yourself

Python 3.13. The weekly totals are in the repo, so you do not need the raw data.

```sh
python -m pip install -r requirements.txt
python pipeline/backtest.py
python pipeline/report.py
python -m unittest discover -s pipeline
```

To rebuild the weekly totals too, run `python pipeline/extract.py` first. It downloads a workbook of 541,909 rows and checks its fingerprint.

The page needs Node.js 24:

```sh
npm ci
npm test
npm run build
npm run dev
```

## What is real and what is simulated

- **Real:** the sales. They are order records from a UK online gift shop, December 2010 to December 2011.
- **Computed:** the forecasts, ranges and scores. Every figure comes from the scripts above, and the checks on GitHub rebuild them.
- **Hypothetical:** the stock check on the page. It subtracts the units sold from a stock level you choose.
- **Not live:** nothing here forecasts the future. It is a replay.

## Design decisions

- **Cancelled orders are removed.** On 18 January 2011 someone ordered 74,215 storage jars and cancelled 16 minutes later. An earlier version of this project kept the sale and dropped only the cancellation. Each cancellation is now matched to its sale by stock code, customer and quantity, and both go.
- **Three simple rules, not one.** Beating "same as last week" is a low bar, because it chases every jump.
- **Two kinds of doubt are shown.** A chance test for the gaps, and a hit count for the ranges.
- **The results are a build check.** If a number in the results tables, or in the data behind the page, stops matching the code, the checks fail.

## Limits

- 24 scored weeks is a small sample.
- One year of data means no method can learn yearly seasons, so there is no "same week last year" rule to compare with.
- Some orders were cancelled weeks after the sale. Removing them uses knowledge the shop would not have had yet. The stricter check above measures how much that matters.
- Only 2,899 of 9,288 cancellation rows match a sale exactly. Part returns stay in the totals.
- Sales are not demand. If an item sold out, the records do not show it.
- Groups come from one keyword in the product name, so plurals and odd spellings are missed.
- The model's settings were fixed by hand and the reason was not recorded.

## Data and licence

Daqing Chen (2015), [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This project groups and totals selected sales and adds forecasts. The code is under the [MIT licence](LICENSE), by Ashaba Joshua Jasper.
